# ClickForge

A video editor for Windows 10 and 11, with 872 one-click presets for reels, weddings, cafes, travel and product videos. It works offline.

## Install

Run `ClickForge-Setup-1.1.0.exe` and choose a folder. The installer is not signed, so Windows SmartScreen may say "Windows protected your PC". Choose **More info**, then **Run anyway**, only if you built the file or got it from someone you trust.

You need 64-bit Windows 10 or later, a graphics driver with WebGL 2, about 700 MB of disk space, and 8 GB of memory (16 GB is better for long projects). FFmpeg is included.

## First edit

Press **Try the sample clips**, open **One-click**, choose a style and press **Build the edit**. Then see the [user guide](docs/USER_GUIDE.md).

## Run from source

Install [Node.js](https://nodejs.org) 22 or later, then in this folder:

```
npm install
npm run vendor
npm start
```

`npm run vendor` downloads the FFmpeg build from GitHub into `vendor/`.

## Build the installer

```
npm run dist:win
```

The file appears in `release/`.

## Add presets

See [docs/PRESETS.md](docs/PRESETS.md). In the app you can also press **Save as preset** on any effect, and import `.cube` looks and `.cfpack` packs.

## Presets included

| Category | Count |
|---|---:|
| Video effects | 281 |
| Transitions | 250 |
| Colour looks | 86 |
| Audio | 146 |
| Text and captions | 62 |
| Speed | 47 |
| **Total** | **872** |

## Test

| Command | What it runs |
|---|---|
| `npm test` | Unit tests |
| `npm run test:media` | Makes the test clips. Run this first |
| `npm run test:presets` | Applies, previews, exports and checks every preset |
| `npm run test:exports` | Export formats, frame accuracy, failures, a 60-second reel |
| `npm run test:ui` | Drives the real window |
| `npm run report` | Writes `test-report.md` |

The preset, export and thumbnail scripts start through `sh` and `xvfb-run`, so they need Linux or WSL. The app, the unit tests and the installer build do not.

## Documents

[User guide](docs/USER_GUIDE.md), [architecture](docs/ARCHITECTURE.md), [presets](docs/PRESETS.md), [library list](docs/LIBRARY.md), [known limits](docs/LIMITS.md), [roadmap](docs/ROADMAP.md), [release checklist](docs/RELEASE.md), [test report](test-report.md), [trend research](research/trends.md), [licences](THIRD_PARTY.md)

## Files the app writes

Projects go where you save them. Settings, recovery copies, logs and the preview cache are in `%APPDATA%\ClickForge`. The cache can be cleared in Settings. ClickForge sends nothing online.
