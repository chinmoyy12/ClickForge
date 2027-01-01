# Changelog

## 1.4.0

- **3D camera tracker**: finds how the camera moved and a cloud of points. Point at a surface in the monitor and click to put 3D text, objects or titles on it. Handles tripod pans and flat walls
- **3D objects**: 17 solids, letters in any font, and GLB or OBJ files. Metal, roughness, glow, light direction, mirrored footage, and a shadow on the ground. They obey cameras, parents, masks and motion blur, and can show a clip on their surface
- **Roto brush**: paint what to keep and it is followed through the clip, forwards and backwards. Paint on any frame to correct it
- **Layer timeline**: one layer a row with visibility, sound, lock, motion blur, 3D, blending, mattes and parents. Open a layer to drag values and keyframes. P, S, R, T, A, M, E, L and U open one kind of value
- **Sound desk**: mixer with faders, balance, meters and effects for each track and for the whole mix; parametric EQ and compressor graphs; volume drawn on the waveform; frequency view; voice recording
- **Sound types**: voice, music, sound effect or ambience, cleaned and brought to the right loudness
- New processors: parametric EQ, multiband compressor, speech leveler, hum, click and echo removal, transient shaper, channel tools, tube warmth
- Loudness measured to broadcast standards, with targets for Reels, podcasts and TV
- **XML export** for Premiere Pro and DaVinci Resolve, and captions as SRT
- **Templates**: save an edit without its footage and fill it with other clips
- **Export presets** of your own
- 34 new tools, 447 in total. Preset and tool pictures now use real footage
- Visual edits no longer restart the sound during playback

## 1.3.0

- **Real optical flow** on the graphics card: new in-between frames for slow motion and velocity edits, live in the preview and the same in the export. It handles things being covered and uncovered, and never mixes across a cut
- **Motion blur along the movement**, with fast parts averaged from real frames
- **Render line** under the ruler: red needs rendering, yellow plays live, green is ready. Press Enter to render. Heavy parts render by themselves while you pause, and undo brings finished frames back
- **47 new velocity graphs**, 919 presets in total
- **Glass interface** that takes its light from your footage. Four levels; it picks one to suit the graphics card
- Launch animation and credit
- Speed check in Settings that times this computer and picks the smoothest preview size
- Effects are prepared in advance, so the first play does not stutter
- Fixed: the Edit, Colour and Sound buttons did not respond to the mouse on Windows
- Fixed: Space pressed the last preset you clicked instead of playing

## 1.2.0

- **Tools section with 413 tools**, inspired by motion-graphics work: masks, shape layers, tracking, cut-outs, motion, keyframes, camera, layers, time, text, light, distort, colour and repair
- Several masks per clip, a pen, mask keyframes, and effects limited to a mask
- Keyframe panel with a graph, easing, reverse, stretch and 23 modifiers such as wiggle and bounce
- Offline person cut-out, and text behind a person in one click
- Point tracking, masks that follow the picture, stabilising
- Null objects, parenting, 3D placement, camera moves, depth of field, motion blur
- 36 new effect blocks, spot heal, sound-driven layers
- A web demo that runs the same engine
- Projects from 1.0 and 1.1 open and are upgraded

## 1.1.0

- 328 more presets from trend research, 872 in total
- 23 new effect and transition engines, 57 new generated sounds, six audio effects

## 1.0.0

- Timeline, preview, export, 544 presets, one-click styles, captions, beat tools, autosave, installer
