<div align="center">

<img src="docs/images/hero.svg" alt="ClickForge: an anvil mark is struck and a timeline plays. Developed by @chinmoy.fx" width="100%">

**A Windows video editor with 919 one-click presets and 413 motion tools.<br>Real optical flow, a render line, and glass that takes its light from your footage. Works offline.**

[![Download](https://img.shields.io/github/v/release/chinmoyy12/ClickForge?label=Download&color=e8cb74&labelColor=272727)](https://github.com/chinmoyy12/ClickForge/releases/latest)
[![Checks](https://img.shields.io/github/actions/workflow/status/chinmoyy12/ClickForge/ci.yml?label=Checks&labelColor=272727)](https://github.com/chinmoyy12/ClickForge/actions/workflows/ci.yml)
[![Windows installer](https://img.shields.io/github/actions/workflow/status/chinmoyy12/ClickForge/windows.yml?label=Windows%20installer&labelColor=272727)](https://github.com/chinmoyy12/ClickForge/actions/workflows/windows.yml)
[![Licence](https://img.shields.io/badge/licence-MIT-3f8f86?labelColor=272727)](LICENSE)

**[Try the effects in your browser](https://chinmoyy12.github.io/ClickForge/)** &nbsp;|&nbsp; **[Download for Windows](https://github.com/chinmoyy12/ClickForge/releases/latest/download/ClickForge-Setup.exe)** &nbsp;|&nbsp; [User guide](docs/USER_GUIDE.md) &nbsp;|&nbsp; [Every preset](docs/LIBRARY.md) &nbsp;|&nbsp; [Every tool](docs/TOOLS.md)

</div>

<img src="docs/images/effects.webp" alt="Six presets on travel footage: whip pan, shockwave, phonk velocity, word pop captions, warm light leak and glitch reveal" width="100%">

<img src="docs/images/cover.webp" alt="ClickForge editing a vertical Mumbai travel reel" width="100%">

Drop in your clips and a song, pick a style, and ClickForge cuts to the beat and adds the grade, effects, transitions, titles and sounds. Everything it adds is an ordinary clip or preset, so you can change any of it.

## What's in it

| Presets | | | Tools | |
|---|---:|---|---|---:|
| Video effects | 281 | | Masks | 57 |
| Transitions | 250 | | Shape layers | 54 |
| Sound effects and audio | 146 | | Motion | 54 |
| Colour looks | 86 | | Layers | 52 |
| Text and captions | 62 | | Keyframes | 30 |
| Speed and velocity graphs | 94 | | Text, time, camera, light, distort, colour, tracking, cut-out, repair | 166 |
| **Total** | **919** | | **Total** | **413** |

<img src="docs/images/tools.webp" alt="Six more: heart mask, laser beam, S-curve velocity with optical flow, float, kick zoom and zoom through" width="100%">

## Tour

<table>
<tr>
<td colspan="2"><img src="docs/images/velocity.webp" alt="A velocity graph on a night drive clip, with the render line turning from red to green"><br><b>Velocity with real optical flow.</b> 55 velocity graphs. New in-between frames follow the movement, live in the preview and in the export. The line under the ruler shows what plays live, what needs rendering and what is ready. Press Enter to render.</td>
</tr>
<tr>
<td width="50%"><img src="docs/images/oneclick.webp" alt="One-click styles dialog with nine styles"><br><b>One-click edits.</b> Nine styles, including cafe reel, wedding film, travel montage and car edit. Cuts land on beats found in your music.</td>
<td width="50%"><img src="docs/images/behind.webp" alt="The word MUMBAI sitting behind a person at the sea front"><br><b>Text behind a person.</b> The cut-out runs on your computer. Nothing is uploaded.</td>
</tr>
<tr>
<td><img src="docs/images/mask.webp" alt="A heart mask with handles over the Gateway of India"><br><b>Masks.</b> Shapes or a pen path, feathered, keyframed, tracked, or used to limit one effect to one area.</td>
<td><img src="docs/images/graph.webp" alt="The keyframe graph showing a sway modifier"><br><b>Keyframes and graph.</b> Drag keys, shape the easing, or add movers such as wiggle, sway and bounce.</td>
</tr>
<tr>
<td><img src="docs/images/fxpoints.webp" alt="A laser beam effect with two draggable points"><br><b>Controls on the picture.</b> Drag positions, corners, light sources and centres straight on the video.</td>
<td><img src="docs/images/colour.webp" alt="Colour page with waveform, vectorscope and histogram"><br><b>Colour.</b> 86 looks, wheels, curves, <code>.cube</code> import and live scopes.</td>
</tr>
<tr>
<td><img src="docs/images/transitions.webp" alt="Transition library"><br><b>Transitions.</b> Drop one on a cut, or let the style choose. Hover to preview it on your own footage.</td>
<td><img src="docs/images/export.webp" alt="Export window with Reels, Stories, TikTok and YouTube sizes"><br><b>Export.</b> Reels, Stories, TikTok, Shorts, 4K and ProRes. Every file is read back and checked before it replaces anything.</td>
</tr>
</table>

Also included: point tracking and stabilising, null objects and parenting, a 3D camera with depth of field, motion blur, chroma key, speed curves, freeze frames, captions from a script or SRT with Assamese, Bengali and Hindi styles, music ducking, silence removal, autosave and crash recovery.

Travel footage by [@chinmoy.fx](https://github.com/chinmoyy12), shot in Mumbai and on the way to Guwahati. It is shown here as an example and is not covered by the MIT licence.

## Install

| Download | For |
|---|---|
| **[ClickForge-Setup.exe](https://github.com/chinmoyy12/ClickForge/releases/latest/download/ClickForge-Setup.exe)** | The newest version, Windows 10 and 11, 64-bit, about 180 MB |
| [SHA256SUMS.txt](https://github.com/chinmoyy12/ClickForge/releases/latest/download/SHA256SUMS.txt) | Checksum of the installer |
| [All versions](https://github.com/chinmoyy12/ClickForge/releases) | Older installers and what changed |

1. Download `ClickForge-Setup.exe` with the link above.
2. Run it and choose a folder.
3. Press **Import media**, add a few clips and a song, open **One-click**, pick a style and press **Build the edit**.

The installer is not signed, so Windows SmartScreen may say "Windows protected your PC". Compare the file with `SHA256SUMS.txt` on the release page, then choose **More info** and **Run anyway**.

You need 64-bit Windows 10 or 11, a graphics driver with WebGL 2, about 700 MB of disk space, and 8 GB of memory. FFmpeg is included.

## Shortcuts

| Key | Action | Key | Action |
|---|---|---|---|
| `Space` | Play or pause | `U` | Keyframes |
| `S` | Split | `P` | Pen mask |
| `Q` / `W` | Trim start / end to playhead | `R` | Rectangle shape |
| `T` | Add text | `F9` | Easy ease |
| `Enter` | Render preview | `Shift`+`T` | Tools |
| `Ctrl`+`K` | Search everything | `F1` | All shortcuts |

## How it works

One WebGL 2 engine draws the preview, the export and the [web demo](https://chinmoyy12.github.io/ClickForge/), so what you see is what you get.

```mermaid
flowchart LR
  M[Your clips and music] --> P[Preview copies<br/>and beat analysis]
  P --> T[Timeline project<br/>.cforge file]
  L[919 presets<br/>413 tools] --> T
  T --> E[WebGL 2 engine<br/>150 shader blocks]
  T --> S[Sound mixer]
  E --> V[Live preview]
  E --> X[FFmpeg export]
  S --> V
  S --> X
  X --> C[File read back<br/>and checked]
```

Built with Electron, React, TypeScript and FFmpeg. More in [architecture](docs/ARCHITECTURE.md).

## Run from source

Needs [Node.js](https://nodejs.org) 22 or later.

```sh
git clone https://github.com/chinmoyy12/ClickForge
cd ClickForge
npm install
npm run vendor     # downloads FFmpeg into vendor/
npm start
```

| Command | What it does |
|---|---|
| `npm test` | Unit tests |
| `npm run test:media` | Makes the test clips. Run before the suites below |
| `npm run test:presets` | Applies, previews, exports and checks every preset |
| `npm run test:tools` | Runs every tool, tracking and cut-outs |
| `npm run test:exports` | Formats, frame accuracy, failures, a 60-second reel |
| `npm run test:ui` | Drives the real window |
| `npm run dist:win` | Builds the installer into `release/` |
| `npm run site` | Builds the web demo |

The suites start through `sh` and `xvfb-run`, so they need Linux or WSL. The app, unit tests and installer build do not.

## Tested

@@T@@

It was also used by hand on a Windows 11 laptop with an RTX 3050 and 1440p 60 fps footage:

| On that laptop | Result |
|---|---|
| Playing optical flow at 1080 × 1920 | 28 to 30 fps, real time |
| One-click velocity edit, 24 clips with transitions | 30 fps |
| Rendering the preview with optical flow | 23 fps |
| Exporting 31 s with optical flow, NVIDIA encoder | about 37 fps |
| Cutting out a person, 1.6 s clip | about 15 s |

Optical flow is measured against the truth: every other frame is removed, rebuilt, and compared with the real one. On test scenes it scores 32 to 36 dB where blending scores 22 to 24. Run it with `npm run test:flow`.

Known gaps are listed plainly in [known limits](docs/LIMITS.md). What comes next is in the [roadmap](docs/ROADMAP.md).

## Make it yours

A preset is one line of code. See [docs/PRESETS.md](docs/PRESETS.md) and [CONTRIBUTING.md](CONTRIBUTING.md). Inside the app, press **Save as preset** on any effect and share it as a `.cfpack`.

## Privacy

ClickForge sends nothing online. Settings, recovery copies, logs and the preview cache stay in `%APPDATA%\ClickForge`.

## Licence

ClickForge's own code, presets and sounds are under the [MIT licence](LICENSE). The installer also contains FFmpeg under GPL v3 and other open-source parts, listed with their source links in [THIRD_PARTY.md](THIRD_PARTY.md).
