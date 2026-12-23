# HushTake

HushTake cleans up the sound of a spoken recording. It takes out room noise and evens out voices that came out too quiet or too loud, and it does it inside your browser without uploading the audio anywhere.

**Try it first.** Open the [demo](https://unik333.github.io/HushTake/) and press Play, then press A to switch between Original and Enhanced while it plays. The demo uses sample recordings, so there is nothing to install.

**See it.** The screenshot below is the player. The 32 second video under it compares the original and the cleaned audio at the same volume, then ends on a 30-minute recording loaded and playing.

![HushTake's player with the waveform, Original and Enhanced buttons and one Strength slider](docs/HushTake.png)

https://github.com/user-attachments/assets/f61961ab-f79a-444c-8d1f-394e801a5735

**Use it on your own recording.** [Download the offline app](https://github.com/unik333/HushTake/releases/download/v0.3.1/HushTake-0.3.zip) (71 MB), unzip the folder and open `index.html` in desktop Chrome or Edge. No account, no install, no internet needed once the download is done.

What it helps with:

- A guest on a laptop speaker or a phone who sounds far away and quiet next to everyone else.
- A room with a fan, a fridge, a keyboard or traffic running under the whole conversation.
- Two to four people recorded on separate microphones, with a separate WAV for each voice.

What it will not do: each file can be up to 30 minutes, and one import can hold up to 30 minutes of audio in total, so split longer recordings first. It runs on desktop Chrome or Edge only. Strong echo, music and people talking over each other will leave artifacts, and the Strength slider is there to back off when they do.

Why offline matters: some recordings are not yours to upload. A client interview, a source call, a conversation with someone who did not agree to be on a server. HushTake runs the speech models on your own machine, so the audio stays there. Its offline test fails if the app makes a network request.

[Test results and limits](TESTS.md) · [User guide](docs/GUIDE.md) · [Changes](CHANGELOG.md)

## Contents

[Quick start](#get-started) · [Recording](#clean-up-a-recording) · [Mixing](#mix-an-interview) · [How it works](#how-it-works) · [Results](#results-and-limits) · [Build](#build-from-source) · [Tests](#run-the-tests) · [Contribute](#contribute)

## Get started

**In a hurry?** [Open the listening demo](https://unik333.github.io/HushTake/) in your browser. It plays the preprocessed examples with nothing to install.

1. **Download [HushTake-0.3.zip](https://github.com/unik333/HushTake/releases/download/v0.3.1/HushTake-0.3.zip)** and extract the entire folder. On Windows, right-click the ZIP and choose **Extract All**.
2. **Open `index.html`** in desktop Chrome or Edge. The app includes the models and runs offline without an account, API key or Python.
3. **Choose Room noise or Quiet guest** to hear the same passage before and after cleanup. Press <kbd>A</kbd> to switch versions at any point.

| What you want to do | What to download |
| --- | --- |
| Clean your own audio | [Offline app](https://github.com/unik333/HushTake/releases/download/v0.3.1/HushTake-0.3.zip) with models, mixer and examples |
| Try the mixer with sample voices | [Standalone demo](https://github.com/unik333/HushTake/releases/download/v0.3.0/HushTake-Listen.html) · Save the HTML file and open it locally |
| Change the code | [Source](https://github.com/unik333/HushTake/archive/refs/heads/main.zip) · [Build the runtime](#build-from-source) to process your recordings |

[User guide](docs/GUIDE.md) · [Troubleshooting](docs/GUIDE.md#troubleshooting) · [FAQ](docs/FAQ.md) · [Release notes and checksums](https://github.com/unik333/HushTake/releases/tag/v0.3.1)

## Clean up a recording

Use the offline app or finish the [source setup](#build-from-source) first. For a guided tour, open `docs/START.html` inside the extracted folder.

1. **Load audio.** Select **Open files** or choose **Record**, allow microphone access, speak and select **Stop & enhance**. Use **Save mic original** to keep your recorded take.
2. **Wait for cleanup.** Keep the tab open. If you stop processing with **Cancel**, choose **Retry cleanup** to resume from the original.
3. **Listen to the same words.** Press <kbd>Space</kbd> to play. Switch between **Original** and **Enhanced** with <kbd>A</kbd>. Adjust **Strength** until quieter words sound clear.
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

[See test conditions, noise results and five-minute exports](TESTS.md).

- **Length.** Each file can be up to 30 minutes, and one import can hold up to 30 minutes of audio in total. The documented longer export tests cover five minutes. More tracks use more memory.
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
