#!/bin/sh
# PROTOTYPE: stores a dressed model in fewer bytes. Usage: shrink.sh in.glb out.glb
set -e
npx --yes @gltf-transform/cli@4 webp "$1" "$2.tmp.glb" --quality 82
npx --yes @gltf-transform/cli@4 quantize "$2.tmp.glb" "$2"
rm "$2.tmp.glb"
