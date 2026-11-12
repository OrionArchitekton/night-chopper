"""Rebuild the pinned local distributions from a clone of OrionArchitekton/night-chopper."""
import argparse
import hashlib
import io
import json
import shutil
import subprocess
import tarfile
import tempfile
from pathlib import Path


ROOT = Path(__file__).resolve().parent
V6_IMPORT = 'd45e4e1830c8f9cb27b3289ce5456389f895b7e3'
V6_IMPORT_TREE = 'b94dbc41b788383b0c1c910bda83d3fb5dcc754d'


def hashes(path):
    return {p.relative_to(path).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in sorted(path.rglob('*')) if p.is_file()}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo', required=True, type=Path, help='Local clone containing the pinned revisions')
    parser.add_argument('--build', choices=['v6', 'gp01', 'pr3'], action='append', help='Default: all three')
    parser.add_argument('--installed-deps', type=Path,
                        help='Optional existing node_modules from this exact lockfile for an offline rebuild')
    args = parser.parse_args()
    npm = shutil.which('npm.cmd') or shutil.which('npm')
    if not npm:
        raise SystemExit('Install Node.js and npm first. Reference environment: Node 24.22.1, npm 11.9.0.')
    pair = json.loads((ROOT / 'build-identity.json').read_text())
    builds = {'v6': pair['baseline'], 'gp01': pair['candidate'],
              'pr3': json.loads((ROOT / 'pr3-identity.json').read_text())}
    git = ['git', '-C', str(args.repo.resolve())]
    for name in args.build or builds:
        identity = builds[name]
        ref = identity.get('sitesCommit') or identity['githubCommit']
        tree = identity['sourceTree']
        if name == 'v6' and subprocess.run(git + ['cat-file', '-e', ref + '^{commit}'],
                                           stderr=subprocess.DEVNULL).returncode:
            # The private GitHub import adds only docs/IMPORT-PROVENANCE.md.
            ref, tree = V6_IMPORT, V6_IMPORT_TREE
        if subprocess.check_output(git + ['rev-parse', ref + '^{tree}'], text=True).strip() != tree:
            raise SystemExit('Unexpected tree for ' + name)
        print('Building', name, ref, tree, flush=True)
        with tempfile.TemporaryDirectory(prefix='nc02-build-') as temporary:
            src = Path(temporary)
            with tarfile.open(fileobj=io.BytesIO(subprocess.check_output(git + ['archive', ref]))) as archive:
                # All admitted trees above are exact, trusted project snapshots.
                archive.extractall(src)
            if hashlib.sha256((src / 'package-lock.json').read_bytes()).hexdigest() != pair['lockfileSha256']:
                raise SystemExit('Lockfile mismatch for ' + name)
            if args.installed_deps:
                deps = args.installed_deps.resolve()
                if hashlib.sha256((deps.parent / 'package-lock.json').read_bytes()).hexdigest() != pair['lockfileSha256']:
                    raise SystemExit('Dependency cache came from a different lockfile')
                shutil.copytree(deps, src / 'node_modules', symlinks=True)
            else:
                subprocess.run([npm, 'ci', '--no-audit', '--no-fund'], cwd=src, check=True)
            for command in ([npm, 'test'], [npm, 'run', 'build']):
                subprocess.run(command, cwd=src, check=True)
            if hashes(src / 'dist') != identity['productionFiles']:
                raise SystemExit('Build differs from pinned distribution: ' + name)
            out = ROOT / 'builds' / name
            if out.exists() and hashes(out) != identity['productionFiles']:
                raise SystemExit('Existing build differs. Move it aside before retrying: ' + str(out))
            if not out.exists():
                out.parent.mkdir(exist_ok=True)
                shutil.copytree(src / 'dist', out)
            print(name, len(identity['productionFiles']), 'files verified', flush=True)


if __name__ == '__main__':
    main()
