"""Synthetic receipts test the validator and ABBA math. They contain no hardware measurements."""
import copy
import json
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from analyze import analyze_session, receipt_data
from protocol import PROTOCOL, ROOT, SCENES, identities, plan
from review import CaptureServer, validate_builds


def metadata(candidate='gp01', mode='physical'):
    return dict(candidate=candidate, protocol=PROTOCOL, mode=mode, environmentConfirmed=True,
                refreshHz=60, device='fixture-device', gpu='fixture-gpu', os='fixture-os', power='fixture-power',
                browser='fixture-chrome', driver='fixture-driver', monitor='fixture-display')


def synthetic(cfg):
    # 100 ms fictitious intervals. Synthetic absolute starts follow their slots.
    origin = int(cfg['runId'][:2])*200000
    warm, start = 1, 30002
    frames = []
    for t in range(start+100, start+60001, 100):
        frames.append(dict(t=t, dt=100, cpu=3 if cfg['build']=='v6' else 5, callbackStart=t+.2, focused=True,
                           visible=True, drawCalls=20, triangles=800, programs=5, textures=8, geometries=9,
                           gpuMs=None))
    end = frames[-1]['t']
    high = cfg['quality'] == 'high'
    vp = dict(width=100,height=100,dpr=1,canvasWidth=100 if high else 90,canvasHeight=100 if high else 90,
              visualScale=1,screenWidth=100,screenHeight=100,colorDepth=24)
    settings = dict(muted=True,music=False,coach=True,reduceMotion=False,quality=cfg['quality'])
    info = identities(cfg['build'] if cfg['build'] != 'v6' else 'gp01')[cfg['build']]
    env = dict(compatibility=False,webgl2=True,unmaskedRenderer=True,renderer='fixture-renderer',
               vendor='fixture-vendor',userAgent='Fixture browser',platform='fixture-platform',glVersion='WebGL 2.0',
               contextAttributes={},coarsePointer=False,longTaskObserver=True,webdriver=False,timeOrigin=origin,
               viewport=vp,bundle=['/'+p for p in info['productionFiles'] if p.endswith('.js')])
    mission = SCENES[cfg['scenario']][0]
    setup = dict(mission=mission,pilot='niko',aircraft='helicopter',difficulty='rookie',settings=settings,
                 loadout={},aim=dict(clientX=65,clientY=45),renderEffects=dict(shadows=high,antialias=True,
                 visualRandomSeed=0x4e4302,pixelRatio=1 if high else .9))
    events = [dict(t=t,type=kind,phase=phase,visible=True,focused=True) for t,kind,phase in
              [(0,'armed','warmup'),(warm,'warmup-start','warmup'),(start,'capture-start','capture'),
               (end+1,'finished','done')]]
    from analyze import ACTIONS
    for base in (0,20000,40000):
        events.extend(dict(t=start+base+due,dueMs=base+due,action=action,code=key,type='scripted-key',phase='capture')
                      for due,action,key in ACTIONS)
    for t,clock in [(start,'00:30'),(end,'01:30')]:
        events.append(dict(t=t,type='hud',phase='capture',mission=mission.upper(),aircraft='HELICOPTER',simulatorClock=clock))
    receipt = dict(entries=[], atT=start, activeAircraft=dict(adapterCount=0,status=None))
    if cfg['build'] != 'v6':
        receipt['activeAircraft'] = dict(adapterCount=1,status='ready')
        models = json.loads((ROOT/'builds'/cfg['build']/'gp01/manifest.json').read_text())['assets']
        for model in models:
            receipt['entries'].append(dict(path='/gp01/'+model['name'],sameOrigin=True,status=200,
                                           decodedBytes=model['bytes'],startTime=0,responseEnd=1))
    return dict(schema=2,phase='done',physicalEligible=True,config=cfg,invalidReasons=[],setup=setup,
                environment=env,viewportEnd=vp,modelAssetReceipt=receipt,warmupStartT=warm,captureStartT=start,
                captureEndT=end,endT=end+5,events=events,frames=frames,elapsedCaptureMs=end-start,
                loop=dict(matchingCallbacks=1,expectedGameSchedulingPerFrame=1,intervals=len(frames),
                          capturedCallbacks=len(frames)+30),gameClock=dict(captureStart='00:30',captureEnd='01:30'),
                longTasks=[],gpu=dict(attempted=0,completed=0,disjoint=0,lostOrUnready=0,supported=False))


class ProtocolTests(unittest.TestCase):
    def test_matrix_and_server(self):
        for name in ('gp01','pr3'):
            configs = plan(name)
            self.assertEqual(len(configs),12)
            for i in (0,4,8):
                self.assertEqual([c['build'] for c in configs[i:i+4]],['v6',name,name,'v6'])
            with tempfile.TemporaryDirectory() as d, CaptureServer(Path(d),metadata(name),validate_builds(name)) as s:
                thread=threading.Thread(target=s.serve_forever, daemon=True)
                thread.start()
                try:
                    page = urlopen(s.origin).read().decode()
                    self.assertIn('/_review/lock.js',page)
                    self.assertIn('data-game-entry="/assets/',page)
                    self.assertNotIn('type="module" crossorigin src=',page)
                    for file in ('instrument.js','control.js','lock.js'):
                        self.assertEqual(urlopen(s.origin+'/_review/'+file).status,200)
                finally:
                    s.shutdown()
                    thread.join()

    def test_receipt_order_and_retry(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            session=metadata()
            (root/'session.json').write_text(json.dumps(session))
            with CaptureServer(root,session,{}) as server:
                thread=threading.Thread(target=server.serve_forever,daemon=True)
                thread.start()
                def post(row):
                    req = Request(server.origin+'/_review/trace',data=json.dumps(row).encode(),
                                  headers={'Origin':server.origin,'X-Review-Token':server.nonce})
                    with urlopen(req) as response:
                        return json.load(response)
                try:
                    with self.assertRaises(HTTPError) as before:
                        post(synthetic(server.plan[1]))
                    self.assertEqual(before.exception.code,409)
                    trace=synthetic(server.plan[0])
                    self.assertEqual(post(trace)['saved'],trace['config']['runId']+'.json')
                    self.assertEqual(post(trace)['done'],False)
                    self.assertEqual(server.next_index,1)
                    trace['invalidReasons'].append('conflicting retry')
                    with self.assertRaises(HTTPError) as conflict:
                        post(trace)
                    self.assertEqual(conflict.exception.code,409)
                    self.assertEqual(server.next_index,1)
                finally:
                    server.shutdown()
                    thread.join()

    def test_gates(self):
        cfg = plan('gp01')[1]
        raw = synthetic(cfg)
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            self.assertEqual(receipt_data(raw, cfg, root)['metrics']['gpuMs_p95'],None)
            for path, value in [(('frames',2,'visible'),False),(('events',1,'focused'),False),
                                (('loop','matchingCallbacks'),2), (('gpu','completed'),3),
                                (('environment','renderer'),'ANGLE SwiftShader'),
                                (('frames',9,'dt'),50), (('setup','renderEffects','shadows'),False),
                                (('config','commit'),'other'), (('captureEndT',),1),
                                (('config','mode'),'smoke')]:
                with self.subTest(key=path):
                    damaged = copy.deepcopy(raw)
                    obj = damaged
                    for k in path[:-1]:
                        obj = obj[k]
                    obj[path[-1]] = value
                    with self.assertRaises(ValueError):
                        receipt_data(damaged,cfg,root)

    def test_measured_pairs_and_blockers(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            (root/'session.json').write_text(json.dumps(metadata()))
            for cfg in plan('gp01'):
                (root/(cfg['runId']+'.json')).write_text(json.dumps(synthetic(cfg)))
            result = analyze_session(root)
            self.assertEqual(result['issues'], [])
            rows = [r for r in result['comparison'] if r['metric']=='cpuMs_p95']
            self.assertEqual(len(rows),3)
            for r in rows:
                self.assertEqual([r[k] for k in ('firstDelta','reverseDelta','meanDelta')],[2,2,2])
            file=root/'02-harbor-high-gp01.json'
            raw=json.loads(file.read_text())
            raw['gameClock']['captureEnd']='01:21'
            file.write_text(json.dumps(raw))
            result=analyze_session(root)
            self.assertTrue(any('simulation-clock drift' in i for i in result['issues']))
            self.assertFalse(result['comparison'])
            file.unlink()
            self.assertFalse(analyze_session(root)['comparison'])
            (root/'session.json').write_text(json.dumps(metadata(mode='smoke')))
            self.assertIn('SMOKE ONLY',analyze_session(root)['decision'])
