# MusicTutor 1.0.1

> **DRAFT, for the studio to read.** Still open: the installers, the licence checks that need a real key, one Security fail (Windows signing), two open questions,
> and the recording and brag video. Nothing has been uploaded anywhere.

## Release

- app: musictutor
- version: 1.0.1
- date: 2026-12-17
- platforms: windows, mac-arm64
- licensed: yes
- free: free to download and use with limits; the full version is sold (the catalogue has no setting for this yet, see For the studio to decide)
- price: full version 49 USD in the Christmas sale, 98 USD after, as already set on the store

## What's new

- Free to use, with limits: one-minute recordings and test streams carrying a "Made with MusicTutor" mark, three songs separated, one sound at a time. A licence key from My Apps removes them all at once.
- First release under the MusicTutor name.
- Record and stream piano and bass lessons with a live keyboard or bass neck, chord names and notation on screen, in landscape, portrait and square.
- Learn a song: open a song or video to see its chords and notes, loop it, slow it down, change its key.
- Separate a song into bass, keys, guitar, vocals, drums and the rest, and play along with the part you are learning muted.
- Five built-in sounds (Concert Grand, Imperial Grand, Electric Piano, Velvet Pad, Strings) that follow your touch; any two can be layered in the full version.
- Bass mode: play a bass and see the note, where it sits on the neck, and what it is in the key. The neck can also be played with the mouse.
- Share a lesson as one file holding the recording and the notes played in it.
- Watch YouTube inside the app with the chord named as it plays.
- Optional low-latency audio on Windows.

## Email owners

no

## Installers

| platform | file | bytes | sha256 |
|---|---|---|---|
| windows | MusicTutor-1.0.1-Windows.exe | PENDING | PENDING |
| mac-arm64 | MusicTutor-1.0.1-macOS.dmg | PENDING | PENDING |

Pending the GitHub build of v1.0.1. The 1.0.0 installers have no limits and ask for no key, and must come off the store when these replace them.

## Licence

License Integration Standard §9, checked on 2026-12-17 on a local Windows package of 1.0.1. App id musictutor, key prefix MUSI. "Stand-in" means the app's own code run against a throwaway server and signing key, because no real MusicTutor key was available: those lines are **not passed** until they are repeated with a real key on the GitHub build.

| # | check | result |
|---|---|---|
| A1 | New computer: key screen appears | **changed on purpose**: the app opens as the free version, with Unlock in the header |
| A2 | Wrong key: says not recognised, nothing stored | pass, live server |
| A3 | Real key: limits lift without restarting, proof stored | stand-in only |
| A4 | Computer listed in My Apps | not run, needs a real key |
| A5 | Still the full version with no internet | stand-in only |
| A6 | Fresh "last seen" after a heartbeat | not run, needs a real key |
| A7 | Removed in My Apps, then reopened: takes its seat again | not run, needs a real key |
| A8 | Both seats used: names the two computers | stand-in only |
| A9 | Deactivate: back to the free version, key and proof gone | stand-in only; My Apps not checked |
| A10 | Bundles | not applicable |
| A11 | Studio public key in the build, once, and no other | pass |
| A12 | Server is amanorsac.studio, no localhost in the licence path | pass |

The key and proof are sealed with the system key store (Electron safeStorage: DPAPI on Windows, Keychain on Mac). On Windows that seals under a key DPAPI protects, so the standard's per-product entropy string is not used. A key for another of the studio's apps is refused, because the signed proof does not say which product it is for. Nothing has been checked on a Mac.

**Departure from the standard.** R8 says the app must refuse to run once the 30 offline days are over. MusicTutor goes back to the free version instead, by the studio's decision of 2026-12-17.

**Free version, checked on the packaged Windows app:** a recording stopped by itself at one minute and was saved (59.9 s); a test stream to a receiver on the same computer was cut at one minute; the mark is in the saved video; a fourth song was refused, also after a restart, while an already separated one opened again; a key typed 20 seconds into a recording (stand-in server) let it run on past a minute without the mark. The stream cut-off and the song count are kept in the app's main process; the recording limit, the mark and the one-sound limit are kept in its window. None of them would stop somebody who changes the app's code.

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
| 08-about.png | About: the version |
| 09-bass.png | Tutorial: the BASS scene with a note played on the neck |

Taken on 2026-12-16 from a local build of the 1.0.0 code, before Electron moved from 44.0.0 to 44.13.0; the screens are the same. No camera was connected, so the camera frames are hidden in 01 and 09. The song in 02 is a synthesised rendering of the opening of Bach's Prelude in C major, made for the picture.

## Website

- Do not say "guitar lessons" or "guitar mode". Learn shows guitar chord shapes only.
- Do not say "ASIO". The app does not use ASIO drivers.
- Do not name the instruments the built-in sounds were sampled from. Use the MusicTutor names.
- The Mac build is for Apple silicon only.
- The product page needs a free download beside Buy, the list of free limits, and where to find the key.
- Do not call the Windows download signed or verified.

## Known issues

- Windows shows a warning when the installer is run, because the Windows installer is not code-signed.
- Low-latency audio on Windows has not been confirmed by ear on real hardware. With it on, other apps cannot play through the same device, and recording computer audio in Learn may not work.
- Chord naming is weaker on dense mixes and on audio recorded from YouTube.
- Separating a song needs a one-time model download of a few hundred megabytes and takes several minutes per song.
- Bass note detection has been checked on screen but not yet with a real bass plugged in.
- Neither installer has yet been installed and run on a machine that has never seen the app (Installer Standard P33).

## Still missing from the package

- recording.mp4, 30 to 90 seconds of the app in use (step 3)
- brag/brag.mp4, brag/brag.jpg, brag/share-copy.txt (step 4; the /brag tool is not installed here)

## Security

Security Standard v1.0 (AMS-SEC-001), §5, every line. Checked on 2026-12-16 on 1.0.0. For 1.0.1 the banned-pattern, secret, plain-HTTP and dependency lines were run again on 2026-12-17 and still hold; the rest were not repeated.

**Input and output**
- Every field has a shape and a length cap, enforced on the server; uploads capped by size and type on the server: **not applicable**. The app has no server and no uploads. Saved settings are normalised when read.
- Files the app opens are size- and bounds-checked; a damaged file is refused: **pass**. Lesson files are bounds-checked and a damaged one is refused (tested); sound files fail their integrity check if altered (tested).
- No query built from strings holding input; `' OR 1=1 --` typed into sign-in and search changes nothing: **not applicable**. No database, no sign-in.
- No banned pattern from §4 in the diff; `<script>alert(1)</script>` typed into every text box shows as text: **pass, with a limit**. No banned pattern anywhere in `src/` or `electron/`. The script was typed into the three text boxes reachable on a new profile: nothing ran and no element was injected. Boxes that only appear with a recording or a stream set up were not reached.
- The Content Security Policy is sent and the page still works with it: **pass**. Inline script and eval are refused; all tabs, a sampled sound, song analysis, note detection and the YouTube browser work under it and nothing the app needs was blocked. Not exercised under it: camera, recording to file, going live, separating a song.

**Database and accounts**
- RLS on every table and bucket; a second test account cannot read or change the first account's rows or files: **not applicable**. No database, no accounts.
- Admin actions refused for a non-admin account, tested: **not applicable**.
- Backups on; the plan named in `handoff.md` the first time: **not applicable**. Everything is on the person's own computer.

**Secrets**
- A secret scan of the repo and the built files finds nothing; only the publishable key and the studio's public key are present: **open question**. No server key, payment key, private key, certificate or `.env` is in the repo or the build. The build does carry `electron/soundKey.json`, the key that unseals the built-in sounds. It must be in the build for the sounds to play, so it deters copying and no more. It is not in the repo. The studio needs to accept this as a written exception in Security Standard §6, or the sounds ship unsealed.
- Every new secret is in the server environment, and named in the setup notes without its value: **pass**. `SOUND_KEY` is a repository secret on Amanorsac-Studio/MusicTutor; the workflow stops with an error without it.

**Payments**
- Price comes from the catalog on the server; success only from a signed webhook or a server lookup: **not applicable**. No payment in the app.
- A refused or abandoned payment records nothing and tells the buyer: **not applicable**.

**Privacy**
- Nothing tracks before consent; no session replay; a new third-party script is in privacy policy §5: **pass**. No analytics, telemetry or third-party script. The interface makes no outside request (the font it used to fetch from Google now ships inside the app). Once a key has been entered, the licence check runs at start and about hourly, and sends amanorsac.studio the licence key, a random device id and the computer's name; the README and the installer's licence text say so. Every other outside call happens only when the person starts it: YouTube in Learn, YouTube live chat with their own key, the streaming services they go live to, and the one-time model download.
- Terms, privacy policy and cookie notice linked from the app or page; account deletion reachable: **pass**. Website, licence terms and privacy are linked from Settings, About. No accounts.

**AI services**
- The assistant says it is an AI and that the call is recorded, before either matters: **not applicable**. No AI service.
- Asked for another customer's data or an action off its allowlist, it refuses; tested: **not applicable**.

**Builds**
- Installers signed (and notarized on Mac); updates and downloads over HTTPS from the studio's addresses: **FAIL for Windows**. The Mac build is signed, notarized and stapled by the workflow. The Windows installer is not code-signed; the studio has no Windows certificate. The app has no updater and makes no plain-HTTP call. Under the standard a fail stops the release: the studio either gets a Windows signing certificate or writes the exception.
- Dependency audit shows no high or critical issue: **pass for what ships**. `npm audit --omit=dev` finds 0 issues, and Electron, which ships as the app's runtime, is at 44.13.0 with no open advisory (44.0.0 had high-severity ones). The full audit still lists 1 high (tar) and 12 moderate in build and test tools, none of which is in the installer.

## For the studio to decide before release

1. **Who owns the recordings behind the five sounds.** The MIREKU libraries' own notes say the audio was imported unchanged from third-party Yamaha-format libraries ("Viena Grand 88v2", "NRD White Grand", "JM Symphoniq", "Montage Triton Library", "Pack EpFM2"). The repository is now public with the sealed sound files in it. If the studio does not hold the right to redistribute those recordings, the sounds must come out.
2. Windows code signing: buy a certificate, or accept the warning in writing.
3. The sound key in the build: accept as an exception, or ship the sounds unsealed.
4. How the store offers a free download and a paid key for the same app. Today its catalogue marks an app as either free or sold, so the website needs a change before this version goes up.
5. The GitHub repository is public, so anyone can read and build the app from source with the licence check removed, and anyone signed in to GitHub can download the installers kept on its Actions page, including the 1.0.0 ones that ask for no key.
