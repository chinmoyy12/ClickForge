# Release checklist

- [ ] Raise `version` in `package.json`
- [ ] `npm run typecheck` and `npm test`
- [ ] `npm run test:media`, `test:presets`, `test:exports`, `test:ui`, then `npm run report`. No FAIL lines
- [ ] `npm run vendor` and `npm run dist:win`
- [ ] Install on a clean Windows 10 PC and a clean Windows 11 PC, for one user and for all users
- [ ] Open a project by double-clicking a `.cforge` file
- [ ] Import phone footage with variable frame rate, edit, play with sound, export at 1080x1920, and watch the file
- [ ] Try each hardware encoder on matching hardware
- [ ] Measure 1080p preview with three effects on a mid-range graphics card
- [ ] Uninstall, and check that projects are untouched
- [ ] Sign the installer, scan it, and record its SHA-256
- [ ] Check `THIRD_PARTY.md`, the font licences, and that the FFmpeg source link matches the shipped build
