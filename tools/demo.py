"""Build a single-file listening demo from the app's own precomputed recordings."""
import base64
import hashlib
import html
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
def read(name):
    return (ROOT / name).read_text(encoding="utf-8")

page = read("index.html")
page = page.replace('HushTake · Enhance speech', 'HushTake · Listening demo')
page = page.replace('Clean up speech', 'Hear the difference')
page = page.replace('Reduce room noise and balance voices without uploading your audio.',
                    'Pick a sample to hear it twice, first original, then enhanced.')
page = page.replace('<strong>Hear the difference</strong>', '<strong>Play a comparison</strong>')
page = page.replace('The same phrase plays twice, before and after cleanup.', 'Or press Play and switch mid-sentence with A.')
page = page.replace('Runs offline', 'Offline demo')
page = page.replace('Open files or record.</b> Cleanup starts as soon as your audio opens. Keep this tab open until the download button is ready.',
                    'Try both examples.</b> This demo uses preprocessed recordings. Open the full app to clean up your own files.')
page = page.replace('Recording several people?</b> Open one mixed recording or select up to four synced microphone files together. For two microphones on opposite sides of one stereo file, choose Split left and right microphones before importing.',
                    'Explore the mixer.</b> Choose Quiet guest to adjust the three tracks. Each has gain, mute, delay and a WAV export.')
page = page.replace('Save your work before opening a new file or closing this tab.', 'Save your work before closing this tab.')
page = page.replace('Audio stays on this device.', 'Sample audio only')
page = page.replace('<link rel="icon" href="assets/icon.svg">','')
css = read("src/style.css").replace("../assets/Manrope.ttf","data:font/ttf;base64,"+base64.b64encode((ROOT/"assets/Manrope.ttf").read_bytes()).decode())
css += """
.intro .buttons,.importer,#file,#record{display:none!important}
#listen button{background:#20211f;color:white}
#listen button svg{color:#ff855c}
#listen button[data-active]{color:#20211f}
#listen button[data-active] svg{color:#ae351a}
details{margin:18px 0;color:#575953;font-size:13px;line-height:1.55}
summary{cursor:pointer}pre{white-space:pre-wrap;overflow-wrap:anywhere}
"""
clip = base64.b64encode((ROOT/"docs/HushTake.mp4").read_bytes()).decode()
page = page.replace('src="docs/HushTake.mp4"','src="data:video/mp4;base64,'+clip+'"')
page = page.replace("media-src 'self' blob:","media-src 'self' blob: data:")
page = page.replace('<link rel="stylesheet" href="src/style.css">','<style>'+css+'</style>')
page = page.replace('</main>',"""<details><summary>Audio credits and licenses</summary><p>Solo demo from LJ Speech by Keith Ito and Linda Johnson with simulated noise. Group demo rendered with Flite voices rms, slt and awb. The full offline edition supports user recordings.</p><pre>"""+html.escape(read('LICENSE')+'\n'+read('licenses/Manrope.txt'))+'</pre></details></main>')
hashes=[]
def embed(m):
    name=m.group(1)
    if name in ('runtime/manifest.js','src/engine.js'):
        return ''
    js=read(name)
    if name=='src/app.js':
        js=js[:js.index("$('drop').onclick")] + """document.addEventListener('dragover',e=>e.preventDefault());
document.addEventListener('drop',e=>{e.preventDefault(); message('Open the full offline app to process your own recordings.');});
""" + js[js.index("function download(blob, name)"):]
    assert '</script' not in js.lower()
    digest=base64.b64encode(hashlib.sha256(js.encode()).digest()).decode()
    hashes.append("'sha256-"+digest+"'")
    return '<script>'+js+'</script>'
page=page.replace('<!-- Inline demo for the standalone build -->','<script src="assets/demo.js"></script>')
page=re.sub(r'<script(?: defer)? src="([^"]+)"></script>',embed,page)
page=page.replace("script-src 'self' blob: 'wasm-unsafe-eval'",'script-src '+' '.join(hashes))
out=ROOT/'dist/HushTake-Listen.html'
out.parent.mkdir(exist_ok=True)
out.write_bytes(page.encode())
print(out)
