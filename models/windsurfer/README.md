# The windsurfer's body

`windsurfer.glb` is a human model with a skeleton, dressed in a shirt, shorts and a harness. [ADR 0001](../../docs/adr/0001-downloaded-model-for-the-windsurfer.md) says why it is not generated in code like everything else. The cap, hair, sunglasses and eyes are, in `src/view/cap.ts`, `hair.ts` and `sunglasses.ts`. They are made to fit this model's head.

## Licence and source

The model may be used, changed and published freely. Everything in it was released as [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) by MakeHuman's copyright holders: Data Collection AB, Joel Palmius and Jonas Hauquier. This was checked on 2026-12-31, for everything but the shapes in the files that were actually downloaded:

| What | From | Where it says CC0 |
| --- | --- | --- |
| The body | [MPFB](https://extensions.blender.org/add-ons/mpfb/) 2.0.18, MakeHuman for Blender | at the top of `data/3dobjs/base.obj` |
| The shapes that give it its build | the same, `data/targets` | in part C of [MPFB's LICENSE.md](https://github.com/makehumancommunity/mpfb2/blob/master/LICENSE.md), because the files themselves say nothing |
| The skeleton's hold on the skin | the same, the `game_engine` rig | in `data/rigs/standard/weights.game_engine.json` |
| The skin's picture | [MakeHuman system assets](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html), `skins/young_caucasian_male` | at the top of its `.mhmat` file |

MPFB itself is a program under the GPL. It is not part of this repository, and part D of its LICENSE.md makes no claim on the characters made with it, by script or by hand. The clothes were made from the body by `make.py`.

## Making it anew

`make.py` creates the body with MPFB, thins it to 45% of its triangles, dresses it and removes the skin that the clothes hide. `make.sh` runs it and packs the result into fewer bytes. The game sets all colours apart from the skin's picture.

It needs a Python with Blender's module `bpy` (5.3 was used), MPFB installed as a Blender extension, and Node.js. `BLENDER_USER_EXTENSIONS` tells `bpy` where the extensions are, if they aren't in the usual place.

```
sh make.sh <python with bpy> <young_lightskinned_male_diffuse.png>
```
