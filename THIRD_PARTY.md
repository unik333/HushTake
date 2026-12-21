# Credits and redistribution

The HushTake application code is MIT licensed. The following components retain their own terms. The offline distribution stores model and runtime bytes as Base64 data in numbered JavaScript files. Decoding restores the original binaries. The source distribution can recreate these files with [the packer](tools/pack.py), which lists the exact URLs and SHA-256 checksums.

## Speech processing

- [LavaSR v2 by Yatharth Sharma](https://github.com/ysharma3501/LavaSR), [original weights](https://huggingface.co/YatharthS/LavaSR) including its UL-UNAS denoiser, and [idocinthebox's ONNX exports v1.0.0](https://github.com/idocinthebox/LavaSR-ONNX-Embedded/releases/tag/v1.0.0) under [Apache 2.0](licenses/Apache-2.0.txt). The three exported graphs are used unchanged. See also [Topping1's reference runtime](https://github.com/Topping1/LavaSR-ONNX).
- [Vocos](https://github.com/gemelo-ai/vocos), [MIT notice](licenses/Vocos.txt). This application has its own JavaScript DSP, including windowing and frequency blending.

## Inference, typography and example

- [ONNX Runtime Web 1.22.0](https://github.com/microsoft/onnxruntime/tree/v1.22.0) by Microsoft, [MIT license](licenses/ONNX-Runtime.txt), [third-party notices](licenses/ONNX-ThirdPartyNotices.txt). The distribution contains the WASM-only JavaScript entry, the matching ES module and WebAssembly binary.
- [Manrope](https://github.com/google/fonts/tree/main/ofl/manrope) by the Manrope Project Authors, [SIL Open Font License 1.1](licenses/Manrope.txt).
- Keith Ito and Linda Johnson, [The LJ Speech Dataset](https://keithito.com/LJ-Speech-Dataset/), 2017. Clips [LJ001-0001](https://huggingface.co/datasets/flexthink/ljspeech/resolve/main/wavs/LJ001-0001.wav) and [LJ001-0002](https://huggingface.co/datasets/flexthink/ljspeech/resolve/main/wavs/LJ001-0002.wav) are public domain per the dataset authors. The app's demo includes simulated room noise, filtering and reverberation, alongside the corresponding cleaned version.

The roundtable demo uses original English test dialogue rendered through [Flite](https://github.com/festvox/flite) via the [FFmpeg flite filter](https://ffmpeg.org/ffmpeg-filters.html#flite). The synthetic voices are rms, slt and awb. Simulated room reflections, hum, broadband noise and different microphone levels were added before enhancement. The demo has no recordings of users.
