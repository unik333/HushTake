"""Reproducible listening fixtures. Requires scipy, numpy and Playwright.
The reference is the LJ Speech pair credited in THIRD_PARTY.md.
Tests pause levels, sample peaks and waveform fidelity to the clean reference.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
import os
import numpy as np
from scipy import signal
from scipy.io import wavfile
from playwright.sync_api import sync_playwright, expect
from smoke import ROOT

def rms(a):
    return np.sqrt(np.mean(a*a))

def norm(a):
    return a/rms(a)

def fixtures():
    rate, original=wavfile.read(ROOT/'tests/LJ-reference.wav')
    x=norm(original.astype(float)/32768)*.075
    n=len(x)
    t=np.arange(n)/rate
    rng=np.random.default_rng(28371)
    white=rng.normal(size=n)
    def lowpass(fc):
        return signal.sosfilt(signal.butter(3,fc,fs=rate,output='sos'),white)
    def tone(f):
        return np.sin(2*np.pi*f*t)
    taps=np.zeros(n)
    for offset in np.arange(1600,n-6400,9300):
        i=offset+rng.integers(0,2500)
        taps[i:i+1500]+=rng.normal(size=1500)*np.exp(-np.arange(1500)/355)
    cases={
        'hiss': white,
        'fan': norm(lowpass(850))+.37*white+.6*tone(158),
        'hum': tone(50)+.87*tone(100)+.54*tone(150)+.23*tone(200)+.08*white,
        'road': norm(lowpass(570))*(.5+.4*tone(.22))+.26*white+.7*np.sin(2*np.pi*160*t+135*tone(.67)),
        'taps': .56*norm(taps)+.43*white+.67*norm(lowpass(1400))
    }
    yield 'clean',np.rint(x*32767).astype('<i2')
    for name,noise in cases.items():
        yield name, np.rint(np.clip(x+norm(noise)*.03,-.999,.999)*32767).astype('<i2')

def db(pcm, sl):
    return 20*np.log10(max(rms(pcm[sl].astype(float)/32768),1e-10))

def run(page,folder):
    for name,samples in fixtures():
        if name=='clean':
            reference=samples.astype(float)
        def similarity(x):
            # Scale-invariant signal-to-distortion ratio against aligned reference.
            clean=reference*np.sum(reference*x)/np.sum(reference**2)
            return 20*np.log10(rms(clean)/max(1e-12,rms(x-clean)))
        src=folder/(name+'.wav')
        wavfile.write(src,48000,samples)
        page.set_input_files('#file',src)
        expect(page.locator('#status')).to_be_hidden(timeout=120000)
        assert not page.is_visible('#message'),page.inner_text('#message')
        with page.expect_download() as d:
            page.click('#save')
        rate,pcm=wavfile.read(d.value.path())
        assert rate==48000 and pcm.shape==samples.shape
        assert np.max(np.abs(pcm.astype(float))) < 30000
        results=[samples,pcm]
        pause=[db(a,slice(1200,18400)) for a in results]
        body=[db(a,slice(28000,-29000)) for a in results]
        quality=[similarity(a) for a in results]
        print(name,'pause',*[round(v,1) for v in pause],'body',*[round(v,1) for v in body],
              'SI-SDR',*[round(v,1) for v in quality],flush=True)
        assert body[1]>-30
        if name=='clean':
            assert quality[1]>11
        else:
            assert pause[1]<pause[0]-20 and quality[1]>quality[0]+1

if __name__=='__main__':
    with sync_playwright() as p, TemporaryDirectory() as folder:
        b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--disable-gpu'])
        a=b.new_page(offline=True,accept_downloads=True)
        a.goto((ROOT/'index.html').as_uri())
        run(a,Path(folder))
        b.close()
