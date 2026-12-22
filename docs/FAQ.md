# Frequently asked questions

[Overview](../README.md) · [User guide](GUIDE.md) · [Directory](INDEX.md)

## Why do examples work but my files fail?

The examples contain audio that was processed in advance. Your files need local model files. Extract the whole offline ZIP and check for `runtime/manifest.js` alongside the numbered scripts in the same runtime folder. If you have the source, [build the runtime](../README.md#build-from-source) and refresh the page.

## What if the build stops?

1. Check that your terminal is in the folder containing `index.html` and `tools`.
2. Check that Python is version 3.10 or newer. On Windows try `py --version`. On macOS or Linux try `python3 --version`.
3. The first build needs internet access to GitHub Releases and the npm registry. Retry after restoring connectivity. The packer reuses verified files in `.cache`.
4. If a hash check fails, remove only the cached file named by the error and retry. If the same check fails again, stop and report the filename and error. Keep hash verification enabled.
5. Wait for the packer to finish before opening the app again. An incomplete runtime directory can cause missing file errors.

## Can I use HushTake without Python?

Yes. The complete offline ZIP includes the runtime. Extract it and open `index.html`. The standalone demo also opens without Python and only uses included examples. Python is needed to build from source or run the automated tests.

## Which file should I use first?

Try a short PCM WAV with audible speech. Compressed formats such as MP3 and M4A depend on the browser decoder. HushTake exports audio only. For a first test keep the input short. Each file can be up to 30 minutes and one import can hold up to 30 minutes of audio in total, so split longer recordings beforehand.

## Can I isolate two guests on one microphone?

A mixed recording stays mixed. For separate controls, select synchronized microphone files together or split a stereo recording with one microphone on each side. [See the mixer walkthrough](GUIDE.md#mix-an-interview).

## Why does the download differ from what I heard?

Original and Enhanced select a preview. The export follows Strength. For the combined mix, gain, delay and mute apply as well. Track WAV excludes those mixer settings. To check the mix, select Enhanced and listen before saving. A 0% export still converts to mono PCM WAV.

## Where is my recording saved?

Use **Download WAV** and check your browser's download location. For a microphone take, use **Save mic original** as well. Save your work before loading another take or closing the tab. The app processes audio locally. Sharing an exported file is a separate action.

## What should I include in a bug report?

Use a built-in sample if possible. Include your operating system, browser version, input format, track count, Strength setting and the exact moment something went wrong. Keep private audio and personal links out of public reports. [Reporting guide](../CONTRIBUTING.md#report-a-problem).
