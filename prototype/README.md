# Prototype: two windsurfer models (#36)

Throwaway, not to be merged. It asks which body looks best while sailing: today's, Quaternius or MakeHuman.

Play it with `npm run dev`. The bar at the bottom or the keys 1, 2 and 3 switch between them, as does `?model=today`, `quaternius` or `makehuman`.

In every picture, from left to right: today's windsurfer, Quaternius, MakeHuman. The rows are:

- `pictures/sailing.jpg`: the sailing camera, by day and at sunset
- `pictures/close.jpg`: up close, by day and at sunset
- `pictures/front.jpg`: from the front, and the head
- `pictures/tack.jpg`: three moments of one tack

## Cost

| | Triangles, with cap and glasses | Model file | Added to the page |
|---|---|---|---|
| Today | 18,288 | none | none |
| Quaternius | 16,124 | 438 kB | about 0.67 MB |
| MakeHuman | 18,332 | 395 kB | about 0.61 MB |

The page is 0.69 MB without a model. About 0.09 MB of each addition is code that loads and poses a model.
The Quaternius file includes a second texture for fine relief, which MakeHuman's skin doesn't have.
The MakeHuman body was thinned to 45% of its triangles.

## Licences

Both allow publishing the file in a public repository.

- **Quaternius Universal Base Characters, Standard**, from quaternius.itch.io. `License_Standard.txt` in the download says CC0 1.0. A copy is in `models/`.
- **MPFB 2.0.18**, from extensions.blender.org. The program is GPL, but the body file says it was released as CC0, and MPFB's LICENSE.md says the same of all its assets and makes no claim on exported characters.
- **MakeHuman system assets**, from files.makehumancommunity.org, for the skin. The skin's own file says CC0.

## Shortcuts

- Both are the male body, dressed by the same script (`dress.py`) and posed by the same code (`src/view/prototypeModels.ts`).
- The poses are only roughly tuned. In a tack a hand can hang in the air beside the mast.
- The shirts don't ripple, and there are no eyes behind the sunglasses.
