"""Bundle the public project files and the verified local runtime for offline use."""
import hashlib
import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
manifest = ROOT / 'runtime/manifest.js'
if not manifest.exists():
    raise SystemExit('Run python tools/pack.py first.')
data = json.loads(manifest.read_text().split('=',1)[1].strip().rstrip(';'))
files = [ROOT/f for f in ('index.html','.gitignore','LICENSE','START-HERE.txt','README.md','THIRD_PARTY.md','TESTS.md',
         'assets/icon.svg','assets/Manrope.ttf','assets/demo.js','tools/pack.py','tools/release.py','tests/smoke.py','tests/conversations.py','tests/LJ-reference.wav','tests/noise.py')]
files.extend(ROOT/f for f in ('CHANGELOG.md','CONTRIBUTING.md','SECURITY.md','docs/HushTake.png','docs/HushTake-Preview.wav'))
for pattern in ('licenses/*.txt','src/*.js','src/*.css'):
    files.extend(sorted(ROOT.glob(pattern)))
files.extend(ROOT / f for f in (
    'docs/INDEX.md','docs/FAQ.md','docs/START.html','docs/RELEASE.md','.editorconfig',
    'docs/GUIDE.md','docs/DEVELOPMENT.md','docs/Mixer.png','docs/HushTake.mp4',
    'CODE_OF_CONDUCT.md','requirements-dev.txt','tools/demo.py','tools/check.py',
    'tests/listen.py','tests/standalone.py','.gitattributes','.github/workflows/checks.yml',
    '.github/ISSUE_TEMPLATE/bug.md','.github/ISSUE_TEMPLATE/feature.md',
    '.github/PULL_REQUEST_TEMPLATE.md'))
files.append(manifest)
for key, (size,count) in data.items():
    files.extend(ROOT/f'runtime/{key}.{i}.js' for i in range(count))
out = ROOT/'dist/HushTake-0.3.zip'
out.parent.mkdir(exist_ok=True)
with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=4) as z:
    for f in files:
        z.write(f,'HushTake/'+f.relative_to(ROOT).as_posix())
with zipfile.ZipFile(out) as z:
    bad = z.testzip()
    if bad:
        raise SystemExit('Corrupt file '+bad)
print(f'{out} · {len(files)} entries · {out.stat().st_size:,} bytes')

digest = hashlib.sha256()
with out.open('rb') as stream:
    for block in iter(lambda: stream.read(1024**2), b''):
        digest.update(block)
(out.parent/'SHA256SUMS.txt').write_text(digest.hexdigest()+'  '+out.name+chr(10), encoding='ascii')
