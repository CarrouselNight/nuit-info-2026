#!/bin/sh
# usage: optimize.sh name texsize
npx gltf-transform optimize raw/$1.glb public/models/$1.glb --compress meshopt --texture-compress webp --texture-size $2 > /dev/null 2>&1
ls -la public/models/$1.glb | awk '{print $5/1048576 " MB " $9}'
