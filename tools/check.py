"""Check local documentation references, sample format and demo coverage."""
from pathlib import Path
import re
import wave

root = Path(__file__).resolve().parents[1]
for doc in [*root.glob('*.md'), *root.glob('docs/*.md'), root/'index.html', root/'docs/START.html']:
    source = doc.read_text(encoding='utf-8')
    refs = re.findall(r'\]\(([^)]+)\)', source) + re.findall(r'(?:src|href)="([^"]+)"', source)
    for ref in refs:
        path, _, anchor = ref.partition('#')
        if '://' in path or path == 'runtime/manifest.js':
            continue
        target = doc.parent/path if path else doc
        assert target.is_file(), (doc, path)
        if anchor and target.suffix in {'.md', '.html'}:
            content = target.read_text(encoding='utf-8')
            headings = re.findall(r'^#+ (.+)$', content, re.MULTILINE)
            slugs = {re.sub(r'[^\w -]', '', h.lower()).replace(' ', '-') for h in headings}
            assert anchor in slugs or f'id="{anchor}"' in content, (doc, ref)
with wave.open(str(root/'docs/HushTake-Preview.wav')) as w:
    assert w.getparams()[:3] == (1,2,48000)
    assert 51 < w.getnframes()/48000 < 52
for path in ('docs/HushTake.png','docs/Mixer.png','docs/HushTake.mp4','assets/demo.js'):
    assert (root/path).stat().st_size > 10000, path
print('PASS  Local documentation links, media files and WAV format')
