# A downloaded model for the windsurfer

The spec said that everything is generated in code, with no downloaded models. We make one exception: the windsurfer's body is a downloaded human model with a skeleton, because natural anatomy and joints are hard to reach in code. The island, rig, wildlife and sounds are still generated.

## Considered options

- **One continuous body generated in code**: keeps the rule and adds no download, but the anatomy would be weaker.
- **A Mixamo character**: ruled out, because its raw files apparently may not be redistributed and this repository is public.

## Consequences

- The model's licence has to allow publishing the file itself, as CC0 does. It is checked on the actual download before the file enters the repository.
- The game stays one HTML file, so the model is built into it and may add at most about 3 MB.
- The model still wears the colours of the chosen sail, and is posed by the game to hold the boom, tack and gybe.
