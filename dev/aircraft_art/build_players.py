"""Regenerate both pilots' player GLBs and refresh their GP01 manifest sizes.

Run from any directory with Python 3.8+ using only the standard library.
"""
import json
from pathlib import Path

from airplane import generate as generate_airplane
from helicopter import build as generate_helicopter


ASSETS = Path(__file__).resolve().parents[2] / 'public' / 'gp01'


def main():
    manifest_path = ASSETS / 'manifest.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
    entries = {entry['name']: entry for entry in manifest['assets']}
    for pilot in ('niko', 'kyrie'):
        for craft, generate in (('helicopter', generate_helicopter), ('airplane', generate_airplane)):
            name = f'{craft}-{pilot}.glb'
            entry = entries[name]
            generate(pilot)
            entry['bytes'] = (ASSETS / name).stat().st_size
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding='utf-8')


if __name__ == '__main__':
    main()
