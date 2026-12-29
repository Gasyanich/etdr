#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
PATH="$PWD/build/tools:$PATH"
export PATH
# Консольный анализатор не содержит Roblox API. Проверяем типы чистого ядра и тестов.
luau-analyze src/shared tests/*.luau tools/crystalDepths.luau
# Исходники и сохранённая модель карты должны совпадать.
luau tools/crystalDepths.luau | cmp - scene/Maps/CrystalDepths.model.json
find src -type f -name '*.luau' -exec luau-compile --null {} + >/dev/null
for suite in tests/*.luau; do
    luau "$suite"
done
