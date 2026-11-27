# Three free Chrome extensions

| Extension | What it does | What is different |
|---|---|---|
| **Dobara** (`dobara/`) | Fills job application forms in one click | Learns every answer you type and fills it next time; knows Indian form fields (CTC in LPA, notice period, CGPA, +91) |
| **ClipCards** (`clipcards/`) | Timestamped notes on YouTube lectures | Notes become flashcards, and revising one replays the exact clip of the lecture; Markdown and Anki export |
| **PehleBhi** (`pehlebhi/`) | Job application tracker | Warns "you already applied to this job" and "you applied to this company before"; flags applications with no reply; reminders and CSV export |

All three are free with no limits, no ads and no account. They are Manifest V3, plain JavaScript with no build step, keep data only in the browser (`chrome.storage.local`) and make no network requests of their own.

## Install

Until they are on the Chrome Web Store:

1. Download the zip for the extension you want from the [latest release](https://github.com/rounak251/free-chrome-extensions/releases/latest) and unzip it.
2. Open `chrome://extensions` in Chrome (or `edge://extensions` in Edge) and turn on **Developer mode**.
3. Click **Load unpacked** and pick the unzipped folder.

Shortcuts: Dobara `Alt+Shift+F` (fill this form), ClipCards `Alt+Shift+N` (quick note on a YouTube video), PehleBhi `Alt+Shift+J` (save this job).

Privacy: nothing leaves your browser. See [PRIVACY.md](PRIVACY.md).

## Build from source

```bash
bash tools/pack.sh          # copies shared/ into each lib/ and builds dist/*.zip
```

Then **Load unpacked** the `dobara/`, `clipcards/` or `pehlebhi/` folder (run pack.sh first: it creates each `lib/`). Shortcuts can be changed at `chrome://extensions/shortcuts`.

## Tests

```bash
node tools/unit.test.mjs                        # URL matching, flashcard schedule, field rules
bash tools/pack.sh && node tools/e2e.cjs        # loads all three in headless Chrome, 21 checks
python3 tools/compose_screens.py                # store screenshots from the e2e run
```

`e2e.cjs` serves `tools/testsite/` (a job form, a job post and a fake watch page) and checks real behaviour, including: Dobara fills 11 fields and never touches the password or submits; autopilot fills step 2; a typed answer is remembered and filled on the next visit; a ClipCards clip starts 12 s before the note and pauses itself; PehleBhi shows "already applied" when the job is reopened. It needs `playwright-core` and Chrome for Testing; set `PLAYWRIGHT_CORE` and `CHROME_BIN` if yours are elsewhere. The video in `testsite/` is generated and not committed: make it with `python3 tools/make_test_video.py`.

## Publishing so people can install them

| Where | Cost | Who it reaches |
|---|---|---|
| Chrome Web Store | US$5 once (developer registration; free extensions need it too) | Chrome, Brave, Edge and other Chromium browsers; installs in one click |
| Microsoft Edge Add-ons | Free | Edge users; the same zip works unchanged |
| GitHub release | Free | Anyone willing to use "Load unpacked" in developer mode; fine for testers, too fiddly for most people |

Steps for the Chrome Web Store:

1. Register at the Chrome Web Store developer dashboard with a Google account and pay the one-time fee.
2. Host `PRIVACY.md` somewhere public (GitHub Pages or a Gist) after filling in the contact line, and use that link as the privacy policy for all three.
3. Run `bash tools/pack.sh`, upload `dist/<name>-<version>.zip`, and fill the listing from `<name>/store/LISTING.md` (text, permission reasons, data answers). Images are in `<name>/store/`: 1280×800 screenshots, a 440×280 promo tile and a 128 px icon. Review usually takes a few days.
4. For updates, bump `version` in the manifest, pack, and upload the new zip.

The store brings some search traffic, but the first users usually come from where students already talk: college WhatsApp and Telegram groups, LinkedIn posts with a 20-second screen recording, r/developersIndia and placement-cell groups. ClipCards fits GATE/JEE/UPSC groups; Dobara and PehleBhi fit placement season.

## Layout

```
shared/          base.css, copied into each extension's lib/ by pack.sh
dobara/          content.js (fill + learn), fields.js (field rules), background.js, popup, options
clipcards/       content.js (player control, quick note), sidepanel.*, store.js (notes, spaced repetition)
pehlebhi/        sites.js (job URL matching), inject.js (page reading, banner), popup, board.*
tools/           pack.sh, make_icons.py, unit/e2e tests, compose_screens.py, testsite/
```

Settings such as the ClipCards clip length or PehleBhi's 21-day "no reply" threshold are in that extension's `config.js`. Edit `shared/base.css` only in `shared/`; pack.sh overwrites the copies in each `lib/`.
