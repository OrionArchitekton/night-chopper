"""Fire High matched GPU query scope experiment. Requires the extracted NC-10-KIT."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

COMMIT = "db1318a49c3f25040b58e0c568e0f7b7a6dc4269"
KIT_COMMIT = "4b2d5180eff7dbfe8f4fa326ce6019cf9a8f774c"
PROTOCOL = "NC-09-FIRE-QUERY-v1"
PINS = {
    "build-identity.json": "fe680c0ecaedec41f189c250a3af45658254d3bc1e30bbd1680ec57b67cc6217",
    "combined-identity.json": "0b11315ae7054ee67d590ffa8c16ffe9bbb2e10a817b7300bdbcc52894fb6015",
    "probe/instrument.js": "7ed6eee486b640680207150c63b7d9ad808ec61575d2c2b2f9967b5ba5a67470",
    "runner/review.py": "38271248fa57134091a8afd53a99c247b04c480fa6e4dde59bde06945b24873c",
    "runner/analyze.py": "e4a17911053eee312a48a74a6061baac71f9c70bf2a97cf129b924fede8b01cc",
    "runner/protocol.py": "54bf33aa3d479ccbbc29eb65ce9f46a20046dfeab4d032c2307f83029983f08a",
    "runner/runtime.js": "0cd041a61f78c27d364c291089994994b50d8372648bc53d27de30fac59200cc",
    "runner/lock.js": "d4ecc25442b4bba78b1a7a7d7d3e093d349f6bab49991e7b72f328b8d89c3bc6",
    "runner/control.js": "aa5e1548e3457edfb902acf56e04d3f4aa8eb61b0a10732ff230f2721ae18613",
}
SCOPES = {"full": "Commands issued by the game rAF callback",
          "empty": "Adjacent begin/end before the unchanged game rAF callback"}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def replace_once(source, old, new):
    if source.count(old) != 1:
        raise ValueError("Recorder transformation anchor differs: " + old)
    return source.replace(old, new, 1)


def instrument(source):
    source = replace_once(source, "const pending = [];", """const pending = [];
  if (!['full','empty'].includes(config.queryArm)) throw new Error('Invalid NC-09 arm');
  const emptyQuery = config.queryArm === 'empty';""")
    source = replace_once(source, "scope:'Commands issued by the game rAF callback'",
                          f"scope:emptyQuery ? '{SCOPES['empty']}' : '{SCOPES['full']}', "
                          "endedBeforeCallback:0, endedAfterCallback:0, zeroSamples:0")
    source = replace_once(source, "Number.isFinite(ns) && ns > 0", "Number.isFinite(ns) && ns >= 0")
    source = replace_once(source, "item.row.gpuMs = ns / 1e6;", "item.row.gpuMs = ns / 1e6;\n"
                          "          if (ns === 0) gpu.zeroSamples++;")
    source = replace_once(source, "gl.beginQuery(timerExt.TIME_ELAPSED_EXT, q);",
                          """gl.beginQuery(timerExt.TIME_ELAPSED_EXT, q);
      if (emptyQuery) {
        gl.endQuery(timerExt.TIME_ELAPSED_EXT);
        gpu.endedBeforeCallback++;
      }""")
    return replace_once(source, "if (query) gl.endQuery(timerExt.TIME_ELAPSED_EXT);",
                        """if (query && !emptyQuery) {
      gl.endQuery(timerExt.TIME_ELAPSED_EXT);
      gpu.endedAfterCallback++;
    }""")


def prepare(kit, root, out):
    """Build a private overlay from verified bytes. The original kit is read-only."""
    for name, digest in PINS.items():
        data = (kit / name).read_bytes()
        if sha(data) != digest:
            raise ValueError("Kit identity mismatch: " + name)
        target = root / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)

    def edit(name, transform):
        file = root / name
        file.write_bytes(transform(file.read_text(encoding="utf-8")).encode())

    for build in ("combined", "v6"):
        shutil.copytree(kit / "builds" / build, root / "builds" / build)
    edit("probe/instrument.js", instrument)
    probe_hash = sha((root / "probe/instrument.js").read_bytes())
    # The fingerprint travels in config and is enforced again on offline replay.
    rev = sha(Path(__file__).read_text(encoding='utf-8').encode())
    plan = f'''
def plan(candidate, mode='physical'):
    if candidate != 'combined' or mode != 'physical':
        raise ValueError('Unexpected diagnostic candidate or mode')
    return [dict(runId=f'{{i:02d}}-fire-high-{{arm}}', protocol=PROTOCOL, mode=mode,
                 build='combined', series='combined', commit=COMMITS['combined'],
                 scenario='fire-high', quality='high', warmupMs=30000, captureMs=60000,
                 queryArm=arm, kitCommit={KIT_COMMIT!r}, probeSha256={probe_hash!r}, reviewerSha256={rev!r})
            for i, arm in enumerate(('full','empty','empty','full'), 1)]
'''
    def protocol(source):
        source = replace_once(source, "PROTOCOL = 'NC-02-ABBA-v2'", f"PROTOCOL = {PROTOCOL!r}")
        marker = "def plan(candidate, mode='physical'):"
        if source.count(marker) != 1:
            raise ValueError("Unexpected plan definition")
        return source[:source.index(marker)] + plan
    edit("runner/protocol.py", protocol)

    def analyzer(source):
        source = replace_once(source, "and f['gpuMs'] > 0", "and f['gpuMs'] >= 0")
        validate = f"""    scopes = {SCOPES!r}
    arm = cfg['queryArm']
    require(gpu['scope'] == scopes[arm] and gpu['supported'] is True and gpu['cadenceFrames'] == 8,
            'GPU timer absent or wrong query scope/cadence')
    require(all(type(gpu[k]) is int and gpu[k] >= 0 for k in
                ('attempted','completed','skippedBusy','disjoint','lostOrUnready',
                 'endedBeforeCallback','endedAfterCallback','zeroSamples')), 'Invalid query counters')
    expected_end = (gpu['attempted'], 0) if arm == 'empty' else (0, gpu['attempted'])
    require((gpu['endedBeforeCallback'], gpu['endedAfterCallback']) == expected_end
            and gpu['completed'] > 0, 'No usable measured arm or query boundary mismatch')
    require(gpu['zeroSamples'] == gpu_values.count(0), 'Invalid zero count')
    require(all(f['gpuMs'] is None or i % 8 == 0 for i, f in enumerate(frames)),
            'GPU sample on an unscheduled frame')
    require(gpu['attempted'] + gpu['skippedBusy'] == (len(frames) + 7) // 8,
            'Incomplete scheduled-query accounting')
    metrics.update(zeroSamples=gpu_values.count(0), ge15ms=sum(v >= 15 for v in gpu_values),
                   disjoint=gpu['disjoint'], lostOrUnready=gpu['lostOrUnready'], skippedBusy=gpu['skippedBusy'])
"""
        source = replace_once(source, "    def read_clock(text):", validate + "\n    def read_clock(text):")
        source = replace_once(source, "CAPTURED — complete matched hardware series; operator acceptance pending",
                              "CAPTURED — matched NC-09 full/empty query series; inspect both pair directions")
        source = replace_once(source, "# NC-02 capture", "# NC-09 Fire High full/empty query diagnostic")
        return replace_once(source, "    if issues:\n        lines +=", '''    if physical and not issues:
        for run in runs:
            m = run['metrics']
            lines.append(f"- {run['runId']}: {m['gpuSamples']} completed; {m['zeroSamples']} zero; "
                         f"{m['ge15ms']} at or above 15 ms; {m['disjoint']} disjoint; "
                         f"{m['lostOrUnready']} lost/unready; {m['skippedBusy']} busy.")
        lines.extend(['', 'Empty-query values at zero can be timer-resolution floor. '
                       'A tail in empty intervals shows that game draws inside the query are unnecessary '
                       'for that type of reading. A tail confined to full intervals on repeat supports '
                       'workload dependence but does not identify a render pass. Sparse, unresolved '
                       'or unreproduced tails leave attribution open.'])
    if issues:
        lines +=''')
    edit("runner/analyze.py", analyzer)

    def launcher(source):
        source = replace_once(source, "directory = ROOT / 'results' / session_id",
                              f"directory = Path({str(out)!r}) / session_id")
        return replace_once(source, "the twelfth receipt", "the fourth receipt")
    edit("runner/review.py", launcher)
    edit("runner/control.js", lambda source: replace_once(source, "' / 12 · '", "' / 4 · '"))


def run(kit, out, args):
    with tempfile.TemporaryDirectory(prefix="nc09-fire-probe-") as tmp:
        root = Path(tmp)
        prepare(kit, root, out)
        return subprocess.run([sys.executable, "-I", "-c",
                               "import runpy,sys;sys.path.insert(0,sys.argv.pop(1));"
                               "runpy.run_module('review',run_name='__main__')",
                               str(root / "runner"), "--candidate", "combined", *args]).returncode


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--kit", required=True, type=Path)
    p.add_argument("--out", type=Path, default=Path("nc09-results"))
    group = p.add_mutually_exclusive_group()
    group.add_argument("--check", action="store_true")
    group.add_argument("--analyze", type=Path, metavar="SESSION")
    p.add_argument("--chrome", help="Exact Chrome executable for physical launch")
    args = p.parse_args()
    command = []
    if args.check:
        command.append("--check")
    elif args.analyze:
        # A stock session uses the same summary filenames. Check identity before
        # the original analyzer is allowed to regenerate anything in this folder.
        meta = json.loads((args.analyze / "session.json").read_bytes())
        if (meta.get("protocol"), meta.get("candidate"), meta.get("mode")) != (PROTOCOL, "combined", "physical"):
            raise ValueError("Refusing to overwrite summaries from another protocol, candidate, or mode")
        command.extend(["--analyze", str(args.analyze.resolve())])
    if args.chrome:
        command.extend(["--chrome", args.chrome])
    status = run(args.kit.resolve(), args.out.resolve(), command)
    if status or not args.analyze:
        return status
    result = json.loads((args.analyze / "summary.json").read_bytes())
    return 1 if result['issues'] else 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, ValueError) as exc:
        sys.exit(str(exc))
