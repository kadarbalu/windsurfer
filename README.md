# Windsurfer

A relaxed 3D browser game about windsurfing around a stylised Mediterranean island.

The spec and the tickets are in this repository's issues, and [GLOSSARY.md](GLOSSARY.md) defines the words they use. What a later round could improve is in [docs/next-round.md](docs/next-round.md).

## Working on it

```
npm install
npm run dev            # play it locally
npm test               # sailing behaviour, through the cruise simulation
npm run typecheck
npm run check:browser  # builds the page and plays it in a real browser
```

The browser check needs Chromium once: `npx playwright install chromium`.

`npm run build` writes the whole game to one file, `dist/index.html`.

Once GitHub Pages is on (Settings, Pages, source "GitHub Actions"), every change to `main` that passes the type check and tests is published there.

The cruise simulation decides everything about sailing and knows nothing about graphics or keys. The view and the sound only read its state. The simulation and the view use the same island definition, so the shore the player sees is the shore that stops the rig. In the same way they use the same waves for the swell, so the rig rides the water the player sees.

Everything is generated in code except the windsurfer's body, a CC0 model whose source and licence are in [models/windsurfer](models/windsurfer/README.md).
