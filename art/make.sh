#!/bin/sh
# art/make.sh <model>: builds a model in Blender, packs it and puts it in public/models.
# Needs Python 3 with Blender's own module: pip install bpy numpy (about 1 GB).
set -e
cd "$(dirname "$0")"
mkdir -p out
python=${PYTHON:-python3}
bundle() { npx esbuild "$1" --bundle --platform=node --log-level=error | node; }
if [ "$1" = mark_iv_wreck ]; then bundle tank-source.ts > out/mark-iv.json; fi
# What the game's own code says about it, for its script to read.
if [ -f "$1-source.ts" ]; then bundle "$1-source.ts" > "out/$1.json"; fi
"$python" build.py "$1" "out/$1.glb"
# "BITS = 16" in the script: how finely its places are kept (12 unless it says so).
"$python" pack.py "out/$1.glb" "../public/models/$1.glb" $(sed -n 's/^BITS = //p' "$1.py")
