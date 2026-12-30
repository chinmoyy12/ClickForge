/** Version 1.1 looks and speed curves from the trend research. */
import type { COLOR } from './color'; import type { SPEED } from './speed';
export const MORE_COLOR: typeof COLOR = {
  Trending: [
    ['Phonk Cold', 'Drained colour, hard contrast, cold shadows', 'phonk cold car contrast', { contrast: 0.55, sat: -0.5, temp: -0.28, exposure: -0.08 }],
    ['Night Red', 'Crushed blacks with only the reds alive', 'night red black car drift', { contrast: 0.6, exposure: -0.22, sat: -0.1, temp: 0.12, tint: 0.22 }],
    ['Clean Bright', 'Airy, true colours for food and products', 'clean bright airy product food', { exposure: 0.24, contrast: 0.08, highlights: -0.25, sat: 0.14 }],
    ['Soft Matte', 'Lifted blacks and gentle colour', 'matte soft fade calm', { fade: 0.18, contrast: -0.05, sat: -0.16, temp: 0.08 }],
    ['Golden Skin', 'Warm skin and creamy highlights', 'golden warm skin portrait wedding', { temp: 0.32, exposure: 0.1, highlights: -0.2, sat: 0.1, fade: 0.05 }],
    ['Crushed Mono', 'Black and white with deep blacks', 'mono black white crushed street', { mono: 1, contrast: 0.7, exposure: -0.05 }],
  ],
};
export const MORE_SPEED: typeof SPEED = {
  Trending: [
    ['Rush Float Rush', 'Rushes in, floats on the moment, rushes out', 'fast slow velocity trending', [[0, 2.6, 'expoInOut'], [0.32, 0.35, 'linear'], [0.66, 0.35, 'expoInOut'], [1, 2.6]], { retime: 'blend' }],
    ['Reveal Ramp', 'Slow approach, then a burst', 'reveal ramp drop car', [[0, 0.5, 'in'], [0.62, 0.45, 'expoInOut'], [0.78, 3.4, 'out'], [1, 1.4]], { retime: 'blend' }],
    ['Flashback Freeze', 'Plays, stops dead for a moment, then goes on', 'freeze flashback pause', [[0, 1, 'hold'], [0.4, 0, 'hold'], [0.68, 1, 'linear'], [1, 1]]],
    ['Rewind Burst', 'Plays, runs back, then races forward', 'rewind reverse replay', [[0, 1.2, 'inOut'], [0.35, -1.6, 'inOut'], [0.6, 2.4, 'inOut'], [1, 1]], { retime: 'blend' }],
  ],
};
