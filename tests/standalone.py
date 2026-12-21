import os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--disable-gpu'])
 p=b.new_page(offline=True)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
 p.on('request',lambda r:errors.append(r.url) if r.url.startswith('http') else None)
 p.goto((Path(__file__).resolve().parents[1]/'dist/HushTake-Listen.html').as_uri())
 for w in [360,390,820,1280]:
  p.set_viewport_size({'width':w,'height':800})
  assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
 p.click('#room')
 expect(p.locator('#cue')).to_contain_text('Enhanced',timeout=9000)
 p.click('#guest')
 expect(p.locator('#cue')).to_contain_text('Enhanced',timeout=10000)
 assert p.locator('.channel').count()==3
 p.click('#before')
 p.click('#play')
 with p.expect_download() as d:p.click('#save')
 assert d.value.path().stat().st_size>1000000
 assert not errors
 print('Standalone demo passed')
