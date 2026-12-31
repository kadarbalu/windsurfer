#!/bin/sh
# PROTOTYPE: makes both models side by side. Usage: make.sh <python with bpy> <Male.glb> <skin.png> <work folder>
set -e
here=$(cd "$(dirname "$0")" && pwd)
one() { cd "$4" && "$1" "$here/dress.py" "$2" "$3" "$4/$2.glb" >"$2.log" 2>&1 && sh "$here/shrink.sh" "$2.glb" "$here/models/$2.glb" >>"$2.log" 2>&1; }
one "$1" quaternius "$2" "$4" & a=$!
one "$1" makehuman "$3" "$4" & b=$!
wait $a; wait $b
