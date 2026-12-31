#!/bin/sh
# art/make.sh <model>: builds a model in Blender, packs it and puts it in public/models.
# Needs Python 3 with Blender's own module: pip install bpy numpy (about 1 GB).
set -e
cd "$(dirname "$0")"
mkdir -p out
python=${PYTHON:-python3}
npx esbuild tank-source.ts --bundle --platform=node --log-level=error | node > out/mark-iv.json
npx esbuild hand-source.ts --bundle --platform=node --log-level=error | node > out/hands.json
"$python" build.py "$1" "out/$1.glb"
if grep -q "^def write" "$1.py"; then cp "out/$1.glb" ../public/models/; else "$python" pack.py "out/$1.glb" "../public/models/$1.glb"; fi
