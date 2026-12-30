# Presets

## Add one to the library

1. Open the matching file in `tools/recipes/` and add a line. A video effect is a name, a description, search tags and a list of steps:

```ts
['Neon Rain', 'Rain with glowing edges', 'rain neon night', [
  ['particles', { type: 4, amount: 1.1 }],
  ['edges', { amount: 1.2, dim: 0.4, color: '#40e0ff' }],
]],
```

2. Run `npm run presets`. It checks names, parameters and ranges, and rejects duplicates.
3. Run `npm run thumbs`, then `sh tests/run.sh tests/presets.ts 0 1 neon-rain`.

Parameters can move. `S([0, 1, 'expoOut'], [0.3, 1.15])` sets keyframes in seconds; `C([0, 1], [1, 1.12])` uses fractions of the clip.

Effects and their parameters are defined in `src/gl/fx.ts`, transitions in `src/gl/transitions.ts`, audio nodes in `src/audio/dsp.ts`, synthesised sounds in `src/audio/sfx.ts`.

## Share a pack

A pack is JSON with the extension `.cfpack`: `{ "format": "clickforge-presets", "version": 1, "presets": [...] }`. Import it from the Saved section. Your own presets export from the same place.

## Fields

| Field | Meaning |
|---|---|
| `id`, `v`, `name`, `desc`, `tags` | Identity, version and search |
| `cat`, `fam` | Category and family |
| `media` | Clip kinds it fits; `cut` for transitions |
| `dur` | Default seconds, 0 for the whole clip |
| `uses` | Shader or audio nodes |
| `params` | Adjustable values with min, max and default |
| `thumb` | Tile in the thumbnail sheet |
| `fx`, `tr`, `text`, `speed`, `audio` | The preset itself |
| `trend` | Rank and reason, for the Trending section |

Files that fail validation are skipped with a message; they cannot stop the app from starting.
