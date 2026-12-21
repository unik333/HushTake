"""Build the offline model scripts with Python 3.10+ and the standard library.
The release archive already contains their output. No package install needed.
"""
import base64
import hashlib
import json
from pathlib import Path
import shutil
import tarfile
import urllib.request
import argparse

RELEASE = "https://github.com/idocinthebox/LavaSR-ONNX-Embedded/releases/download/v1.0.0/"
SOURCES = {
    "denoiser_core.onnx": (RELEASE+"denoiser_core.onnx","515a1be1eea4b1108cc6a758198d726fc506e68ec53d7e522bc2618ff2602175"),
    "backbone.onnx": (RELEASE+"backbone.onnx","0bc915649f765d40ca52bd3a2272a28e8f7636b09c2ee3148662a69041f28cd9"),
    "spec_head.onnx": (RELEASE+"spec_head.onnx","a54a5d5d652aceb76b2f48cf9f0ab3f4def0d44427dc7af641fd24284342a48a"),
    "ort.tgz": ("https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.22.0.tgz","e293551f9d36d003e293d0f2937fee7b3dfdcef76d71d1449b55e2d4157c7aea"),
}
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT/'runtime'
def verify(path, expected):
    h = hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda: f.read(1048576), b''):
            h.update(chunk)
    if h.hexdigest() != expected:
        raise ValueError(f"Unexpected bytes in {path}. Remove this cached file and retry.")

def package(name, stream):
    # Classic local scripts can be loaded with file:// without disabling browser protections.
    size = count = 0
    while chunk := stream.read(6 * 1024**2):
        data = base64.b64encode(chunk)
        (OUT/f'{name}.{count}.js').write_bytes(b'HushPart("'+data+b'");\n')
        size += len(chunk)
        count += 1
    return [size, count]

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache',type=Path,default=ROOT/'.cache')
    cache=parser.parse_args().cache
    cache.mkdir(exist_ok=True,parents=True)
    OUT.mkdir(exist_ok=True)
    manifest={}
    for filename, (url, expected) in SOURCES.items():
        dest = cache/filename
        if not dest.is_file():
            print(f"Downloading {filename}")
            tmp=dest.with_suffix('.tmp')
            with urllib.request.urlopen(url,timeout=180) as src, tmp.open("wb") as f:
                shutil.copyfileobj(src,f)
            verify(tmp, expected)
            tmp.replace(dest)
        verify(dest, expected)
        if filename.endswith('.onnx'):
            with dest.open('rb') as f:
                manifest[dest.stem]=package(dest.stem,f)
        else:
            with tarfile.open(dest,'r:gz') as tg:
                for key,path in [('ort','ort.wasm.min.js'),('loader','ort-wasm-simd-threaded.mjs'),('wasm','ort-wasm-simd-threaded.wasm')]:
                    with tg.extractfile('package/dist/'+path) as f:
                        manifest[key]=package(key,f)
        print("Verified and packed",filename)
    (OUT/'manifest.js').write_text("window.HushKit="+json.dumps(manifest,indent=2)+";\n",encoding="utf8")

if __name__ == '__main__':
    main()
