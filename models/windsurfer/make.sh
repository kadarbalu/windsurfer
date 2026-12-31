#!/bin/sh
# Makes windsurfer.glb anew. Usage: make.sh <python that has bpy> <skin.png>. See README.md for what this needs.
set -e
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -r "$work"' EXIT
"$1" "$here/make.py" "$2" "$work/made.glb"
# In fewer bytes.
npx --yes @gltf-transform/cli@4 webp "$work/made.glb" "$work/webp.glb" --quality 82
npx --yes @gltf-transform/cli@4 quantize "$work/webp.glb" "$here/windsurfer.glb"
