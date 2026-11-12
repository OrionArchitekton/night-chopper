"""Shared capture protocol for the immutable paired builds."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROTOCOL = 'NC-02-ABBA-v2'
COMMITS = {
    'v6': '4f3a23d36ea6e3bd2e3dc27bf8022ac237554eeb',
    'gp01': '5908f3d64ff9845830af61f3ca8f4adf2386d603',
    'pr3': '0f9253a4ef1f9e6263fbaa52572ddb8ada1bdcb4',
}
SCENES = {
    'harbor-high': ('Harbor Lights', 'high'),
    'fire-high': ('Wildfire Reach', 'high'),
    'rain-low': ('Rainfall Basin', 'low'),
}


def identities(candidate):
    base = json.loads((ROOT / 'build-identity.json').read_text(encoding='utf-8'))
    if candidate == 'pr3':
        candidate_info = json.loads((ROOT / 'pr3-identity.json').read_text(encoding='utf-8'))
    else:
        candidate_info = base['candidate']
    if (base['baseline']['sitesCommit'], candidate_info['githubCommit']) != (COMMITS['v6'], COMMITS[candidate]):
        raise ValueError('Pinned commit differs from packaged identity')
    return {'v6': base['baseline'], candidate: candidate_info}


def plan(candidate, mode='physical'):
    if candidate not in ('gp01', 'pr3') or mode not in ('physical', 'smoke'):
        raise ValueError('Unexpected candidate or capture mode')
    configs = []
    warm, capture = (30000, 60000) if mode == 'physical' else (500, 1500)
    for scene, (_, quality) in SCENES.items():
        for build in ('v6', candidate, candidate, 'v6'):
            configs.append(dict(runId=f'{len(configs)+1:02d}-{scene}-{build}', protocol=PROTOCOL,
                                mode=mode, build=build, commit=COMMITS[build], scenario=scene,
                                quality=quality, warmupMs=warm, captureMs=capture))
    return configs
