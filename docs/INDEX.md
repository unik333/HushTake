# HushTake directory

[Back to the overview](../README.md) · [Start with the examples](../README.md#get-started)

## Use the app

- [First session](START.html) · Open the local copy in your browser to watch, listen and launch the app.
- [Quick start](../START-HERE.txt) · Plain text instructions for an extracted folder.
- [User guide](GUIDE.md) · Recording, import, microphone controls, playback and shortcuts.
- [Common questions](FAQ.md) · Missing runtime files, exports and privacy.
- [Troubleshooting](GUIDE.md#troubleshooting) · Find a fix by symptom.

## Hear and inspect the examples

- [Video](https://unik333.github.io/HushTake/) · Solo cleanup and a three-microphone mix, played in the page.
- [Audio comparison](HushTake-Preview.wav) · A solo voice and three voices sharing one track.
- [Player](HushTake.png) and [mixer](Mixer.png) · Full-size interface screenshots.
- [Test report](../TESTS.md) · Listening timestamps, measured level differences and limitations.
- [Attribution](../THIRD_PARTY.md) · Audio sources, models, runtime and font.

## Read the implementation

- [Developer guide](DEVELOPMENT.md) · Follow a recording through the JavaScript files.
- [Interface](../index.html) and [styles](../src/style.css) · Page structure and layout.
- [Session controls](../src/app.js) and [import](../src/import.js) · Capture, file input and browser decoding.
- [Runtime](../src/runtime.js) and [engine](../src/engine.js) · Worker lifecycle and model processing.
- [Mixer](../src/mixer.js) and [audio](../src/audio.js) · Track controls, comparison and export.

## Build and verify

- [Runtime packer](../tools/pack.py) · Fetch and verify the dependencies once.
- [Demo builder](../tools/demo.py) · Produce a self-contained listening page.
- [Documentation check](../tools/check.py) · Check local references, media and audio format.
- [Listening](../tests/listen.py) and [standalone](../tests/standalone.py) · Check example playback, layout and download.
- [Smoke test](../tests/smoke.py) · Exercise offline import, cleanup, export and recovery.
- [Noise](../tests/noise.py) and [conversations](../tests/conversations.py) · Measure synthetic fixtures.
- [Workflow](../.github/workflows/checks.yml) · See the automated test sequence.
- [Release checklist](RELEASE.md) and [packager](../tools/release.py) · Prepare the offline ZIP.

## Help maintain the project

[Contributing](../CONTRIBUTING.md) · [Conduct](../CODE_OF_CONDUCT.md) · [Security](../SECURITY.md) · [Changes](../CHANGELOG.md) · [License](../LICENSE)
