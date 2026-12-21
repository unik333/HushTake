"""Offline integration tests. Install Playwright and its Chromium browser first.

    python tests/smoke.py

Set CHROMIUM_PATH to test a particular Chromium build.
"""
import array
import base64
import json
import math
import os
from pathlib import Path
import tempfile
import sys
import wave

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
DEMO = json.loads((ROOT / 'assets/demo.js').read_text().split('=',1)[1].strip().rstrip(';'))

def write_wav(path, pcm):
    with wave.open(str(path), 'wb') as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(48000)
        f.writeframes(pcm)

def samples(raw):
    a = array.array('h',raw)
    if sys.byteorder != 'little':
        a.byteswap()
    return a

def rms(a):
    return math.sqrt(sum(x*x for x in a)/len(a))

def export(page, path):
    with page.expect_download() as d:
        page.locator('#save').click()
    d.value.save_as(path)
    with wave.open(str(path), 'rb') as f:
        assert (f.getnchannels(), f.getframerate(), f.getsampwidth()) == (1,48000,2)
        return samples(f.readframes(f.getnframes()))

def run(folder):
    pcm = base64.b64decode(DEMO['dry'])
    raw = folder/'room.wav'
    write_wav(raw,pcm)
    silence = folder/'quiet.wav'
    write_wav(silence,bytes(96000))
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),
            args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--disable-gpu'])
        page = browser.new_page(accept_downloads=True,offline=True)
        failures = []
        page.on('pageerror', lambda error: failures.append(str(error)))
        page.on('request', lambda req: failures.append(req.url) if req.url.startswith(('http:', 'https:')) else None)
        page.goto((ROOT/'index.html').as_uri())
        for width in [390,768,1024,1366]:
            page.set_viewport_size({'width':width,'height':800})
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
        page.click('#help')
        expect(page.locator('#guide')).to_be_visible()
        page.keyboard.press('Escape')
        page.click('#play')
        page.wait_for_timeout(300)
        page.click('#before')
        page.click('#skip')
        page.click('#play')
        assert page.evaluate('current()') >= 5
        result = export(page,folder/'demo.wav')
        assert len(result)*2==len(pcm)
        assert max(abs(a-b) for a,b in zip(result,samples(base64.b64decode(DEMO['wet']))))<=3
        page.locator('#mix').focus()
        page.keyboard.press('Home')
        result = export(page,folder/'mix0.wav')
        assert max(abs(a-b) for a,b in zip(result,samples(pcm)))<=3
        page.locator('#mix').press('End')
        page.locator('#mix').evaluate("el=>{el.value=50;el.dispatchEvent(new Event('input'))}")
        half = export(page,folder/'mix50.wav')
        base = samples(pcm)
        cleaned = samples(base64.b64decode(DEMO['wet']))
        assert all(abs(v-(a+b)/2)<=1 for v,a,b in zip(half,base,cleaned))
        page.locator('#mix').press('End')
        assert page.locator('.settings input').count()==1
        assert not page.locator('#retry').is_visible()
        print('PASS  Playback, A/B, layout, 0% and 100% mix, 48 kHz WAV',flush=True)
        page.set_input_files('#file',silence)
        expect(page.locator('#message')).to_contain_text('silent')
        page.set_input_files('#file',{'name':'bad.wav','mimeType':'audio/wav','buffer':b'bad audio'})
        expect(page.locator('#message')).to_contain_text('decode')
        page.set_input_files('#file',raw)
        expect(page.locator('#status')).to_be_hidden(timeout=120000)
        expect(page.locator('#name')).to_have_text('room.wav')
        assert not page.locator('#message').is_visible(),page.inner_text('#message')
        speech = export(page,folder/'enhanced.wav')
        assert len(speech)*2==len(pcm) and rms(speech)>100
        assert rms(speech[1200:19600]) < rms(samples(pcm)[1200:19600])*.5
        assert max(abs(a-b) for a,b in zip(cleaned,speech))<=4
        assert max(abs(v) for v in speech)<30000
        page.set_input_files('#file',raw)
        expect(page.locator('#after')).to_be_disabled()
        page.click('#cancel')
        expect(page.locator('#status')).to_be_hidden()
        expect(page.locator('#retry')).to_be_visible()
        expect(page.locator('#save')).to_be_hidden()
        page.click('#retry')
        expect(page.locator('#status')).to_be_hidden(timeout=120000)
        expect(page.locator('#message')).to_be_hidden()
        expect(page.locator('#save')).to_be_enabled()
        assert export(page,folder/'retry.wav')==speech
        print('PASS  Invalid files, silence, automatic cleanup, cancellation and retry',flush=True)
        page.click('#demo')
        page.click('#record')
        expect(page.locator('#stop')).to_be_enabled()
        page.wait_for_timeout(1700)
        page.click('#stop')
        expect(page.locator('#raw')).to_be_visible()
        with page.expect_download() as d:
            page.click('#raw')
        assert d.value.path().stat().st_size>1000
        expect(page.locator('#status')).to_be_hidden(timeout=60000)
        expect(page.locator('#name')).to_contain_text('Mic recording.')
        assert not page.locator('#message').is_visible(),page.inner_text('#message')
        print('PASS  Simulated microphone, source download and processing',flush=True)
        assert not failures, failures
        browser.close()
        print('PASS  No HTTP(S) requests or unhandled page errors',flush=True)

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp:
        run(Path(tmp))
