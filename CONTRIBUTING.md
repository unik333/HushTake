# Contributing to HushTake

Start with the [build instructions](README.md#build-from-source). Python downloads the pinned models once. Test the extracted app offline before submitting a change.

## Report a problem

Search existing issues first. Include the HushTake version, operating system, browser version and steps to reproduce. For audio problems, add the file type, duration, number of microphones, strength and timestamp. Describe what changed when switching between Original and Enhanced.

Please keep personal recordings, customer audio and private links out of issues. A short synthetic example or a recipe that uses the included demos is ideal. Use the [private reporting guidance](SECURITY.md) for security concerns.

## Propose a change

1. Create a branch for one change and explain the problem it addresses.
2. Keep processing local and the default flow usable with a single cleanup control. Avoid new network requests at runtime.
3. Add a regression test. For audio changes, compare the same passage before and after. Measure both speech and pauses, and check for clipped samples or lost words.
4. Run the [test suite](README.md#run-the-tests). Include the browser, results, any skipped checks and known limitations in the pull request.
5. Keep generated files, model caches and personal recordings out of commits. If a dependency changes, update the hashes and [redistribution notes](THIRD_PARTY.md).

Contribute only material you have permission to share. Application code is distributed under the [MIT license](LICENSE).
