# Editing trends research

Researched 30 December 2026. Sources are public guides, platform announcements and trade blogs. Most guides are published by companies that sell editing tools, so their engagement claims are treated as opinion, not data. ClickForge copies no templates, code, footage, fonts or music from any of them.

## What the sources say

| Source | Date | What it reports | Used for |
|---|---|---|---|
| [CapCut: latest editing trends](https://www.capcut.com/help/latest-capcut-editing-trends) | 30 Mar 2026 | Templates, cinematic edits, slow motion and velocity, beat sync, glitch and high-energy transitions, mini vlogs | Speed presets, beat tools, one-click edits |
| [ArwriterAI: 15 effects and transitions](https://arwriterai.com/en/blog/best-capcut-effects-transitions-boost-views-2026/) | 5 Jul 2026, updated 30 Aug 2026 | Speed ramp, short flash, 100 to 115% zoom, RGB split at reduced strength, blur, whip pan, spin, gentle shake, mirror, light leak, pixelate, fringing, split screen | Default strengths and lengths |
| [Domer: trending transitions](https://domer.io/blog/trending-transitions-tiktok-instagram-reels) | 11 Oct 2026 | Impact cut, whip pan, glide and zoom punch, morph, wave and pop, object wipe, speed ramp, seamless handoff, sound-led cut. Most run 4 to 12 frames | Transition families and durations |
| [OpusClip: 11 short-form aesthetics](https://www.opus.pro/blog/editing-aesthetics-dominating-short-form-2026) | 12 May 2026 | Stacked layers, video essay, documentary realism, audio-reactive visuals, warm flat-lay, phone-first cinematic with one look and light grain | Styles, film looks, beat-reactive effects |
| [Blitzcut: caption trends](https://blitzcutai.com/blog/tiktok-caption-trends-2026) | 27 Feb 2026, updated 11 Nov 2026 | Word-by-word is standard, one highlighted keyword, blocks for busy footage, restrained captions rising, avoid thin or script fonts for captions | Caption presets, safe-area guide |
| [Meta: Edits app](https://about.fb.com/news/2025/04/introducing-edits/) | Apr 2025, updated 17 Dec 2025 | More fonts, text animation, transitions, voice effects; fonts for Indic languages | Assamese, Bengali and Hindi captions, voice changers |
| [Social Champ: Edits adds transitions](https://www.socialchamp.com/?p=290125) | undated | "Zoom Ripple" and "Vertical Stretch" join a set of 35 | Our own Ripple, Lens Pop and Vertical Stretch |
| [Graphic Design Junction: video and motion trends](https://graphicdesignjunction.com/2026/01/video-and-motion-creative-trends-2026/) | Jan 2026 | Grit, grain, paper edges, scratches, retro film, collage, bold type | Torn Paper, Photocopy, Film Damage |
| [AutoAE: motion styles of 2026](https://autoae.online/blog/motion-graphics-trends-2026) | 23 Jun 2026 | Kinetic typography, analog retro, cut-out craft | Kinetic text, VHS, stop motion |
| [Storyblocks: collage and mixed media](https://www.storyblocks.com/resources/blog/collage-and-mixed-media-animation-in-video) | 2026 | Torn and cut paper looks | Torn Paper, Photocopy |
| [Storyblocks: retro video](https://www.storyblocks.com/resources/blog/retro-video-aesthetics) | 14 Aug 2025 | Point-and-shoot, camcorder and VHS looks | Retro family |
| [NPR on digicams](https://www.npr.org/2026/07/18/nx-s1-5896117/undefined) | 18 Jul 2026 | Digicam and camcorder footage requested even for weddings | Early Digicam, Compact Digicam |
| [Digital Camera World](https://www.digitalcameraworld.com/cameras/compact-cameras/i-wrote-off-the-digicam-as-a-temporary-trend-but-three-years-later-crappy-cameras-have-only-become-more-popular) | 2026 | The digicam revival began around 2022 to 2023 and is still growing | Dated correctly below |

## Not new, still used

Whip pans, RGB split, glitch, light leaks, teal and orange, VHS and speed ramps are all older than 2025. The sources show they are still in use. They do not show they are newly emerging, and the app does not label them so. The digicam look dates from about 2022 to 2023. The more recent shifts in these sources are restrained captions, handmade paper and print textures, and shorter, gentler settings for familiar effects.

One idea was checked and dropped: ribbed glass is reported as a 2026 interior design trend, but no source showed it trending in video. The Reeded Glass effect is in the library without a trend badge.

## How each trend is built

| Trend | What it looks like and why it works | Clips | Construction | Main controls |
|---|---|---|---|---|
| Whip pan | Picture smears sideways and lands on the next shot; matching direction hides the cut | 2 | `tMove`: both clips slide on mirrored tiles, sampled 22 times across the shutter so blur follows speed | direction, distance, blur, easing |
| Zoom punch, zoom through | Sharp scale snap on a hit | 2 | `tMove` with exponential scale and shutter blur | zoom each side, blur, flash, shake |
| Velocity edit | Rolls between fast and slow in time with music | 1 | Speed curve integrated into a time map, blended frames, points placed on detected beats | curve points, easing, frame blending |
| Hero ramp | Slow, snap, slow | 1 | Same curve engine | curve points |
| Word-by-word captions | One to three words at a time, active word coloured | text | Live text layout, words timed by length across the clip or from SRT times | font, accent, outline, box |
| Short flash | A few bright frames on the beat | 1 or 2 | `flash` driven by beat markers, `tLight` at a cut | strength, colour, length |
| RGB split | Red and blue edges pull apart | 1 | `rgbSplit` samples channels at offsets | amount, angle, jitter, beat |
| 115% punch-in | Small push that adds emphasis | 1 | `camera` with an eased scale keyframe | zoom, easing |
| Halation and film finish | Red-orange ring round highlights, fine grain | 1 | Threshold, blur, ring mask, tint; animated grain weighted to midtones | radius, threshold, tint, grain size |
| Digicam | Hard flash, clipped lights, sharpening, coloured noise | 1 | `grade`, `relight`, `sharpen`, `grain` | each step is editable |
| VHS and camcorder | Wobble, colour bleed, tracking errors | 1 | `vhs`: line jitter, chroma smear, head-switch noise | wobble, bleed, noise, tracking |
| Torn paper, zine | Ripped edge with a fibre border; high-contrast toner | 2 or 1 | `tWipe` with layered noise edge; `threshold` with local mean and fold marks | direction, edge, roughness |
| Object wipe | A figure or pillar crosses the lens | 2 | `tCover` draws a soft shape and swaps clips behind it | object, softness, direction |
| Wave and pop | The frame bulges or ripples on a bass hit | 2 or 1 | `tWarp`, `ripple` and `bulge` with beat input | amount, detail |
| Split screen | Stacked panels slightly out of time | 1 | `panels` with frame history | panels, offset, gap |
| Kinetic type | Words slam, stretch and stack | text | Per-word and per-letter motion | unit, stagger, easing |

## Keeping the library current

Presets are data in `presets/`. A new trend needs a recipe line and a rebuild, or a `.cfpack` file imported in the app, with no change to the editor. Each trending preset stores its rank and a one-line reason. There is no automatic download, so the app works offline.

# Part 2: CapCut and After Effects

Researched 30 December 2026 for version 1.1. Five Instagram reels supplied as references could not be opened, because Instagram blocks automated reading. Nothing below is based on them.

## Sources

| Source | Date | What it reports |
|---|---|---|
| [CapCut template pages](https://www.capcut.com/explore/capcut-popular-effects) | 2026 | Use counts by template name. Velocity, slow motion, speed ramp with shake, glow up and "breathe" edits appear repeatedly among the most used |
| [CapsApk: CapCut transitions](https://capsapk.com/trending-capcut-transitions-2026/) | late 2026 | Whip zoom, RGB glitch, mask wipe, spin, light leak, object pass, shake, blur, infinite zoom |
| [Promptseen: 37 CapCut effects](https://promptseen.com.in/capcut-trending-effects/) | Nov 2026 | Flash on the drop, zoom punch, neon outline, mono to colour, sparkle, clone trail, Diwali, Holi, birthday and wedding overlays |
| [ScriptHooks weekly trends](https://scripthooks.ai/blog/weekly-trends-september-13-2026) | Sep 2026 | Beat-locked shake, glitch makeup reveal, glow-up reveal, freeze flashback, match-cut zoom |
| [Editing Visuals tutorials](https://editingvisuals.com/blogs/tutorials) | Dec 2026 | Impact warp, shockwave, chrome warp, heavy flicker, radial CRT, low resolution, CCTV night, horizontal sparkle, motion trails |
| [Olaf Motion: reels transitions](https://olafmotion.com/explore/reels-transitions-after-effects/) | late 2026 | Zoom, whip, glitch, shake and light leak carry most reels, 6 to 12 frames, often with a one or two frame flash |
| [Onset Engine: phonk edits](https://onsetengine.com/guides/make-phonk-drift-edits/) | Jul 2026 | 4 to 6% zoom on kicks, thin colour split on snares, one-frame flash on drops, cold and drained grade |
| [Digiaura: VFX for reels](https://digiaura.co.in/blog/best-vfx-effects-instagram-reels-2026/) | Nov 2026 | Text behind the subject, kinetic type, seamless transitions, speed ramps, particles, 3D products, film grades |
| [Adobe Premiere transitions](https://helpx.adobe.com/premiere/desktop/add-video-effects/types-of-effects/transitions.html) | 2026 | Glass, liquid, grunge, kaleidoscope and light transitions as standard families |

Several of these sites sell templates or publish search-driven lists, so counts and rankings are treated as hints. Where two or more independent sources name an effect, it ranks higher in the app.

## What was built from it

| Trend | Presets |
|---|---|
| Beat-locked shake | Bass Jolt, Bass Jolt Cut, Shake Smear |
| Impact warp and distorted zooms | Impact Warp, Insane Warp, Warped Zoom, Shockwave, Chrome Warp |
| Exposure flicker | Heavy Flicker, Emo Flicker, Flicker Cut, Flicker Burst on Beat |
| Screens and low resolution | Radial CRT, CRT Close-Up, Low Res, Low Res Mono, CCTV Night Shot |
| Phonk and car edits | Kick Zoom, Snare Split, Flash on Drop, Drift Smoke, Phonk Cold, 808 Bass, Phonk Master |
| Mono to colour | Colour on the Drop, Colour Spreads Out |
| Reveals and glow-ups | Glow Up, Glitch Reveal, Sharpen Reveal, Reveal Ramp |
| Festivals and weddings | Diwali Sparkle, Holi Colour Burst, Marigold Shower, Wedding Petals, Fireworks, Birthday Pop |
| Glass and liquid | Glass Panels, Ribbed Glass Pass, Crystal Ball, Liquid Chrome |
| Paper, print and collage | Crumpled Paper, Riso Print, Paper Cut-Out, Photo Drop, Paper Strips |

## Named in the research but not built

Text behind a person, sticker outlines, background swaps, face zoom and AI morphs all need a model that finds the person in each frame. ClickForge does not have one yet. The outline effects follow every edge in the picture, not only the subject.
