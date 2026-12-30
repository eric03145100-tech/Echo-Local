"""Stage files for the Echo Local 1.0.2 draft. No published asset is replaced."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import zipfile

tag = 'v1.0.2'
repo = 'eric03145100-tech/Echo-Local'
assert os.environ['GITHUB_REPOSITORY'] == repo
assert os.environ['GITHUB_REF'] == 'refs/tags/' + tag


def assets():
    releases = json.loads(subprocess.check_output(['gh', 'api', 'repos/' + repo + '/releases']))
    draft, = [r for r in releases if r['tag_name'] == tag and r['draft']]
    return {item['name']: item for item in draft['assets']}


existing = assets()
if os.environ['TARGET'] == 'Checksums':
    assert all(a['state'] == 'uploaded' and a['digest'].startswith('sha256:') for a in existing.values())
    manifest = Path('out/SHA256SUMS.txt')
    files = sorted(n for n in existing if n.startswith('EchoLocal-1.0.2-'))
    assert files
    manifest.write_bytes(''.join(existing[n]['digest'][7:] + '  ' + n + '\n' for n in files).encode())
    packages = [manifest]
else:
    packages = sorted(Path('out').glob('EchoLocal-1.0.2-*'))
    assert packages
    for path in packages:
        assert path.suffix in ('.apk', '.zip') and not path.is_symlink()
        with zipfile.ZipFile(path) as z:
            assert z.testzip() is None
for path in packages:
    with path.open('rb') as f:
        h = hashlib.sha256()
        for chunk in iter(lambda: f.read(1024 * 1024), b''):
            h.update(chunk)
        digest = 'sha256:' + h.hexdigest()
    if path.name not in existing:
        subprocess.run(['gh', 'release', 'upload', tag, str(path)], check=True)
    asset = assets()[path.name]
    assert asset['state'] == 'uploaded' and asset['size'] == path.stat().st_size
    assert asset['digest'] == digest
    print(path.name, digest)
