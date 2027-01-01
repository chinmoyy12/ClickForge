import type { Ease, Preset } from '../../src/core/types';
import type { Ops } from './kit';
type P = NonNullable<Preset['speed']>;
type R = [name: string, desc: string, tags: string, points: [number, number, Ease?][], o?: { retime?: P['retime']; blur?: number; pitch?: boolean; beat?: P['beat']; fx?: Ops }];
const s: Ease = 'inOut', x: Ease = [0.8, 0, 0.2, 1];
export const SPEED: Record<string, R[]> = {
  Velocity: [
    ['Smooth Velocity', 'Rolls between fast and slow twice', 'velocity edit smooth', [[0, 2.6, s], [0.22, 0.45, s], [0.45, 2.6, s], [0.7, 0.45, s], [1, 2.2]], { retime: 'blend' }],
    ['Velocity Sharp', 'Hard snaps between speeds', 'velocity snap edit', [[0, 3.4, x], [0.2, 0.35, x], [0.45, 3.4, x], [0.68, 0.35, x], [1, 3.2]], { retime: 'blend' }],
    ['Velocity Triple', 'Three quick pulses', 'velocity triple dance', [[0, 3, s], [0.14, 0.5, s], [0.32, 3, s], [0.46, 0.5, s], [0.64, 3, s], [0.8, 0.5, s], [1, 2]], { retime: 'blend' }],
    ['Velocity with Trails', 'Velocity curve plus motion echoes', 'velocity trails glow', [[0, 2.8, s], [0.3, 0.4, s], [0.6, 2.8, s], [0.85, 0.4, s], [1, 1.5]], { retime: 'blend', fx: [['trails', { amount: 0.55, delay: 0.05 }]] }],
    ['Beat Velocity', 'Fast on the beat, slow between, using your beat markers', 'velocity beat sync music', [[0, 3, s], [0.25, 0.5, 'hold'], [0.251, 3, s], [0.5, 0.5, 'hold'], [0.501, 3, s], [0.75, 0.5, 'hold'], [0.751, 3, s], [1, 0.5]], { beat: 'pulse', retime: 'blend' }],
    ['Beat Steps', 'Alternates speed every beat', 'beat steps rhythm sync', [[0, 2, 'hold'], [0.25, 0.5, 'hold'], [0.5, 2, 'hold'], [0.75, 0.5, 'hold'], [1, 0.5]], { beat: 'step' }],
    ['Rhythmic Four', 'Four even pulses', 'rhythm pulse even', [[0, 1.8, s], [0.125, 0.6, s], [0.25, 1.8, s], [0.375, 0.6, s], [0.5, 1.8, s], [0.625, 0.6, s], [0.75, 1.8, s], [0.875, 0.6, s], [1, 1.8]]],
  ],
  Ramps: [
    ['Hero Ramp', 'Normal, burst, then slow on the hero moment', 'hero ramp reveal', [[0, 1, s], [0.18, 4, x], [0.42, 0.3, 'linear'], [0.82, 0.3, s], [1, 1]], { retime: 'blend' }],
    ['Montage Ramp', 'Quick through the middle for travel cuts', 'montage travel ramp', [[0, 1, s], [0.35, 5, 'linear'], [0.65, 5, s], [1, 1]], { retime: 'blend' }],
    ['Slow-Fast-Slow', 'Rush between two slow moments', 'slow fast slow', [[0, 0.4, x], [0.5, 4, x], [1, 0.4]], { retime: 'blend' }],
    ['Fast-Slow-Fast', 'Lingers in the middle', 'fast slow fast', [[0, 3.5, x], [0.5, 0.3, x], [1, 3.5]], { retime: 'blend' }],
    ['Fast to Slow', 'Starts at speed, lands softly', 'fast to slow land', [[0, 4, 'expoOut'], [1, 0.4]], { retime: 'blend' }],
    ['Slow to Fast', 'Builds into the next cut', 'slow to fast build', [[0, 0.4, 'expoIn'], [1, 4.5]], { retime: 'blend' }],
    ['Snap 0.5 to 2', 'Half speed for a moment, then double', 'snap hook ramp', [[0, 0.5, 'hold'], [0.4, 0.5, x], [0.5, 2, 'linear'], [1, 2]]],
    ['Impact Ramp', 'Near freeze at the hit, then release', 'impact action hit', [[0, 1.6, 'expoIn'], [0.38, 3.2, 'expoOut'], [0.46, 0.12, 'linear'], [0.66, 0.12, s], [1, 1.4]], { retime: 'blend' }],
    ['Sports Ramp', 'Run-up, slow contact, fast follow-through', 'sport ball kick', [[0, 1.4, s], [0.3, 0.25, 'linear'], [0.6, 0.25, x], [0.78, 2.4, s], [1, 1]], { retime: 'blend' }],
    ['Travel Ramp', 'Whips between two views', 'travel whip gimbal', [[0, 0.7, x], [0.42, 6, 'linear'], [0.58, 6, x], [1, 0.7]], { retime: 'blend' }],
    ['Portrait Ramp', 'Gentle swell for people', 'portrait gentle', [[0, 1.3, s], [0.4, 0.5, 'linear'], [0.75, 0.5, s], [1, 1]], { retime: 'blend' }],
    ['Flash Ramp', 'Speed burst with a flash at the peak', 'flash ramp burst', [[0, 0.6, x], [0.5, 5, x], [1, 0.6]], { retime: 'blend', fx: [['flash', { beat: 0, level: { k: [[0, 0], [0.46, 0, 'expoIn'], [0.5, 0.9, 'expoOut'], [0.6, 0]], u: 'c' } }]] }],
    ['Blur Ramp', 'Zoom blur follows the fast part', 'blur ramp zoom', [[0, 0.8, x], [0.5, 5, x], [1, 0.8]], { retime: 'blend', fx: [['zoomBlur', { zoom: { k: [[0.2, 0, 'inOut'], [0.5, 0.55, 'inOut'], [0.8, 0]], u: 'c' }, clear: 0 }]] }],
    ['Entry Rush', 'Quick start, then real time', 'entry fast start', [[0, 5, 'expoOut'], [0.3, 1, 'linear'], [1, 1]]],
    ['Exit Rush', 'Real time, then rushes out', 'exit fast end', [[0, 1, 'linear'], [0.7, 1, 'expoIn'], [1, 5]]],
    ['Double Burst', 'Two short sprints', 'double burst', [[0, 1, x], [0.2, 4, x], [0.36, 0.8, 'linear'], [0.6, 0.8, x], [0.78, 4, x], [1, 0.8]], { retime: 'blend' }],
    ['Acceleration', 'Steady build from 1x to 3x', 'accelerate linear', [[0, 1, 'linear'], [1, 3]]],
    ['Deceleration', 'Steady ease from 3x to 1x', 'decelerate linear', [[0, 3, 'linear'], [1, 1]]],
    ['Staircase', 'Four steps, each faster', 'steps staircase build', [[0, 0.5, 'hold'], [0.25, 1, 'hold'], [0.5, 2, 'hold'], [0.75, 4, 'hold'], [1, 4]]],
  ],
  'Slow motion': [
    ['Smooth Slow 50%', 'Half speed with new in-between frames', 'slow motion half smooth', [[0, 0.5], [1, 0.5]], { retime: 'blend' }],
    ['Slow 25%', 'Quarter speed with new in-between frames', 'slow motion quarter', [[0, 0.25], [1, 0.25]], { retime: 'blend' }],
    ['Cinema 80%', 'Barely slowed, for calm movement', 'cinematic subtle slow', [[0, 0.8], [1, 0.8]], { retime: 'blend' }],
    ['Bullet Time', 'Rushes in, almost stops, rushes out', 'bullet time matrix freeze', [[0, 3, 'expoOut'], [0.25, 0.08, 'linear'], [0.75, 0.08, 'expoIn'], [1, 3]], { retime: 'blend' }],
    ['Slow with Dream Glow', 'Half speed and soft diffusion', 'slow dreamy glow wedding', [[0, 0.5], [1, 0.5]], { retime: 'blend', fx: [['dream', { amount: 0.6, radius: 50 }]] }],
    ['Slow Drift', 'Eases down to 30%', 'slow drift ease', [[0, 1, s], [1, 0.3]], { retime: 'blend' }],
  ],
  'Fast motion': [
    ['Double Speed', 'Constant 2x', 'fast 2x', [[0, 2], [1, 2]]],
    ['Fast Forward 4x', 'Constant 4x with blended frames', 'fast forward 4x', [[0, 4], [1, 4]], { retime: 'blend' }],
    ['Hyperlapse 8x', 'Eight times, smoothed', 'hyperlapse timelapse', [[0, 8], [1, 8]], { retime: 'blend' }],
    ['Fast with Tape Pitch', 'Double speed and the sound rises too', 'fast chipmunk varispeed', [[0, 2, 'linear'], [0.999, 2], [1, 2]], { pitch: false }],
  ],
  'Reverse and freeze': [
    ['Reverse', 'Plays backwards', 'reverse backwards rewind', [[0, -1], [1, -1]]],
    ['Reverse Ramp', 'Fast rewind that slows', 'reverse ramp rewind', [[0, -4, 'expoOut'], [1, -0.6]], { retime: 'blend' }],
    ['Boomerang', 'Forward, then back', 'boomerang loop back', [[0, 1.4, 'hold'], [0.5, -1.4, 'hold'], [1, -1.4]]],
    ['Rewind and Go', 'Plays, rewinds, plays on', 'rewind replay', [[0, 1, 'hold'], [0.4, -3, 'hold'], [0.5, 1, 'hold'], [1, 1]]],
    ['Freeze Middle', 'Holds a frame halfway', 'freeze hold pause', [[0, 1, 'hold'], [0.4, 0, 'hold'], [0.65, 1, 'hold'], [1, 1]]],
    ['Freeze Frame Flash', 'Photo-style hold with a flash', 'freeze photo flash', [[0, 1, 'hold'], [0.5, 0, 'hold'], [0.85, 1, 'hold'], [1, 1]], { fx: [['flash', { beat: 0, level: { k: [[0, 0], [0.499, 0, 'hold'], [0.5, 1, 'expoOut'], [0.62, 0]], u: 'c' } }]] }],
    ['Stutter Freeze', 'Three short holds', 'stutter freeze hold', [[0, 2, 'hold'], [0.2, 0, 'hold'], [0.32, 2, 'hold'], [0.52, 0, 'hold'], [0.64, 2, 'hold'], [0.84, 0, 'hold'], [0.96, 2, 'hold'], [1, 2]]],
  ],
};
