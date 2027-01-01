# Known limits

- **Tried on one real laptop** (Windows 11, RTX 3050), and on a GitHub Windows machine that draws in software. AMD cards and older Intel graphics are untested.
- **Preview speed depends on the graphics card.** Use **Check this computer** in Settings. Red parts of the render line need a moment to render before they play smoothly.
- **Optical flow** estimates movement. Water, smoke, crossing limbs and very fast movement over a busy background can still smear. Footage shot at 60 fps or more gives it more to work with.
- **Rendered previews** live in memory, up to 900 MB, and are gone when you close the app.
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
