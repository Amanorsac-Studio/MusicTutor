# MusicTutor 0.1.0

> **DRAFT, for the studio to read.** The installers are built and fetched. Still open: one Security fail (Windows
> signing), two open questions, and the recording and brag video. Nothing has been uploaded anywhere.

## Release

- app: musictutor
- version: 0.1.0
- date: 2026-12-16
- platforms: windows, mac-arm64
- licensed: no
- free: yes
- price: ask

## What's new

- First release under the MusicTutor name, as a free beta.
- Record and stream piano and bass lessons with a live keyboard or bass neck, chord names and notation on screen, in landscape, portrait and square.
- Learn a song: open a song or video to see its chords and notes, loop it, slow it down, change its key.
- Separate a song into bass, keys, guitar, vocals, drums and the rest, and play along with the part you are learning muted.
- Five built-in sounds (Concert Grand, Imperial Grand, Electric Piano, Velvet Pad, Strings); any two can be layered.
- Bass mode: play a bass and see the note, where it sits on the neck, and what it is in the key. The neck can also be played with the mouse.
- Share a lesson as one file holding the recording and the notes played in it.
- Watch YouTube inside the app with the chord named as it plays.
- Optional low-latency audio on Windows.

## Email owners

no

## Installers

| platform | file | bytes | sha256 |
|---|---|---|---|
| windows | MusicTutor-0.1.0-Windows.exe | 197795148 | 50d21415120adf043142d72b45f9864b8b2ce792e83893092d69c6ca75a0bc94 |
| mac-arm64 | MusicTutor-0.1.0-macOS.dmg | 195721252 | ed3c0abcd7f4a4375008b1ed04eae8cb6dccbb93a85d664d04289c417f4060f2 |

From GitHub build 49714592461 of commit 66806d6 (master, started by hand; the v0.1.0 tag still points at an older commit and has to be moved to 66806d6). The Mac image was signed, notarised, stapled and validated by that build. Neither installer has been installed and run on a machine that has never seen the app (Installer Standard P33).

## Screenshots

| file | shows |
|---|---|
| 01-tutorial.png | Tutorial: a chord held on the PIANO scene, keys lit and the chord named |
| 02-learn.png | Learn: a song open with its chords and its notes on the piano roll |
| 03-devices.png | Devices: inputs, MIDI and the latency reading |
| 04-mixer.png | Mixer |
| 05-stream.png | Stream: services and stream shapes |
| 06-library.png | Library: recordings |
| 07-settings.png | Settings |
| 08-about.png | About: version and the Beta label |
| 09-bass.png | Tutorial: the BASS scene with a note played on the neck |

Taken from a local build of the current code. No camera was connected, so the camera frames are hidden in 01 and 09. The app code in that build is the same as in the GitHub build; only the workflow and these notes changed after.

## Website

- Say "Beta" wherever the name appears.
- Do not say "guitar lessons" or "guitar mode". Learn shows guitar chord shapes only.
- Do not say "ASIO". The app does not use ASIO drivers.
- Do not name the instruments the built-in sounds were sampled from. Use the MusicTutor names.
- The Mac build is for Apple silicon only.
- No price and no release date are to be promised.

## Known issues

- Windows shows a warning when the installer is run, because the Windows installer is not code-signed.
- Electron is held at version 44, the one the app was tested on.
- Low-latency audio on Windows has not been confirmed by ear on real hardware. With it on, other apps cannot play through the same device, and recording computer audio in Learn may not work.
- Chord naming is weaker on dense mixes and on audio recorded from YouTube.
- Separating a song needs a one-time model download of a few hundred megabytes and takes several minutes per song.
- Bass note detection has been checked on screen but not yet with a real bass plugged in.

## Still missing from the package

- recording.mp4, 30 to 90 seconds of the app in use (step 3)
- brag/brag.mp4, brag/brag.jpg, brag/share-copy.txt (step 4; the /brag tool is not installed here)

## Security

Checked on a local build on 2026-12-14 and 2026-12-15. To be repeated on the GitHub build on the day of release.

**Input and output**
- Every field has a shape and a length cap, enforced on the server; uploads capped: **not applicable**. The app has no server and no uploads. Saved settings are normalised when read.
- Files the app opens are size- and bounds-checked; a damaged file is refused: **pass**. Lesson files are bounds-checked and a damaged one is refused (tested); sound files fail their integrity check if altered (tested).
- No query built from strings holding input: **not applicable**. No database.
- No banned pattern from §4; `<script>alert(1)</script>` typed into text boxes shows as text: **pass**. No banned pattern in `src/` or `electron/`. The script was typed into the three text boxes reachable on a clean profile: nothing ran and no element was injected. Boxes that only appear with a song or a recording loaded were not reached.
- The Content Security Policy is sent and the page still works with it: **pass**. Added in this release. Inline script and eval are refused; all tabs, a sampled sound, song analysis and the YouTube browser work under it; nothing the app needs was blocked. Not exercised under it: camera, recording to file, going live, separating a song.

**Database and accounts**
- RLS on every table and bucket: **not applicable**. No database, no accounts.
- Admin actions refused for a non-admin: **not applicable**.
- Backups on: **not applicable**. Everything is on the person's own computer.

**Secrets**
- A secret scan of the repo and the built files finds nothing: **open question**. No server key, payment key or private key is in the repo or the build. The build does carry `electron/soundKey.json`, the key that unseals the built-in sounds. It must be in the build for the sounds to play, so it deters copying and no more. It is not in the repo. The studio needs to accept this as a written exception in Security Standard §6, or the sounds ship unsealed.
- Every new secret is in the server environment and named in the setup notes: **pass**. `SOUND_KEY` is set as a repository secret on Amanorsac-Studio/MusicTutor (2026-12-16); the workflow stops with an error without it.

**Payments**
- Price from the catalog on the server; success only from a signed webhook: **not applicable**. Free, no payment in the app.
- A refused or abandoned payment records nothing: **not applicable**.

**Privacy**
- Nothing tracks before consent; no session replay; new third-party script in the privacy policy: **pass**. No analytics or telemetry. The app fetched its font from Google at start; that is removed and the font ships inside the app, so the interface makes no outside request. Outside calls happen only when the person starts them: YouTube in Learn, YouTube live chat with their own key, the streaming services they go live to, and the one-time model download.
- Terms, privacy policy and cookie notice linked; account deletion reachable: **pass**. Website, licence terms and privacy are linked from Settings, About. No accounts.

**AI services**
- The assistant says it is an AI and that the call is recorded: **not applicable**. No AI service.
- Refuses another customer's data: **not applicable**.

**Builds**
- Installers signed (and notarized on Mac); updates and downloads over HTTPS from the studio's addresses: **FAIL for Windows**. The Mac build is signed, notarized and stapled by the workflow. The Windows installer is not code-signed; there is no certificate. The app has no updater. Under the standard a fail stops the release: the studio either gets a Windows signing certificate or writes the exception.
- Dependency audit shows no high or critical issue: **pass for what ships**. `npm audit --omit=dev` finds 0 issues after moving adm-zip to 0.6.1. The full audit still lists 2 high and 11 moderate in build and test tools only (brace-expansion, vitest), none of which is in the installer.

## For the studio to decide before release

1. **Who owns the recordings behind the five sounds.** The MIREKU libraries' own notes say the audio was imported unchanged from third-party Yamaha-format libraries ("Viena Grand 88v2", "NRD White Grand", "JM Symphoniq", "Montage Triton Library", "Pack EpFM2"). If the studio does not hold the right to redistribute those recordings, the sounds must come out before anything ships.
2. Windows code signing: buy a certificate, or accept the warning for the beta in writing.
3. The sound key in the build: accept as an exception, or ship the sounds unsealed.
