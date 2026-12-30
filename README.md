# Uninvited

A point and click mystery set in Marrowby House, October 1936. Built with Three.js. No build step.

**Playing it?** Don't read `js/world.js` or browse `assets/`. Both are full of spoilers.

## Run locally
```
python3 -m http.server 8000
```
Then open http://localhost:8000. It must be served over HTTP, not opened as a file.

## Publish
Every push to `main` deploys to GitHub Pages through `.github/workflows/pages.yml` (Settings > Pages > Source: GitHub Actions).

## Controls
| | |
|---|---|
| Click | Walk, look, take, use |
| Double click a doorway | Go straight through |
| Click an item, then the scene | Use the item |
| Click an item twice | Examine it |
| Hold Space, or Look | Show what can be clicked |
| L / Esc | Ledger / menu |

Progress saves automatically in the browser.

## Code
- `js/engine.js` renderer: depth parallax, lighting, weather, character rig
- `js/audio.js` music and sound effects. Effects named in `assets/sfx/manifest.json` play from file; all others are synthesised
- `js/puzzles.js` close-up puzzles
- `js/world.js` rooms, story, hints (spoilers)
- `js/main.js` input, interface, saves

Art and music were generated with Google Gemini, sound effects with ElevenLabs. Three.js is MIT licensed (`vendor/THREE-LICENSE`). Fonts are IM Fell English and Cormorant Garamond (SIL Open Font License).
