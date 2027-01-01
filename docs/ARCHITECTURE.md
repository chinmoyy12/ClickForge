# Architecture

## Decisions

| Choice | Why |
|---|---|
| Electron, React, TypeScript | Asked for in the brief; the same code can later ship for macOS and Linux |
| One WebGL2 engine for preview, thumbnails and export | An effect cannot look different in the file, because there is only one implementation |
| Seekable JPEG proxies for preview | Any frame can be read on its own, so reverse, ramps, echoes and scrubbing are exact and cheap. Frame *n* in preview is frame *n* in export |
| Original files, decoded by ffmpeg, for export | Full quality, wide format support |
| Audio processed offline in plain TypeScript | Preview plays the same samples the export writes. Allows reverse, noise profiling and pitch-true ramps |
| Integer time | Timeline positions are whole frames. Source positions are whole ticks at 705,600,000 per second, which divides evenly by common frame rates and by 44.1 and 48 kHz |
| Immutable project, validated edits | Every edit returns a new project; if validation fails the old one stays. Undo is a list of earlier versions |

## Modules

```
src/core     data model, timeline edits, keyframes, speed curves, presets, one-click edits (no UI, no I/O)
src/gl       shaders, transitions, text renderer, Engine
src/audio    DSP nodes, synthesised sound effects, mixer, beat and silence analysis
src/main     Electron main process: files, dialogs, ffmpeg, media cache, export queue, autosave
src/render   export job, and tracking and person cut-out, each in a separate hidden window
src/ui       editor interface
presets      the library, as JSON
site         the web demo: the same engine and presets in a browser page
tools        builders for presets, thumbnails, test clips, fonts and the installer
tests        unit, preset, export and UI tests
```

`core` imports nothing from `ui` or `main`. `ui` reaches the system only through the typed bridge in `src/main/api.ts`.

## A frame, step by step

1. `Engine.needs()` lists the source frames this output frame uses, including echo history and blended neighbours.
2. A frame provider supplies them: proxies in the editor, ffmpeg in export.
3. Each clip is placed on a frame-sized layer, then runs through its effects in order.
4. Transitions combine two layers. Adjustment layers run on the picture so far. Masks, mattes, opacity and blend modes apply as layers are stacked.
5. The result goes to the screen, or is read back and piped to the encoder.

Sizes in shaders use a unit of one pixel on a 1080-wide frame, so a preset looks the same at any resolution.

## Layers in space

Every value on a clip is a number or a list of keys, plus optional modifiers. `val()` evaluates it at a time. Position, scale, rotation, 3D angle, parent and camera combine into one 3x3 matrix per layer in `src/core/matrix.ts`; the engine and the handles on the picture both use it, so they cannot disagree. Motion blur averages nine samples of that matrix.

## Tools

`src/core/tools.ts` lists every tool. Most are a function from project to project, so they can be tested without a window and undo as one step. A few open a mode on the picture instead, such as the pen.

## Optical flow

`src/gl/flow.ts` estimates movement between two source frames with WebGL: feature pictures at several sizes, a search from coarse to fine, Lucas-Kanade refinement, and a vote among similar neighbours, forwards and backwards. Where the two directions disagree, a pixel is taken only from the frame that shows it. Results are kept while a slow shot stays between the same two frames. `tests/flow.ts` compares rebuilt frames with real ones.

## Camera tracking

`src/core/klt.ts` follows about 300 corners with sub-pixel accuracy. `src/core/solve.ts` then finds the lens, the camera's path and the points as one least-squares problem: it starts from a flat scene, tries the near-far mirrored reading too, adds pictures one by one, and drops points that never fit. Shots where the camera only turned are recognised. `src/core/camtrack.ts` makes the camera layer and fits surfaces. `tests/unit/solve.test.ts` uses cameras that are known; `tests/camera.ts` films a known room, encodes it, solves it and measures how far placed objects slide.

## 3D objects

`src/core/mesh.ts` makes solids, traces letters from the font, gives outlines thickness, and reads OBJ and GLB. `src/gl/model.ts` draws them with depth and edge smoothing through the same camera as every other layer.

## Roto brush

`src/core/mincut.ts` is an exact minimum-cut solver. `src/core/roto.ts` learns the colours under the strokes, cuts, and then follows the edge with small overlapping windows that fall back on the shape when colours are alike. `tests/roto.ts` measures overlap with shapes that are known exactly.

## Sound desk

`src/audio/studio.ts` holds the processors, loudness meter and sound types. Tracks with effects are processed whole and kept, so a reverb or compressor runs through without a seam at block edges.

## Rendered preview

`src/ui/rendered.ts` files each finished frame under the identity of everything that shaped it: clips, transitions, settings, beats. Projects are never changed in place, so an edit gives new identities to the touched clips only, and undo restores the old ones.

## Speed curves

A curve gives speed over output time. Its running integral, scaled to the source range, is the time map. Constant speed, ramps, reverse, freezes and forward-and-back all follow from that one rule.

## Sound

Each clip is decoded, time-mapped and processed once, then cached. The mix is computed on a fixed one-second grid with a look-ahead limiter at -1 dBFS. Playback and export request the same grid blocks.

## Presets

`applyPreset()` finds the target, checks compatibility, fits timing to the clip, and returns a new project with a message, or throws an explanation. The preset file format is in [PRESETS.md](PRESETS.md).

## Export safety

Media, disk space and folder are checked first. The file is written under a temporary name, then read back: size, frame count, length, sound and a full decode. Only then does it replace the target. Failure or cancel removes the temporary file.

## Project files

`.cforge` is JSON with a `schema` number. `src/core/project.ts` upgrades older files step by step and refuses newer or inconsistent ones with a clear message. Saves go to a temporary file first, and the previous save is kept as `.bak`.
