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

## Install

Download `ClickForge-Setup.exe`, run it and choose a folder. It is not signed, so Windows may ask first; compare it with `SHA256SUMS.txt`.

Tested on a Windows 11 laptop with an RTX 3050, and installed and driven on a GitHub Windows machine.

The installer includes FFmpeg 8.1 (GPL v3). Source: <https://github.com/FFmpeg/FFmpeg/tree/release/8.1>, build scripts: <https://github.com/BtbN/FFmpeg-Builds>.
