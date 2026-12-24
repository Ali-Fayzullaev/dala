#!/bin/sh
# Пересобрать всех животных: sh scripts/animals.sh [имена]. Исходники лежат в assets-src/models, ссылки в CREDITS.md
B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"
R=$(cd "$(dirname "$0")/.." && pwd -W)
mkdir -p "$R/public/models"
for n in ${@:-horse cow hare eagle}; do
  "$B" --background --python "$R/scripts/blender/animals.py" -- $n "$R/assets-src/models/$n.glb" "$R/public/models/$n.vat" 2>&1 | grep -E "ИТОГ|Error|line" &
done
wait
