# Using HushTake

[Home](../README.md) · [Directory](INDEX.md) · [FAQ](FAQ.md) · [Watch a comparison](https://unik333.github.io/HushTake/) · [Listen to the examples](HushTake-Preview.wav)

## First listen

Open the extracted app in desktop Chrome or Edge. Select **Room noise** for a short solo comparison or **Quiet guest** to hear a conversation. The player repeats the same words with cleanup on. Both examples use precomputed audio. Select the active example again to stop. Choose **Play** for the full recording.

Press **A** while a word is playing to switch versions without losing your place. Leave the player volume alone and listen for a change in consonants, breaths and the background between phrases. If a voice sounds thin, lower **Strength** until the words sound right.

## Bring your own recording

Use the full offline app with the runtime folder. The standalone listening demo only plays the samples.

- **Record** asks for browser permission. Choose **Stop & enhance** to process the take or **Discard** to abandon it. Recording stops automatically just before 30 minutes. Choose **Save mic original** to keep the browser's original recording before opening another file.
- **Open files** accepts recordings from your device. You can also drop files onto the page. Start with PCM WAV if you have a choice. MP3, M4A and other compressed formats depend on browser decoding. A video container may supply a readable audio track. Output is audio only.
- **Mixed audio or separate files** is the default. One multichannel file becomes a mono mix. Select up to four synchronized files together for independent controls. The app treats each file as one microphone.
- **Split left and right microphones** expects exactly one stereo file. Use it when different microphones were recorded on the two sides. For ordinary stereo audio, leave the default selected.

Keep the tab open. If cleanup is still running, you can listen to the original. **Cancel** stops processing. **Retry cleanup** appears when a usable original is loaded and no finished result is available.

## Mix an interview

![Three separate microphones and the controls for each track](Mixer.png)

Choose **Try 3 voices** before loading your own work. It loads the synthetic example in place of the current audio. Save your work first.

| Control | What changes |
| --- | --- |
| Gain | Adjust one track from −24 to +12 dB. Start with small changes and listen to the full conversation. |
| Delay | Move an early track later by 0 to 60,000 milliseconds. All files start together by default. |
| Mute | Exclude one track from the mix. Leave at least one microphone active. |
| Reset tracks | Restore the default gains, delays and mute settings. |
| Track WAV | Export one track at the chosen strength, without mixer gain, mute or delay. |
| Download WAV | Save the combined mix with gain, mute and delay applied. |

A single microphone cannot provide independent volume controls for each person. If the timing gradually drifts, align the sources in an editor before importing. The app does not trim, transcribe, translate or identify speakers.

## Preview and export

Strength blends the original with the processed sound. At 100% you get the full cleanup. At 50% each signal contributes equally by sample value. At 0% you get the unenhanced mono mix in the output format. This is not a byte-for-byte copy of the source.

The **Original / Enhanced** buttons, volume slider and speaker mute change what you hear during playback. **Download WAV** always uses Strength. All WAV exports are 48 kHz, 16-bit, mono PCM. Keep the input if you need stereo, metadata or its original encoding.

| Shortcut | Action |
| --- | --- |
| Space | Play or pause |
| A | Switch between Original and Enhanced |
| Left or right arrow | Jump five seconds back or forward |
| Click or drag on the waveform | Seek to a particular word |

Click outside a slider or menu before using shortcuts. Native form controls keep their keyboard behavior.

## Troubleshooting

| Symptom | Try this |
| --- | --- |
| The demo works but my file fails | Confirm that the entire package is extracted and contains `runtime/manifest.js`. For a source checkout, [build the runtime](../README.md#build-from-source). |
| File is unreadable or silent | Listen to the source and try PCM WAV. If stereo channels cancel, split them first. Use clips at least 0.35 seconds long with audible speech. |
| A quiet word disappears | Reduce Strength. If you have separate microphones, raise that channel slightly. |
| Microphone unavailable | Check browser and system microphone permission or import a recording made in another app. |
| Browser runs out of memory | Close other tabs and try shorter PCM WAV inputs or fewer tracks. Split recordings longer than 30 minutes, or imports that add up to more than 30 minutes of audio. |
| The output sounds different from the preview | Compare with Enhanced selected. Check Strength, track gain, delay and mute before exporting. |

Processing stays in the browser. Downloads remain on your device. Closing the tab or opening another take can discard unsaved work. For help, [report an issue](https://github.com/unik333/HushTake/issues/new/choose) using a synthetic example. Leave private audio out of the report.
