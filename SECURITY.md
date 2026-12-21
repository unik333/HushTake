# Security and privacy

HushTake runs as a local browser app. It needs microphone permission only when recording. Audio stays in browser memory during processing. Downloaded recordings remain on the user's device.

## Report a concern

If the repository's Security tab offers **Report a vulnerability**, use that private channel. Otherwise open a minimal issue asking for a private reporting channel. Leave sensitive details out of public issues.

In the private report, share the affected version, browser, operating system, impact and the smallest safe reproduction. Use a synthetic recording. Leave out credentials and personal audio.

## Verify a local build

The [packer](tools/pack.py) checks downloaded dependencies against pinned SHA-256 hashes. If validation fails, stop and check the source and cache before retrying. Run the [smoke test](tests/smoke.py) to check for unexpected HTTP or HTTPS requests in the tested flows.
