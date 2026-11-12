"""Validate raw ABBA slots before calculating paired descriptive differences."""
import csv
import hashlib
import json
import math
import re
from pathlib import Path
from statistics import mean

from protocol import PROTOCOL, ROOT, SCENES, identities, plan

COUNTERS = ('drawCalls', 'triangles', 'geometries', 'textures', 'programs')
LIFECYCLE_ERRORS = {'blur', 'pagehide', 'freeze', 'invalid', 'resize', 'webglcontextlost',
                    'webglcontextrestored', 'error'}
SOFTWARE_RENDERER = re.compile(r'swiftshader|llvmpipe|software|warp|lavapipe|basic render|softpipe|virtualbox|virgl', re.I)
ACTIONS = [(4000, 'keydown', 'Space'), (9000, 'keyup', 'Space'), (11000, 'keydown', 'KeyQ'),
           (11150, 'keyup', 'KeyQ'), (14000, 'keydown', 'KeyE'), (14150, 'keyup', 'KeyE')]
ERROR_TYPES = (OSError, ValueError, TypeError, KeyError, IndexError, AttributeError, OverflowError)


def require(condition, message):
    if not condition:
        raise ValueError(message)


def numeric(value):
    return type(value) in (float, int) and math.isfinite(value)


def load(path):
    return json.loads(path.read_text(encoding='utf-8'))


def summarize(values):
    ordered = sorted(values)
    return {key: ordered[math.ceil(len(ordered) * p) - 1] if ordered else None
            for key, p in [('p50', .50), ('p95', .95), ('p99', .99), ('max', 1)]}


def receipt_data(raw, cfg, directory):
    require(raw['config'] == cfg, 'Unexpected slot/build/commit or protocol')
    require(raw['schema'] == 2 and raw['phase'] == 'done', 'Incomplete recorder output')
    require(raw['invalidReasons'] == [], 'Recorder rejection: ' + str(raw['invalidReasons']))
    physical = cfg['mode'] == 'physical'
    require(raw['physicalEligible'] is physical, 'Eligibility mismatch')
    env = raw['environment']
    require(env['webgl2'] is True and env['compatibility'] is False, 'WebGL2 unavailable')
    if physical:
        require(env['unmaskedRenderer'] and env['renderer'] and not SOFTWARE_RENDERER.search(env['renderer']),
                'Hardware renderer unavailable')
        require(env['webdriver'] is False and 'headless' not in env['userAgent'].lower(), 'Emulated or headless browser')
    fp = identities(cfg['build'] if cfg['build'] != 'v6' else 'gp01')[cfg['build']]['productionFiles']
    require(env['bundle'] == ['/' + p for p in fp if p.endswith('.js')], 'Production module differs')
    vp = env['viewport']
    require(vp == raw['viewportEnd'] and all(numeric(x) and x > 0 for x in vp.values()), 'Viewport/DPR changed')
    setup = raw['setup']
    mission, quality = SCENES[cfg['scenario']]
    require((setup['mission'], setup['pilot'], setup['aircraft'], setup['difficulty'])
            == (mission, 'niko', 'helicopter', 'rookie'), 'Unexpected pilot, craft, mission, or difficulty')
    opt = setup['settings']
    require(opt['quality'] == quality and opt['muted'] is True and opt['music'] is False and
            opt['reduceMotion'] is False and opt['coach'] is True, 'Settings differ')
    require(all(x == 0 for x in setup['loadout'].values()), 'Non-stock loadout')
    require(setup['aim'] == dict(clientX=math.floor(vp['width']*.65+.5), clientY=math.floor(vp['height']*.45+.5)),
            'Pointer aim differs')
    effective = setup['renderEffects']
    require(effective['shadows'] is (quality == 'high') and effective['visualRandomSeed'] == 0x4e4302,
            'Effective shadows or visual seed differs')
    ratio = min(vp['dpr'], 1.7 if quality == 'high' else .9)
    require(effective['pixelRatio'] == ratio and vp['canvasWidth'] == math.floor(vp['width'] * ratio)
            and vp['canvasHeight'] == math.floor(vp['height'] * ratio), 'Effective drawing buffer differs')

    warm, start, end = (raw[k] for k in ('warmupStartT', 'captureStartT', 'captureEndT'))
    require(all(numeric(x) for x in (warm, start, end, env['timeOrigin'], raw['endT']))
            and warm >= 0 and start - warm >= cfg['warmupMs'] - .001
            and end - start >= cfg['captureMs'] - .001 and raw['endT'] >= end, 'Incomplete warmup/capture')
    events = raw['events']
    for name in ('armed','warmup-start','capture-start','finished'):
        mark = [e for e in events if e['type'] == name]
        require(len(mark) == 1 and mark[0].get('visible') is True and mark[0].get('focused') is True,
                'Missing foreground marker: ' + name)
    for e in events:
        if e['phase'] in ('warmup', 'capture'):
            require(e['type'] not in LIFECYCLE_ERRORS and e.get('focused', True) and e.get('visible', True),
                    'Lifecycle invalidated run')
    keys = [(e['dueMs'], e['action'], e['code']) for e in events if e['type'] == 'scripted-key']
    expected = [(cycle+offset, action, code) for cycle in range(0, cfg['captureMs'], 20000)
                for offset, action, code in ACTIONS if cycle+offset < cfg['captureMs']]
    require(keys == expected, 'Scripted input differs')
    hud = [e for e in events if e['phase'] == 'capture' and e['type'] == 'hud']
    if physical:
        require(len({e['simulatorClock'] for e in hud}) > 1 and all(mission.upper() in e['mission'] and
                'HELICOPTER' in e['aircraft'] for e in hud), 'No advancing matched mission HUD')
    receipt = raw['modelAssetReceipt']
    if cfg['build'] == 'v6':
        require(not receipt['entries'] and receipt['activeAircraft']['adapterCount'] == 0, 'Unexpected GP01 assets')
    else:
        expected_bytes = {('/gp01/' + asset['name']): asset['bytes'] for asset in
                          load(ROOT / 'builds' / cfg['build'] / 'gp01' / 'manifest.json')['assets']}
        require(set(expected_bytes) == {e['path'] for e in receipt['entries']} and all(
            e['sameOrigin'] and 200 <= e['status'] < 300 and e['decodedBytes'] == expected_bytes[e['path']]
            and 0 <= e['startTime'] <= e['responseEnd'] <= receipt['atT'] for e in receipt['entries']),
            'Missing or incomplete model transfer')
        require(receipt['activeAircraft'] == {'adapterCount':1, 'status':'ready'}, 'Aircraft adapter not ready')

    frames = raw['frames']
    loop = raw['loop']
    require(frames and loop['matchingCallbacks'] == 1 and loop['expectedGameSchedulingPerFrame'] == 1 and
            loop['intervals'] == len(frames) and loop['capturedCallbacks'] > len(frames), 'Single-loop evidence missing')
    prev = start
    for f in frames:
        require(f['focused'] is True and f['visible'] is True, 'Hidden/unfocused interval')
        require(all(numeric(f[k]) for k in ('t','dt','cpu','callbackStart')) and f['cpu'] >= 0 and
                f['dt'] > 0 and abs(f['t'] - prev - f['dt']) < .001, 'Invalid frame interval/CPU sample')
        require(all(type(f[k]) is int and f[k] >= 0 for k in COUNTERS) and f['drawCalls'] and f['triangles'],
                'Missing render counters')
        require(f['gpuMs'] is None or numeric(f['gpuMs']) and f['gpuMs'] > 0, 'Malformed GPU timing')
        prev = f['t']
    require(prev == end and prev - frames[-1]['dt'] - start < cfg['captureMs'] and
            abs(end-start-raw['elapsedCaptureMs']) < .001, 'Capture end differs')
    gpu_values = [f['gpuMs'] for f in frames if f['gpuMs'] is not None]
    gpu = raw['gpu']
    require(len(gpu_values) == gpu['completed'] and gpu['attempted'] == gpu['completed'] + gpu['disjoint']
            + gpu['lostOrUnready'] and (gpu['supported'] or gpu['attempted'] == 0), 'Invalid GPU query accounting')

    tasks = raw['longTasks']
    require(all(numeric(t['t']) and numeric(t['duration']) and t['duration']>=0 for t in tasks), 'Invalid long task')
    overlapping = [t for t in tasks if t['t'] < end and t['t'] + t['duration'] > start]
    measured_tasks = env['longTaskObserver']
    metrics = dict(frames=len(frames), elapsedMs=end-start, warmupElapsedMs=start-warm, gpuSamples=len(gpu_values),
                   longTasks=len(overlapping) if measured_tasks else None,
                   longTaskOverlapMs=sum(min(end,t['t']+t['duration'])-max(start,t['t']) for t in overlapping)
                                      if measured_tasks else None)
    for src, label in [('dt','rafMs'),('cpu','cpuMs'),('gpuMs','gpuMs')] + [(k,k) for k in COUNTERS]:
        values = gpu_values if src == 'gpuMs' else [f[src] for f in frames]
        for stat, value in summarize(values).items():
            metrics[label+'_'+stat] = value
    if 'screenshot' in raw:
        pic = raw['screenshot']
        require(pic['file'] == cfg['runId']+'.png' and
                hashlib.sha256((directory / pic['file']).read_bytes()).hexdigest() == pic['sha256'], 'Screenshot mismatch')

    def read_clock(text):
        match = re.fullmatch(r'(\d+):([0-5]\d)', text)
        require(match is not None, 'Invalid in-game clock')
        return int(match[1]) * 60 + int(match[2])
    clock = raw['gameClock']
    clock_start, clock_end = (read_clock(clock[k]) for k in ('captureStart','captureEnd'))
    require(clock_end >= clock_start and (not physical or clock_end > clock_start), 'Simulation clock stalled or reset')
    metrics.update(simulationStartSec=clock_start, simulationEndSec=clock_end, simulationElapsedSec=clock_end-clock_start)
    worst = []
    for i in sorted(range(len(frames)), key=lambda i: -frames[i]['dt'])[:5]:
        f = frames[i]
        p = frames[i-1] if i else {}
        left, right = f['t'] - f['dt'], f['t']
        worst.append(dict(frameIndex=i, endOffsetMs=right-start, intervalMs=f['dt'],
                          precedingCpuMs=p.get('cpu'), precedingSampledGpuMs=p.get('gpuMs'),
                          overlappingLongTasks=sum(t['t']<right and t['t']+t['duration']>left for t in overlapping)
                          if measured_tasks else None))
    device = {k:env[k] for k in ('platform', 'userAgent', 'renderer', 'vendor', 'glVersion', 'contextAttributes',
                                   'coarsePointer','longTaskObserver')}
    device['viewport'] = {k:v for k,v in vp.items() if k not in ('canvasWidth','canvasHeight')}
    return dict(metrics=metrics, gpu=gpu, worstIntervals=worst, device=device,
                controls=dict(viewport=vp, setup=setup, timerSupported=gpu['supported']),
                start=env['timeOrigin']+warm, end=env['timeOrigin']+raw['endT'])


def rows_csv(path, records, fields):
    with path.open('w', encoding='utf-8', newline='') as out:
        w = csv.DictWriter(out, fieldnames=fields)
        w.writeheader()
        w.writerows(records)


def analyze_session(directory):
    directory = Path(directory)
    issues, runs, pairs = [], [], []
    metadata = load(directory / 'session.json')
    candidate, mode = metadata['candidate'], metadata['mode']
    configs = plan(candidate, mode)
    physical = mode == 'physical'
    if metadata.get('protocol') != PROTOCOL:
        issues.append('Unexpected session protocol.')
    if physical and (metadata.get('environmentConfirmed') is not True or
        not numeric(metadata.get('refreshHz')) or not 0 < metadata['refreshHz'] < 2000 or
        not all(isinstance(metadata.get(k),str) and metadata[k].strip().lower() not in ('', 'unknown', 'n/a')
                for k in ('device','gpu','driver','monitor','power','os','browser'))):
        issues.append('Missing actual physical workstation metadata/attestation.')
    for cfg in configs:
        stem = cfg['runId']
        row = dict(runId=stem, scenario=cfg['scenario'], build=cfg['build'], commit=cfg['commit'], status='MISSING')
        path = directory / (stem+'.json')
        if path.is_file():
            try:
                row.update(receipt_data(load(path), cfg, directory))
                row['status'] = 'VALID' if physical else 'SMOKE'
            except ERROR_TYPES as exc:
                row.update(status='REJECTED', reason=str(exc))
                issues.append(stem+': '+str(exc))
        runs.append(row)
    completed = [r for r in runs if 'metrics' in r]
    if len(completed) != len(configs):
        issues.append(f'{len(completed)} of {len(configs)} usable slots.')
    if physical:
        issues.extend(r['runId'] + ': supported GPU timer returned zero usable samples.'
                      for r in completed if r['gpu']['supported'] and not r['metrics']['gpuSamples'])
    if any(r['device'] != completed[0]['device'] for r in completed):
        issues.append('Hardware renderer, browser or viewport/DPR changed across runs.')
    if any(a['end'] >= b['start'] for a,b in zip(completed, completed[1:])):
        issues.append('Out-of-order or overlapping slots.')
    for scene in SCENES:
        block = [r for r in completed if r['scenario'] == scene]
        if physical and len(block) == 4:
            # The game's visible mission clock truncates seconds. A larger range
            # means the four runs exercised different portions of the mission.
            for k in ('simulationStartSec','simulationEndSec','simulationElapsedSec'):
                stamps = [r['metrics'][k] for r in block]
                if max(stamps) - min(stamps) > 1:
                    issues.append(scene + ': simulation-clock drift (' + k + ').')
        if block and any(r['controls'] != block[0]['controls'] for r in block):
            issues.append(scene + ': effective scene, settings, aim, loadout, or drawing buffer differs.')
    # Never derive hardware deltas from shortened smoke samples, aborted or mixed series.
    if physical and not issues:
        for block_start in range(0, len(configs), 4):
            a1,b1,b2,a2 = runs[block_start:block_start+4]
            for metric in a1['metrics']:
                values = [r['metrics'][metric] for r in (a1,b1,b2,a2)]
                if any(x is None for x in values):
                    continue
                av,bv,cv,dv = values
                pairs.append(dict(scenario=a1['scenario'], metric=metric, A1=av, B1=bv, B2=cv, A2=dv,
                                  firstDelta=bv-av, reverseDelta=cv-dv, meanBaseline=mean([av,dv]),
                                  meanCandidate=mean([bv,cv]), meanDelta=mean([bv-av,cv-dv])))
    if not physical:
        decision = 'SMOKE ONLY — foreground hardware capture OPEN'
    elif issues:
        decision = 'OPEN — incomplete, rejected or unmatched hardware series'
    else:
        decision = 'CAPTURED — complete matched hardware series; operator acceptance pending'
    result = dict(decision=decision, candidate=candidate, mode=mode, issues=issues, runs=runs, comparison=pairs)
    (directory/'summary.json').write_text(json.dumps(result, indent=2, allow_nan=False), encoding='utf-8')
    rows = [dict(runId=r['runId'],status=r['status'],**r.get('metrics',{})) for r in runs]
    rows_csv(directory/'runs.csv', rows, list(dict.fromkeys(k for r in rows for k in r)))
    rows_csv(directory/'comparison.csv', pairs,
             ['scenario','metric','A1','B1','B2','A2','firstDelta','reverseDelta','meanBaseline','meanCandidate','meanDelta'])
    lines = ['# NC-02 capture', '', decision, '', '| Slot | State | rAF p50 / p95 / p99 (ms) | CPU p95 (ms) | GPU p95 (ms) |',
             '|---|---|---|---:|---:|']
    for r in runs:
        m = r.get('metrics', {})
        def fmt(key):
            return '—' if m.get(key) is None else f'{m[key]:.3f}'
        lines.append(f"| {r['runId']} | {r['status']} | " + ' / '.join(fmt('rafMs_'+s) for s in ['p50','p95','p99'])
                     + ' | ' + fmt('cpuMs_p95') + ' | ' + fmt('gpuMs_p95') + ' |')
    if issues:
        lines += ['', '## Open items', ''] + ['- ' + s for s in issues]
    lines += ['', 'Raw game-loop intervals, CPU callback wall time and GPU query samples describe different clocks. '
              'GPU blanks indicate unavailable samples. Renderer counts come from Three.js. '
              'Each ABBA delta is B minus A. Inspect both pair directions before attributing a difference.']
    (directory/'summary.md').write_text('\n'.join(lines)+'\n', encoding='utf-8')
    return result
