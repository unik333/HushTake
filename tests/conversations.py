"""Test shared, separate and left/right microphones with the included synthetic demo.

python tests/conversations.py               # 12 s fixture
python tests/conversations.py --minutes 5   # full-duration regression
Requires the same Playwright setup as smoke.py.
"""
import argparse
import array
import base64
import os
import math
from pathlib import Path
import sys
import tempfile
import time
import wave
from playwright.sync_api import sync_playwright, expect
from smoke import ROOT, DEMO, samples, rms

RATE=48000

def track(path,block,repetitions,channels=1):
    raw=array.array('h',block)
    if sys.byteorder!='little':
        raw.byteswap()
    with wave.open(str(path),'wb') as f:
        f.setparams((channels,2,RATE,0,'NONE','not compressed'))
        for _ in range(repetitions):
            f.writeframes(raw.tobytes())
    return path

def save(page,selector,path,seconds):
    with page.expect_download(timeout=80000) as d:
        page.locator(selector).first.click()
    d.value.save_as(path)
    with wave.open(str(path)) as f:
        assert f.getparams()[:4]==(1,2,RATE,seconds*RATE)
        # Require audible speech at the start, around 45 s, and at the end.
        for t in (0,min(44,seconds-2),seconds-2):
            f.setpos(RATE*t)
            assert rms(samples(f.readframes(RATE*2)))>100

def compare_turns(path):
    with wave.open(str(path)) as f:
        x=samples(f.readframes(RATE*12))
    levels=[20*math.log10(rms(x[round(a*RATE):round(b*RATE)])/32768)
            for a,b in [(.5,3.14),(3.75,6.52),(7.15,9.41)]]
    print(path.name,'RMS dBFS',*[round(d,1) for d in levels],flush=True)
    return max(levels)-min(levels)

def run(folder,rep):
    x,y,z=[samples(base64.b64decode(m['dry'])) for m in DEMO['mics']]
    combined=array.array('h',(v+w for v,w in zip(y,z)))
    mix=track(folder/'mix.wav',(a+b for a,b in zip(x,combined)),rep)
    left=track(folder/'host.wav',x,rep)
    right=track(folder/'guests.wav',combined,rep)
    stereo=track(folder/'stereo.wav',(s for pair in zip(x,combined) for s in pair),rep,2)
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--disable-gpu'])
        a=b.new_page(offline=True,accept_downloads=True)
        errors=[]
        a.on('pageerror',lambda e:errors.append(str(e)))
        a.goto((ROOT/'index.html').as_uri())
        a.click('#example')
        assert a.locator('.channel').count()==3
        for name,files,split in [('Shared',[mix],False),('Files',[left,right],False),('Stereo',[stereo],True)]:
            start=time.monotonic()
            a.select_option('#routingChoice','stereo' if split else 'mix')
            a.set_input_files('#file',files)
            expect(a.locator('#status')).to_be_hidden(timeout=1800000)
            assert not a.is_visible('#message'),a.inner_text('#message')
            assert a.locator('.channel').count()==(0 if name=='Shared' else 2)
            assert a.is_enabled('#save')
            save(a,'#save',folder/(name+'.wav'),12*rep)
            if name=='Shared':
                initial=compare_turns(mix)
                final=compare_turns(folder/'Shared.wav')
                assert final<initial and final<5
            if name!='Shared':
                a.locator('.muteTrack').last.click()
                a.locator('.gain').first.press('ArrowLeft')
                a.locator('.delay').first.fill('100')
                a.locator('.delay').first.press('Tab')
                save(a,'.stem',folder/(name+'-channel.wav'),12*rep)
            print('PASS',name,12*rep,'seconds in %.1f s'%(time.monotonic()-start),flush=True)
        assert not errors,errors
        b.close()

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--minutes',type=int,choices=range(1,11))
    args=parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        run(Path(tmp),args.minutes*5 if args.minutes else 1)
