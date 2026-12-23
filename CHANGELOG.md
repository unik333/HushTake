# Changelog

## 0.3

- Added a linked project directory, an offline walkthrough, FAQs and release checks.
- Made the standalone player test use Playwright’s default Chromium when CHROMIUM_PATH is unset.

- Added Room noise and Quiet guest shortcuts that replay a selected passage before and after cleanup.
- Added a standalone listening demo, a comparison video, mixer screenshots and a detailed recording guide.
- Rebuilt the comparison video to end on a 30-minute recording loaded and played in the app.
- Added offline player checks, documentation checks and a GitHub Actions workflow.

- Replaced Conversation, Studio and Natural with automatic speech cleanup and one live Strength slider.
- Removed full-voice regeneration and the separate tone and deep-clean controls. Missing treble can still be restored automatically.
- Added adaptive leveling for uneven conversations and protection for quieter words.
- Added retry after cancellation. WAV export writes the chosen blend directly.
- Verified five-minute exports with a shared mic, separate files and split stereo. See [measurements and limits](TESTS.md).

## 0.2

- Added multi-microphone mixing, stereo splitting and the three-voice demo.
- Added chunked PCM input for longer recordings and an optional second noise-reduction pass.
