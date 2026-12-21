# Developer guide

[Overview](../README.md) · [Verification](../TESTS.md) · [Credits](../THIRD_PARTY.md)

## Follow a recording through the code

| Stage | Implementation |
| --- | --- |
| Capture and session | [app.js](../src/app.js) handles microphone permissions, demos, playback, file selection, cancellation, retry and progress. |
| Decode | [import.js](../src/import.js) reads PCM in sections or uses the browser decoder. It converts audio to 48 kHz and prepares mono buffers for each input. |
| Process | [runtime.js](../src/runtime.js) reads local model scripts, starts the worker and stitches together twelve-second blocks with 80 ms crossfades. |
| Denoise | [engine.js](../src/engine.js) runs UL-UNAS, estimates background energy and levels speech. For limited-bandwidth inputs, LavaSR can reconstruct upper frequencies. Reconstructed detail is an estimate. |
| Mix | [mixer.js](../src/mixer.js) combines synchronized channels. It handles gain, mute and delay separately from the source buffers. |
| Monitor and export | [audio.js](../src/audio.js) plays both buffers on one audio clock. Strength controls the sample blend. WAV encoding writes 16-bit PCM directly into the output buffer. |

The app uses ordinary scripts so a complete build opens from a local file. The example player reads precomputed samples from [demo.js](../assets/demo.js). Its speed does not measure inference speed.

## Packaging

[Release checklist](RELEASE.md) · [Project directory](INDEX.md)

1. Follow the [source build](../README.md#build-from-source). The packer needs internet access on a cold build. It verifies model and ONNX Runtime downloads before writing the scripts. The optional `--cache` argument selects an existing download directory.
2. Run `python tools/check.py` and the [browser tests](../README.md#run-the-tests). Test the standalone demo with `python tests/standalone.py` after running `python tools/demo.py`.
3. Run `python tools/release.py`. It uses an explicit list of distributable files, tests the archive and writes a SHA-256 checksum. Keep generated runtime scripts, local recordings and caches out of Git.
4. Extract the ZIP in a fresh folder. Disconnect the network. Open `index.html`, play both examples, try a new speech file and verify that the WAV opens outside the app.
5. For a public release, attach the offline ZIP, checksum and optional standalone player to the matching source revision. Confirm the download in a clean session before adding a direct download link. GitHub’s automatic source ZIP omits the runtime.

## Test scope

The [workflow](../.github/workflows/checks.yml) runs a short regression suite on pushes to main and pull requests. Use the full five-minute conversation check locally before publishing changes to audio processing. Skipped checks belong in the pull request. No GitHub Actions run is implied by the local results.

The synthetic voices in the mixer are separate microphone tracks. The [longer WAV comparison](HushTake-Preview.wav) demonstrates a different case in which those voices were combined before cleanup. Keep those two experiments separate when reporting results.
