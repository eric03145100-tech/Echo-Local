"""Build the web cache manifest. Model downloads must not block UI upgrades."""
import hashlib
import json
from pathlib import Path

web = Path('web')
core, models = [], []
for file in sorted(web.rglob('*')):
    if not file.is_file() or file.name in {'sw.js', '.nojekyll', 'update.html'}:
        continue
    if file.parent.name == 'codec' and file.suffix not in {'.mjs', '.wasm', '.txt'}:
        continue
    path = './' + file.relative_to(web).as_posix()
    optional = (path.startswith(('./whisper/', './e5/', './ws/')) or
                file.suffix in {'.bin', '.traineddata', '.gguf'} or
                (file.suffix == '.wasm' and file.parent.name != 'codec') or
                file.name == 'tesseract-core-lstm.wasm.js')
    (models if optional else core).append(path)


def revision(paths):
    digest = hashlib.sha256()
    for path in paths:
        digest.update(path.encode())
        digest.update(hashlib.sha256((web / path).read_bytes()).digest())
    return digest.hexdigest()[:16]


(web / 'sw.js').write_text('const core=' + json.dumps(core) +
    '\nconst models=' + json.dumps(models) +
    "\nconst uiRevision='" + revision(core) + "',modelRevision='" + revision(models) + "'\n" +
    Path('service-worker.js').read_text())
