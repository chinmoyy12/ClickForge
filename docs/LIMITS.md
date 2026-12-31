# Known limits

- **Not yet run on a physical Windows PC.** The installer and the installed app were tested with Wine on Linux and a software renderer. The editor window itself was kept hidden there, because Wine cannot show Electron 45 windows. Real graphics cards, displays, sound devices and hardware encoders still need testing.
- **Preview speed on a graphics card is unmeasured.** The brief's target is 1080p at 30 fps with three effects. Only software rendering was available. Lower the preview quality if playback drops frames.
- **No speech recognition.** Captions come from a pasted script or an SRT or VTT file. `captionProviders` in `src/core/smart.ts` is the place to add a transcription service.
- **Tracking** follows a point or a patch of picture. It loses things that turn away, get covered or blur heavily, and it does not track a surface in perspective.
- **Cut out the person** works best with one or two people facing the camera, near it. Hair and fast hands have soft or rough edges. It finds people only, not objects.
- **Stabilise** zooms in to hide the edges. Stabilise each shot separately; a clip with cuts inside confuses it.
- **3D** places flat layers in space. There are no solid 3D models, lights or shadows cast between layers.
- **In-between frames** use FFmpeg motion estimation. It is slow and can smear on fast or crossing motion.
- **Video with transparency** plays as opaque. PNG transparency works.
- **Long sound files** are held in memory, about 23 MB per minute.
- **HDR** is converted to standard range. There is no HDR export.
- **No plug-ins** (VST, OpenFX) and no After Effects project import.
- **The installer is unsigned**, and there is no automatic update.
- Media paths are absolute. If you move files, use Relink.
