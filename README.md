<p align="center"><img src="assets/icon.svg" alt="" width="64"></p>
<h1 align="center">HushTake</h1>
<p align="center"><strong>Reduce room noise and bring quiet guests into the conversation.</strong><br>
Clean up a voice note or mix up to four microphones in your browser. Your recordings stay on your device.</p>

<p align="center">
  <a href="docs/HushTake.mp4"><strong>Watch the 25-second demo</strong></a> ·
  <a href="docs/HushTake-Preview.wav">Hear the WAV</a> ·
  <a href="#get-started">Get started</a> ·
  <a href="docs/GUIDE.md">User guide</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

[![Watch the comparison. The HushTake player displays a waveform with Original and Enhanced buttons and one Strength slider.](docs/HushTake.png)](docs/HushTake.mp4)

**Listen for the last guest.** In the [video](docs/HushTake.mp4), play the three-microphone mix at **0:09.5** and listen again at **0:16**. Keep your volume fixed. If GitHub offers a download, save the MP4 and open it locally.

## Contents

- [Get started](#get-started) · Choose a package and play the examples.
- [Clean up a recording](#clean-up-a-recording) · Record, import, compare and export.
  - [Mix an interview](#mix-an-interview) · Choose the right input for your microphones.
  - [Fix common problems](docs/GUIDE.md#troubleshooting) · Recover missing audio or a failed import.
- [How it works](#how-it-works) · Follow the audio through the app.
  - [Results and limits](#results-and-limits) · Check the measurements and what they mean.
  - [Frequently asked questions](docs/FAQ.md) · File formats, privacy and common mistakes.
- [Build from source](#build-from-source) · Set up offline processing.
  - [Run the tests](#run-the-tests) · Check sample playback and real processing separately.
  - [Project directory](docs/INDEX.md) · Find the source, scripts, test data and guides.
- [Contribute](#contribute) · Report an issue, submit a change or review licenses.

## Get started

Extract the entire ZIP first. On Windows, right-click it and choose **Extract All**. Open the folder that contains **index.html**.

| What you have | What to open | What you can do |
| --- | --- | --- |
| Offline app with a `runtime` folder | `index.html` in desktop Chrome or Edge | Try examples, record, process files and export WAVs offline. |
| GitHub source ZIP or checkout | `index.html` in desktop Chrome or Edge | Play the examples right away. [Build the runtime](#build-from-source) before opening your own files. |
| Standalone listening demo | `HushTake-Listen.html` | Explore the preprocessed examples and mixer without installing Python. |

1. Choose **Room noise** to hear a solo recording or **Quiet guest** to hear three microphones.
2. Let the same phrase play twice. The second pass uses full cleanup.
3. Press **A** during playback to switch versions yourself. Listen for the end of a quiet word, then lower **Strength** if the ending fades.

Want a guided first session? Open [the illustrated walkthrough](docs/START.html) locally after extraction. It includes the video, audio comparison and a link to the app.

## Clean up a recording

Use the offline app or finish the [source setup](#build-from-source) first.

1. **Load audio.** Select **Open files** or choose **Record**, allow microphone access, speak and select **Stop & enhance**. Use **Save mic original** to keep your recorded take.
2. **Wait for cleanup.** Keep the tab open. If you stop processing with **Cancel**, choose **Retry cleanup** to resume from the original.
3. **Listen to the same words.** Press **Space** to play. Switch between **Original** and **Enhanced** with **A**. Adjust **Strength** until quieter words sound clear.
4. **Save the result.** Select **Download WAV** before closing the tab or loading a new recording. Play the saved file in another player to check it.

The download uses **Strength**, even when you are listening to Original. Speaker volume only affects playback. Every export is **48 kHz, 16-bit mono PCM WAV**. Keep your source for stereo, metadata or its original encoding.

## Mix an interview

| Recording setup | What to do | Result |
| --- | --- | --- |
| Everyone shares a microphone | Open the recording normally. | One cleaned mix. Overlapping speakers remain together. |
| Each microphone has its own file | Select up to four synchronized files together. | A separate gain, mute and delay control for each track. |
| Two microphones use opposite stereo channels | Select **Split left and right microphones** before opening the stereo file. | Left and right become separate tracks. |

<details>
<summary><strong>See the mixer and try a timing correction</strong></summary>

![Three microphones with separate gain, delay, mute and WAV controls](docs/Mixer.png)

Save your current work, then select **Try 3 voices**. Mute one microphone to identify it, unmute it and raise its gain a little. If a microphone starts 120 milliseconds early, set its delay to 120 ms. A fixed delay cannot correct gradual drift.

**Track WAV** saves the individual voice at the selected strength without mixer gain, delay or mute. **Download WAV** saves the combined mix with the mixer settings applied. [See all controls and shortcuts](docs/GUIDE.md#mix-an-interview).

</details>

## How it works

1. The browser decodes each input and prepares 48 kHz mono audio for each track.
2. A local worker processes overlapping blocks. UL-UNAS reduces noise and the app adjusts speech levels. For limited-bandwidth speech, LavaSR can estimate missing high frequencies.
3. The mixer applies track settings. Strength blends the original and processed signals before WAV export.

The examples use precomputed audio. Actual processing time depends on your device and recording. [Follow the implementation](docs/DEVELOPMENT.md#follow-a-recording-through-the-code) or [review the models and credits](THIRD_PARTY.md).

## Results and limits

In one test with **three synthetic voices on a shared recording**, the gap between the loudest and quietest measured speech passages fell from **11.04 dB to 2.62 dB**. This measures level balance. It cannot tell you whether the voices sound natural.

[Listen to the WAV](docs/HushTake-Preview.wav) at **0:27** and **0:39** to compare that recording. The video uses separate microphones. [See test conditions, noise results and five-minute exports](TESTS.md).

- **Length.** Each input can be up to ten minutes. The documented longer export tests cover five minutes. More tracks use more memory.
- **Sound.** Music, clipping, strong echo and overlapping speech can leave artifacts. Lower Strength if you hear speech damage.
- **Privacy.** The offline smoke test detected no HTTP or HTTPS requests. Building from source downloads model files once. Never post private audio in a public issue.

## Build from source

Use Python 3.10 or newer. On Windows open the extracted folder in File Explorer, type `powershell` into the address bar and press Enter. On macOS or Linux open a terminal in the folder containing `index.html`. Use `py` on Windows or `python3` on macOS and Linux if your system uses those names instead of `python`.

1. Run `python --version` and check the version.
2. Run `python tools/pack.py` with internet access. It downloads the pinned dependencies and checks their hashes.
3. Confirm that `runtime/manifest.js` exists. Reopen `index.html` and try a short WAV offline.
4. Optionally run `python tools/demo.py` to create the listening demo and `python tools/release.py` to package the complete offline app. Both write to `dist/`.

[Build troubleshooting](docs/FAQ.md#what-if-the-build-stops) · [Release checklist](docs/RELEASE.md)

## Run the tests

From the same folder, install the test dependencies and check the examples. These checks work without the full model files.

```sh
python -m pip install -r requirements-dev.txt
python -m playwright install chromium
python tools/check.py
python tools/demo.py
python tests/listen.py
python tests/standalone.py
```

After building the runtime, check processing, noise reduction and conversation exports.

```sh
python tests/smoke.py
python tests/noise.py
python tests/conversations.py --minutes 5
```

Set `CHROMIUM_PATH` to use an existing Chromium executable. Omit `--minutes 5` for the shorter conversation check. [Compare with the recorded results](TESTS.md).

## Contribute

- [Report a bug](https://github.com/unik333/HushTake/issues/new/choose) · Include your browser, file type and a timestamp from a built-in example.
- [Suggest a feature](.github/ISSUE_TEMPLATE/feature.md) · Explain the recording setup and the result you need.
- [Submit a change](CONTRIBUTING.md) · Follow the [community guidelines](CODE_OF_CONDUCT.md) and [pull request checklist](.github/PULL_REQUEST_TEMPLATE.md).
- [Report a security concern](SECURITY.md) · Use the private reporting instructions.
- [Review changes](CHANGELOG.md) · See what changed between versions.

Application code is [MIT licensed](LICENSE). The models, runtime, font and examples have [separate credits and terms](THIRD_PARTY.md).

[Back to contents](#contents)
