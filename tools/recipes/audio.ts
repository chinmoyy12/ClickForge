import type { Preset } from '../../src/core/types';
type A = NonNullable<Preset['audio']>;
type R = [name: string, desc: string, tags: string, a: A];
const c = (...l: [string, Record<string, number>][]): A => ({ chain: l.map(([node, p]) => ({ node, p })) });
export const AUDIO: Record<string, R[]> = {
  'Voice and clean-up': [
    ['Voice Clarity', 'Cuts rumble, lifts presence, evens the level', 'voice clear dialogue vlog', c(['hp', { freq: 85 }], ['peak', { freq: 280, gain: -3, q: 1.1 }], ['peak', { freq: 3400, gain: 4, q: 0.9 }], ['comp', { thresh: -22, ratio: 3, makeup: 4 }])],
    ['Podcast Voice', 'Warm, close and even', 'podcast voice warm radio', c(['hp', { freq: 75 }], ['low', { freq: 140, gain: 3 }], ['peak', { freq: 4200, gain: 2.5, q: 0.8 }], ['comp', { thresh: -24, ratio: 4, attack: 5, makeup: 6 }], ['deess', { amount: 0.6 }], ['norm', { target: -16 }])],
    ['Voiceover Bright', 'Airy top end for narration', 'voiceover bright narration', c(['hp', { freq: 95 }], ['high', { freq: 8500, gain: 4.5 }], ['comp', { thresh: -20, ratio: 3.5, makeup: 4 }], ['deess', { amount: 0.75, freq: 6800 }])],
    ['Noise Reduction', 'Removes steady hiss, fan and hum', 'denoise noise hiss fan', c(['denoise', { amount: 0.75 }])],
    ['Noise Reduction Strong', 'Heavier clean-up for bad rooms', 'denoise noise strong', c(['hp', { freq: 110 }], ['denoise', { amount: 1, smooth: 0.8 }], ['gate', { thresh: -48, range: 14 }])],
    ['Noise Gate', 'Silences gaps between words', 'gate silence breaths', c(['gate', {}])],
    ['De-Esser', 'Softens sharp S sounds', 'deess sibilance', c(['deess', { amount: 0.85 }])],
    ['Wind and Rumble Cut', 'Outdoor low-end removal', 'wind rumble outdoor', c(['hp', { freq: 160 }], ['peak', { freq: 220, gain: -4 }], ['denoise', { amount: 0.45 }])],
    ['Vocal Remover', 'Lowers centred vocals in stereo music', 'karaoke vocal remove', c(['vocalcut', {}])],
  ],
  'Level and dynamics': [
    ['Normalise for Reels', 'Matches -14 LUFS with safe peaks', 'loudness normalize lufs', c(['norm', { target: -14 }])],
    ['Broadcast Level', 'Matches -23 LUFS', 'loudness broadcast ebu', c(['norm', { target: -23 }])],
    ['Loud and Proud', 'Dense, limited and loud', 'loud limiter hype', c(['comp', { thresh: -20, ratio: 4, makeup: 5 }], ['limit', { drive: 6 }], ['norm', { target: -9 }])],
    ['Gentle Compressor', 'Light level control', 'compressor smooth', c(['comp', { thresh: -18, ratio: 2, attack: 20, release: 200, makeup: 2 }])],
    ['Punch', 'Slow attack lets hits through', 'compressor punch drums', c(['comp', { thresh: -26, ratio: 5, attack: 35, release: 90, makeup: 6 }], ['peak', { freq: 90, gain: 3 }])],
    ['Sidechain Pump', 'Music breathes at 120 BPM', 'pump sidechain edm', c(['pump', {}])],
    ['Auto Duck Music', 'Lowers this track 12 dB when other audio plays', 'ducking duck music voice', { duck: 12 }],
  ],
  Fades: [
    ['Fade In', 'One-second fade up', 'fade in start', { fade: { in: 1 } }],
    ['Fade Out', 'Two-second fade down', 'fade out end', { fade: { out: 2 } }],
    ['Fade Both', 'Half-second at each end', 'fade in out smooth', { fade: { in: 0.5, out: 0.5 } }],
    ['Slow Swell', 'Rises across the first half', 'swell rise cinematic', { gain: [[0, -36, 'out'], [0.5, 0]] }],
    ['Dip in the Middle', 'Drops for a line of speech, then returns', 'dip duck middle', { gain: [[0, 0], [0.3, 0, 'inOut'], [0.38, -16], [0.62, -16, 'inOut'], [0.7, 0]] }],
  ],
  'Space and echo': [
    ['Small Room', 'Tight, natural space', 'reverb room small', c(['reverb', { size: 0.15, decay: 0.45, mix: 0.3, damp: 0.5 }])],
    ['Concert Hall', 'Long, wide tail', 'reverb hall big', c(['reverb', { size: 0.85, decay: 3.4, mix: 0.45, pre: 0.03 }])],
    ['Cathedral', 'Huge, slow wash', 'reverb church huge', c(['reverb', { size: 1, decay: 6.5, mix: 0.65, damp: 0.2, pre: 0.05, width: 1.4 }])],
    ['Echo', 'Repeats that fade away', 'echo repeat delay', c(['delay', { time: 0.32, fb: 0.5, mix: 0.45 }])],
    ['Slapback', 'One quick repeat', 'slapback delay rockabilly', c(['delay', { time: 0.095, fb: 0.08, mix: 0.55 }])],
    ['Ping-Pong Delay', 'Repeats bounce left and right', 'pingpong delay stereo', c(['delay', { time: 0.25, fb: 0.55, mix: 0.6, ping: 1 }])],
    ['Dream Wash', 'Soft chorus and long reverb', 'dreamy ambient wash', c(['chorus', { rate: 0.4, depth: 7 }], ['reverb', { size: 0.8, decay: 4, mix: 0.5 }], ['lp', { freq: 7500 }])],
    ['Wide Stereo', 'Opens the sides, keeps bass centred', 'stereo wide', c(['wide', { amount: 1.9 }])],
  ],
  'Tone and character': [
    ['Bass Boost', 'Deep, controlled lows', 'bass boost low', c(['low', { freq: 95, gain: 8 }], ['limit', { drive: 0 }])],
    ['Sub Drop Bass', 'Adds an octave below', 'sub bass octave', c(['sub', { amount: 0.8 }], ['limit', { drive: 0 }])],
    ['Lo-Fi', 'Dusty tape and soft highs', 'lofi chill vinyl', c(['lp', { freq: 4200 }], ['wow', { depth: 0.45 }], ['crush', { bits: 10, rate: 16000 }], ['dust', { amount: 0.5, hiss: 0.3 }])],
    ['Vinyl', 'Crackle and slow wobble', 'vinyl record crackle', c(['hp', { freq: 60 }], ['wow', { depth: 0.25, rate: 0.55 }], ['dust', { amount: 0.8, hiss: 0.15 }], ['high', { freq: 7000, gain: -5 }])],
    ['Radio', 'Small speaker with edge', 'radio am speaker', c(['hp', { freq: 380 }], ['lp', { freq: 4200 }], ['drive', { amount: 0.35 }], ['comp', { thresh: -28, ratio: 6, makeup: 6 }], ['mono', {}])],
    ['Telephone', 'Narrow phone line', 'phone call telephone', c(['hp', { freq: 480 }], ['lp', { freq: 3000 }], ['crush', { bits: 9, rate: 8000 }], ['mono', {}])],
    ['Megaphone', 'Harsh horn speaker', 'megaphone horn announcement', c(['bp', { freq: 1500, q: 1.1 }], ['drive', { amount: 0.75, tone: 5000 }], ['delay', { time: 0.07, fb: 0.15, mix: 0.25 }])],
    ['Underwater', 'Muffled and drifting', 'underwater muffled', c(['lp', { freq: 480 }], ['wow', { depth: 0.6, rate: 0.5 }], ['reverb', { size: 0.6, decay: 2, mix: 0.3 }])],
    ['Next Room', 'Music heard through a wall', 'muffled wall party', c(['lp', { freq: 320 }], ['reverb', { size: 0.35, decay: 0.8, mix: 0.25 }], ['gain', { gain: -3 }])],
    ['Distortion', 'Thick, saturated drive', 'distortion fuzz grit', c(['drive', { amount: 0.8 }])],
    ['8-Bit', 'Crushed game-console sound', '8bit bitcrush game', c(['crush', { bits: 4, rate: 5500 }])],
    ['Filter Build', 'Opens from dark to bright', 'filter sweep build edm', c(['sweep', {}])],
  ],
  'Voice changers': [
    ['Pitch Up', 'Five semitones higher', 'pitch up high', c(['pitch', { semi: 5 }])],
    ['Pitch Down', 'Four semitones lower', 'pitch down low', c(['pitch', { semi: -4 }])],
    ['Chipmunk', 'Tiny, squeaky voice', 'chipmunk high funny', c(['pitch', { semi: 11 }], ['high', { freq: 6000, gain: 2 }])],
    ['Deep Voice', 'Big, slow giant', 'deep voice monster', c(['pitch', { semi: -8 }], ['low', { freq: 130, gain: 4 }])],
    ['Robot', 'Flat, buzzing machine', 'robot machine', c(['robot', {}])],
    ['Whisper', 'Breath with no tone', 'whisper ghost breath', c(['whisper', {}])],
    ['Demon', 'Layered low harmonies in a dark space', 'demon horror dark', c(['octave', { semi: -12, level: 0.8 }], ['pitch', { semi: -5 }], ['drive', { amount: 0.3 }], ['reverb', { size: 0.7, decay: 2.5, mix: 0.3 }])],
    ['Reverse', 'Plays backwards', 'reverse backwards', c(['reverse', {}])],
    ['Stutter', 'Chops into rapid repeats', 'stutter glitch repeat', c(['stutter', {}])],
    ['Tape Stop', 'Slows to a halt at the end', 'tape stop slow end', c(['tapestop', {}])],
  ],
  'Sound effects': (() => {
    const s = (type: string, p: Record<string, number>): A => ({ sfx: { type, p } });
    return [
      ['Whoosh', 'Airy pass for whip pans', 'whoosh air transition sfx', s('whoosh', { dur: 0.6 })], ['Deep Whoosh', 'Heavier, slower pass', 'whoosh deep slow sfx', s('whoosh', { dur: 1.1, pitch: 0.5, bright: 0.25, tail: 0.4 })], ['Swoosh', 'Thin, quick swipe', 'swoosh swipe text sfx', s('swoosh', { dur: 0.35, tail: 0.1 })],
      ['Riser', 'Three-second build', 'riser build tension sfx', s('riser', { dur: 3 })], ['Downer', 'Falling tension release', 'downer fall sfx', s('downer', { dur: 1.8 })], ['Impact', 'Hard hit with weight', 'impact hit boom sfx', s('impact', { dur: 1.4, tail: 0.35 })], ['Cinematic Boom', 'Long low rumble', 'boom trailer cinematic sfx', s('boom', { dur: 3, tail: 0.6 })],
      ['Sub Drop', 'Bass falls away', 'sub drop bass sfx', s('subdrop', { dur: 1.6, tail: 0 })], ['Click', 'Clean interface click', 'click button ui sfx', s('click', { dur: 0.08, tail: 0 })], ['Camera Shutter', 'SLR shutter', 'camera shutter photo sfx', s('shutter', { dur: 0.25, tail: 0.05 })], ['Pop', 'Cartoon pop for text', 'pop bubble text sfx', s('pop', { dur: 0.18, tail: 0 })],
      ['Glitch Burst', 'Digital stutter noise', 'glitch digital sfx', s('glitch', { dur: 0.5, tail: 0 })], ['Ding', 'Bright bell', 'ding bell correct sfx', s('ding', { dur: 1.4, tail: 0.15 })], ['Sparkle', 'Magic shimmer', 'sparkle magic shine sfx', s('sparkle', { dur: 1.3, tail: 0.35 })], ['Keyboard Key', 'Single key press', 'key typing keyboard sfx', s('key', { dur: 0.12, tail: 0 })],
      ['Heartbeat', 'Slow double thump', 'heartbeat tension sfx', s('heartbeat', { dur: 3.6, tail: 0.1 })], ['Rewind', 'Tape spinning back', 'rewind tape sfx', s('rewind', { dur: 0.9, tail: 0 })],
    ] as R[];
  })(),
};
