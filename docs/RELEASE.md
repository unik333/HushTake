# Release checklist

[Directory](INDEX.md) · [Build instructions](../README.md#build-from-source) · [Test evidence](../TESTS.md)

Use this checklist when preparing a downloadable build. The source ZIP and the offline app serve different purposes.

## 1. Check the source

- [ ] Confirm that the version in the app, changelog and archive name agrees.
- [ ] Review the source and [third-party notices](../THIRD_PARTY.md). Keep private audio, local caches, generated runtime files and credentials out of Git.
- [ ] Check that the README points to the demo video, WAV, screenshots and guides in the same revision.
- [ ] Run the [test commands](../README.md#run-the-tests). Record the browser, operating system, results and any skipped checks. Listen to the final guest at a fixed volume.

## 2. Build the downloads

On GitHub, open [Build release files](https://github.com/unik333/HushTake/actions/workflows/release.yml), select **Run workflow** and choose the revision to package. When the job finishes, download and extract the **hushtake-downloads** artifact within seven days. This manual build prepares files for review. Publishing is a separate step.

To build locally, use Python 3.10 or newer in the project root.

```sh
python tools/pack.py
python tools/demo.py
python tools/release.py
```

| Output in the dist folder | What it contains |
| --- | --- |
| HushTake-0.3.zip | Offline app, model files, examples, guides and notices |
| HushTake-Listen.html | Standalone player for the precomputed samples |
| SHA256SUMS.txt | Offline ZIP checksum, plus the demo checksum for the GitHub build |

Check that the ZIP hash matches the first field of the checksum file. From the project root, run the matching command.

- Windows PowerShell · `Get-FileHash .\\dist\\HushTake-0.3.zip -Algorithm SHA256`
- macOS · `shasum -a 256 dist/HushTake-0.3.zip`
- Linux · `cd dist && sha256sum -c SHA256SUMS.txt`

## 3. Rehearse the first session

1. Extract the ZIP into an empty directory and disconnect from the network.
2. Open `docs/START.html`. Check the video, WAV clips and link to the app.
3. Open the app, compare both examples and process a short new speech file you have permission to use.
4. Save a WAV. Play it in a separate player. Confirm that the last word is present.
5. Open the standalone player outside the extracted directory. Check both samples and the mixer.

## 4. Verify the public release

- [ ] Check that the public source contains the project folders at the repository root. Confirm that the README images and navigation render correctly.
- [ ] Check the workflow result for the matching commit. Record failures or skipped checks plainly.
- [ ] Attach the offline ZIP, its checksum and the standalone demo to the matching release. Explain that the automatically generated source archive requires a runtime build.
- [ ] Test the downloads in a fresh session and verify the checksum. Add a direct download link to the README only after it works.
