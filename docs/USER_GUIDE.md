# User guide

## Make a reel in a minute

1. Press **Import media** and choose clips and a song.
2. Open **One-click**, pick a style such as Cafe reel or Wedding film, and press **Build the edit**.
3. Change the title, swap any effect, then press **Export** and choose Instagram Reels.

Everything a style adds is ordinary clips and presets, so you can edit or undo all of it.

## Presets

- Hover a card to preview it. With a clip selected, the preview uses your footage.
- Click to apply. Effects, looks, speed and audio effects go on the selected clip, or the one under the playhead. Transitions go on the nearest cut. You can also drag a card onto a clip or cut.
- Each effect has an **Intensity** slider, a start and length, and its own controls. The arrows change the order, the eye bypasses, the bin removes.
- A clip has one look at a time. Effects stack.
- **New** in each section shows what the latest version added.
- The star keeps a preset in Saved. **Save as preset** keeps your own version.

## Timeline

Drag clips to move them, or drop one on another to change the order. Drag edges to trim. With the link button on, gaps close by themselves. Hold Ctrl while dragging an edge to move the cut between two clips. The Slip tool changes which part of a clip shows. Right-click for freeze frame, detach audio, remove silence and more.

## Keyframes

Press the diamond beside any slider to set a key at the playhead, move the playhead, and change the value. Easing appears under animated values.

Press U for the keyframe panel. Drag keys, press F9 for easy ease, or open **Graph** to shape the curve. **Modifier** adds movement such as wiggle or sway without keys.

## Tools

Open **Tools** or press Shift+T. Select a clip, then click a tool. If a tool does not fit the selection it says what to select. Every tool is one undo step. The [tool list](TOOLS.md) has all 413.

- **Masks.** Pick a shape, or press P and click corners on the picture. Press Enter to finish. In the Mask tab you can feather, invert, combine and keyframe it, and **Make it follow the picture** tracks it.
- **One area only.** Under an effect, **Applies to** limits it to a mask, inside or outside.
- **Shape layers.** Press R for a rectangle, or choose one of the shapes. Fill, outline, dash, gradient and draw-on are in the Shape tab.
- **Track a point.** Click something with clear detail, then Track. It makes a null object. Choose it under **Follow** on a title or picture.
- **Stabilise** steadies the selected clip and zooms in slightly to hide the edges.
- **Cut out the person** and **Put text behind the person** run on your computer and take a while on long clips.
- **Camera.** Add a camera move, then set a different **Depth** on each layer to see them slide past each other.

## Track the camera and add 3D

1. Select a clip, open **Tools**, and choose **3D camera tracker**. It needs movement and detail; about 3 frames a second are solved.
2. Coloured points appear in the monitor: warm ones are near, cool ones are far. Point at a wall or floor until the target lies flat on it.
3. Click, and choose what to add. It now moves with the shot.

Hold Shift and click three or more points to choose the surface yourself. If the clip has been moved or turned, use **Reset placement** first. A shot with a cut in it must be split there. If nothing fits, large moving subjects or a zoom lens are the usual reason.

**3D objects** in Tools adds solids, letters and files without tracking. In the Object tab, set the material, where the light comes from, and the ground shadow. **Show on it** puts a photo or clip on the surface.

## Roto brush

1. Select a clip and choose **Roto brush** in Tools. Pick a frame where the subject is clear.
2. Paint down the middle of what you want to keep. The yellow line is the edge.
3. Where it is wrong, paint more, or hold Alt and paint what to leave out. `[` and `]` change the brush size.
4. Press **Follow through the clip**.

To correct a later frame, move to it, open the brush again and paint there. In the Mask tab you can then put text behind the cut-out, blur the rest, or add an outline.

## Layers

Press **Layers** above the timeline, or Shift+L. Each clip has its own row. Open a row to see its values, or select it and press a letter:

| Key | Shows |
|---|---|
| P, S, R, T, A | Position, size, rotation, opacity, anchor |
| M, E, L | Masks, effects, sound level |
| U | Everything that is animated |

Click the stopwatch to animate a value. Drag numbers sideways to change them. Draw a box round keyframes to choose them, then drag, press F9 to ease, or Ctrl+C and Ctrl+V to copy them to another layer. Drag a name up or down to change what is in front. Drag the link icon onto another layer to follow it.

## Sound

Open the **Sound** page.

- **Mixer**: a fader, balance, mute and solo for each track, and effects on a track or the whole mix. **Measure loudness**, then press a target.
- **Clip**: choose what the sound is, and it is cleaned and levelled. Double-click the waveform to add volume points, and drag the corner dots to fade.
- **Record voice** records from the playhead to a WAV file in Music, ClickForge recordings.

## Take an edit elsewhere

In **Export**, choose **XML for other editors** to open the timeline in Premiere Pro or DaVinci Resolve. The page lists what will not carry over. Choose **Template** to save the edit without your footage, so it can be filled with other clips.

## The render line

The thin line under the ruler shows how each part will play.

- **No colour**: plain footage
- **Yellow**: has effects, and plays live
- **Red**: too heavy for this computer to play live
- **Green**: rendered and ready

Press **Enter** to render between the in and out points (I and O), or everything if none are set. The white marker shows where rendering has got to. Red parts also render by themselves when you pause for a moment. Editing a clip clears only the frames it touches.

## Speed

Choose **Optical flow** under Quality in the Speed tab for real in-between frames. **Motion blur** at 50% looks like a normal camera shutter.


Choose a speed preset, or open the Speed tab and click the curve to add points. Below the zero line plays backwards. For slow motion from normal footage, use **Make in-between frames**; it estimates movement and can smear on fast or crossing motion.

## Music

**Find beats** marks beats in a song. **Cut to beat** trims clips so cuts land on them. Beat effects follow the marks, or 120 BPM when there are none. Press B to add or remove a beat at the playhead.

**Auto Duck Music** lowers a track while other audio plays.

## Captions

File menu, Captions: paste a script, or import an SRT or VTT file. Assamese, Bengali and Hindi styles are included.

## Saving

Ctrl+S saves. A recovery copy is written every 60 seconds; if the app closes unexpectedly, it offers to restore on the next start. Older copies are in Settings.

Press F1 for every shortcut and Ctrl+K to search presets and commands.
