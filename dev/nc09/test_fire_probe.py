"""Run with python test_fire_probe.py --kit DIR --capture DIR (extracted physical session)."""
import argparse
import copy
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from fire_probe import COMMIT, KIT_COMMIT, SCOPES, prepare, replace_once, sha

parser = argparse.ArgumentParser(add_help=False)
parser.add_argument("--kit", type=Path, required=True)
parser.add_argument("--capture", type=Path, required=True)
args, unittest_args = parser.parse_known_args()
KIT = args.kit.resolve()
CAPTURE = args.capture.resolve()
STOCK_FIXTURE_SHA = "74a30b9c9f2b7c15236742c16e76d58b9471013040d0df512d10d5b7a83cae3c"


class FireProbeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.tmp.cleanup)
        cls.root = Path(cls.tmp.name)
        prepare(KIT, cls.root, cls.root / "results")
        sys.path.insert(0, str(cls.root / "runner"))
        import analyze
        import protocol
        cls.checker = analyze
        cls.configs = protocol.plan("combined", "physical")
        # These are explicitly synthetic diagnostic rows, derived from a real matching
        # Fire High fixture only to exercise the full receipt and chronology validators.
        cls.template = json.loads((CAPTURE / "06-fire-high-combined.json").read_bytes())
        cls.meta = json.loads((CAPTURE / "session.json").read_bytes())
        cls.meta.update(protocol=protocol.PROTOCOL)
        cls.stock_meta = dict(cls.meta, protocol="NC-02-ABBA-v2")

    def test_scope_and_unknown_arm_in_javascript(self):
        fixture = (KIT / "probe/instrument.test.cjs").read_bytes()
        self.assertEqual(sha(fixture), STOCK_FIXTURE_SHA)
        js = fixture.decode()
        js = replace_once(js, "holdQuery=false", "holdQuery=false, queryArm='full', zero=false")
        js = replace_once(js, "{build:'v6'", "{queryArm,build:'v6'")
        js = replace_once(js, "let active=null", "let drawWhileActive=0; let active=null")
        js = replace_once(js, "return 2.25e6;", "return zero ? 0 : 2.25e6;")
        js = replace_once(js, "info.render.frame++;",
                          "if(active) drawWhileActive++; info.render.frame++;")
        js = replace_once(js, "queryCounts:()=>", "drawWhileQuery:()=>drawWhileActive,queryCounts:()=>")
        test = self.root / "probe/test.cjs"
        addition = Path(__file__).with_name("query_assertions.cjs").read_text()
        test.write_text(js + addition)
        subprocess.run(["node", "--test", str(test)], check=True)

    def test_plan_and_stock_data_are_distinct(self):
        self.assertEqual([c['queryArm'] for c in self.configs], ['full','empty','empty','full'])
        self.assertEqual(len({c['runId'] for c in self.configs}), 4)
        self.assertEqual({c['commit'] for c in self.configs}, {COMMIT})
        self.assertEqual({c['kitCommit'] for c in self.configs}, {KIT_COMMIT})
        self.assertEqual({c['probeSha256'] for c in self.configs},
                         {sha((self.root / 'probe/instrument.js').read_bytes())})
        with self.assertRaisesRegex(ValueError, "Unexpected slot"):
            self.checker.receipt_data(self.template, self.configs[0], self.root)

    def receipt(self, slot):
        cfg = self.configs[slot]
        raw = copy.deepcopy(self.template)
        raw.pop('screenshot', None)
        raw.update(config=cfg)
        raw['environment']['timeOrigin'] += slot * 180000
        count = raw['gpu']['attempted']
        empty = cfg['queryArm'] == 'empty'
        if empty:
            for f in raw['frames']:
                if f['gpuMs'] is not None:
                    f['gpuMs'] = 0
        raw['gpu'].update(scope=SCOPES[cfg['queryArm']], endedBeforeCallback=count if empty else 0,
                          endedAfterCallback=0 if empty else count,
                          zeroSamples=sum(f['gpuMs'] == 0 for f in raw['frames']))
        return raw

    def test_matched_series_and_mismatches(self):
        with tempfile.TemporaryDirectory() as tmp:
            dest = Path(tmp)
            (dest / 'session.json').write_text(json.dumps(self.meta))
            for i, cfg in enumerate(self.configs):
                (dest / (cfg['runId']+'.json')).write_text(json.dumps(self.receipt(i)))
            decision = self.checker.analyze_session(dest)
            self.assertEqual(decision['issues'], [])
            row = decision['runs'][1]
            self.assertEqual(row['metrics']['gpuMs_p95'], 0)
            self.assertEqual(row['metrics']['zeroSamples'], row['metrics']['gpuSamples'])
            self.assertGreater(row['metrics']['lostOrUnready'], 0)
            cfg = self.configs[1]
            path = dest / (cfg['runId']+'.json')
            original = path.read_bytes()
            path.unlink()
            self.assertFalse(self.checker.analyze_session(dest)['comparison'])
            path.write_bytes(original)
            raw = self.receipt(1)
            raw['environment']['timeOrigin'] -= 180000
            path.write_text(json.dumps(raw))
            self.assertIn('Out-of-order or overlapping slots.', self.checker.analyze_session(dest)['issues'])

    def test_scope_accounting_assets_focus_and_hardware(self):
        cfg = self.configs[1]
        for label, mutate in [
            ("wrong boundary", lambda r: r['gpu'].update(endedAfterCallback=1)),
            ("wrong scope", lambda r: r['gpu'].update(scope=SCOPES['full'])),
            ("wrong cadence", lambda r: r['gpu'].update(cadenceFrames=1)),
            ("wrong zero count", lambda r: r['gpu'].update(zeroSamples=0)),
            ("no resolution", lambda r: r['gpu'].update(supported=False)),
            ("wrong artifact", lambda r: r.update(config=dict(cfg,probeSha256="other"))),
            ("mislabeled arm", lambda r: r.update(config=dict(cfg,queryArm="full"))),
            ("broken accounting", lambda r: r['gpu'].update(lostOrUnready=999)),
            ("wrong game", lambda r: r['runtimeIdentity'].update(commit="other")),
            ("lost focus", lambda r: r['frames'][0].update(focused=False)),
            ("missing asset", lambda r: r['modelAssetReceipt']['entries'].clear()),
            ("software renderer", lambda r: r['environment'].update(renderer='SwiftShader'))]:
            with self.subTest(label=label):
                raw = self.receipt(1)
                mutate(raw)
                with self.assertRaises(ValueError):
                    self.checker.receipt_data(raw, cfg, self.root)

    def test_cli_replay_returns_failure_on_unmatched(self):
        with tempfile.TemporaryDirectory() as tmp:
            session = Path(tmp)
            (session / 'session.json').write_text(json.dumps(self.meta))
            command = [sys.executable, str(Path(__file__).with_name('fire_probe.py')),
                       '--kit', str(KIT), '--analyze', str(session)]
            result = subprocess.run(command, capture_output=True, text=True)
            self.assertEqual(result.returncode, 1, result.stderr)
            self.assertIn('incomplete', result.stdout)
            self.assertEqual(json.loads((session/'summary.json').read_bytes())['comparison'], [])
            (session / 'session.json').write_text(json.dumps(self.stock_meta))
            (session / 'summary.json').write_text('original stock summary')
            rejected = subprocess.run(command, capture_output=True, text=True)
            self.assertNotEqual(rejected.returncode, 0)
            self.assertIn('another protocol', rejected.stderr)
            self.assertEqual((session/'summary.json').read_text(), 'original stock summary')

    def test_kit_identity_drift(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp)
            (p / 'build-identity.json').write_text('{}')
            with self.assertRaisesRegex(ValueError, 'identity mismatch'):
                prepare(p, self.root, p)


if __name__ == "__main__":
    unittest.main(argv=[sys.argv[0]]+unittest_args)
