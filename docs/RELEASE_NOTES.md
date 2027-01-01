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

## Install

Download `ClickForge-Setup.exe`, run it and choose a folder. It is not signed, so Windows may ask first; compare it with `SHA256SUMS.txt`.

Installed and driven on a GitHub Windows machine. Version 1.3 was tested by hand on a Windows 11 laptop with an RTX 3050.

The installer includes FFmpeg 8.1 (GPL v3). Source: <https://github.com/FFmpeg/FFmpeg/tree/release/8.1>, build scripts: <https://github.com/BtbN/FFmpeg-Builds>.
