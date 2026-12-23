# HushTake 0.3 verification

The offline build was tested in headless Chromium 143.0.7499.0 on Linux with GPU acceleration disabled. The fixtures use public-domain speech, simulated noise and synthetic voices. The tests used no personal recordings. These tests cannot establish how a particular voice will sound.

## Listening guide

The [32-second video](https://unik333.github.io/HushTake/) (press Watch the comparison) uses the app’s own playback buffers at 0% and 100% with no additional volume normalization. It shows excerpts of the solo demo and the separate microphone mix, then a 30-minute recording imported and played in the app. Audio is AAC in the video. The WAV below uses a shared mix for its three-voice comparison. The two group examples are different experiments.

The [listening test](tests/listen.py) checks timed switching, manual interruption and small-screen layout. The [standalone test](tests/standalone.py) checks both comparisons and a WAV export without a network connection.

The [audio preview](docs/HushTake-Preview.wav) contains two pairs at 48 kHz. Each pair plays the input followed by the export at 100% strength. The playback levels include automatic leveling.

| Start | Audio |
| --- | --- |
| 0:00 | LJ Speech with simulated road noise |
| 0:13 | Same speech after cleanup |
| 0:27 | Three synthetic voices on one shared recording |
| 0:39 | Same conversation after cleanup |

Listen for background rumble during words and for the last, quieter speaker. Compare the built-in examples with the Original and Enhanced buttons for instant switching.

## Five-minute exports

[The recording test](tests/conversations.py) repeats a 12-second fixture 25 times. Each mix produced 14,400,000 mono samples at 48 kHz, or 300 seconds. The test checks sound in the first two seconds, from 44 to 46 seconds and in the last two seconds. It also checks individual microphone downloads in both multi-input cases.

| Input | Mix length | Elapsed time in one run |
| --- | ---: | ---: |
| One shared WAV with three voices | 5:00 | 19.5 s |
| Two synchronized WAVs | 5:00 | 44.2 s |
| One stereo WAV split into two microphones | 5:00 | 40.0 s |

The times include input, processing, test actions and downloads. Some other tests ran concurrently. A separate five-minute MP3 played at 4:59 and exported all 14,400,000 samples. A five-minute stereo 96 kHz float WAV of about 220 MiB opened successfully. That check stopped after import. Four short microphone files also mixed and exported successfully.

In the shared recording, the three speech windows at 0.50 to 3.14, 3.75 to 6.52 and 7.15 to 9.41 seconds measured −19.1, −25.1 and −30.2 dBFS RMS. After cleanup the levels were −17.5, −18.6 and −20.1 dBFS. Using the underlying samples before rounding gives gaps of 11.04 dB and 2.62 dB respectively. The individually rounded values above can shift the subtraction by 0.1 dB. Overlapping voices remained on the same track.

## Processing speed from the earlier 0.3 comparison

Each version opened the same 12-second three-voice recording, processed it and saved a WAV. Version 0.2 used Conversation with Deep clean. Version 0.3 ran automatically at 100%. Each version used a fresh offline page, one initial run and three consecutive additional runs. These figures cover the full file-to-download workflow, including browser automation.

| Version | First run | Next three runs | Median of those three |
| --- | ---: | --- | ---: |
| 0.2 | 4.257 s | 2.712, 2.700, 3.232 s | 2.712 s |
| 0.3 | 1.420 s | 0.858, 0.851, 0.848 s | 0.851 s |

The median speed ratio was 2.712 ÷ 0.851 ≈ 3.19 for this fixture. This is a comparison with the previous multi-speaker workflow. Speed depends on hardware and audio bandwidth. Recordings with missing treble can take longer because they use an extra model.

## Noise and speech fidelity

[The noise test](tests/noise.py) adds each background to the same reference with a fixed random seed. The reference RMS is 0.075 and noise RMS is 0.03. The pause columns measure RMS in dBFS between samples 1,200 and 18,399, about 0.36 seconds. A more negative level means less sound during this pause.

The last two columns measure the whole signal against the aligned clean reference. SI-SDR is the ratio in decibels of the scaled reference power to the residual error power. Higher results indicate a closer waveform match after adjusting for constant gain. They cannot establish intelligibility, speaker identity or listening preference.

| Simulated sound | Pause before | Pause after | SI-SDR before | SI-SDR after |
| --- | ---: | ---: | ---: | ---: |
| Hiss | −30.4 | −97.4 | 8.0 | 13.3 |
| Fan | −30.8 | −79.7 | 8.0 | 11.8 |
| Hum | −30.5 | −95.6 | 8.0 | 15.3 |
| Road | −30.4 | −66.5 | 8.0 | 11.5 |
| Taps | −30.3 | −80.9 | 8.0 | 12.3 |

The clean control measured 16.0 dB SI-SDR after processing. Even clean speech changes during enhancement. Output samples in all six cases stayed below 30,000 in absolute value on the 16-bit scale. Sample peaks alone cannot rule out audible distortion.

## Interaction and privacy

[The smoke test](tests/smoke.py) passed playback, comparison, seeking, exports at 0%, 50% and 100%, invalid files, silence, model inference, cancellation, retry and simulated microphone capture. It checked widths of 390, 768, 1024 and 1366 pixels. It saw no HTTP or HTTPS requests or unhandled page errors. A physical microphone and the user's Windows setup were not tested.

See [the README](README.md) to repeat the checks and [credits](THIRD_PARTY.md) for the speech sources.
