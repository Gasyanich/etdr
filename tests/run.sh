#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
PATH="$PWD/build/tools:$PATH"
export PATH
# Консольный анализатор не содержит Roblox API. Проверяем типы чистого ядра и тестов.
luau-analyze src/shared tests/*.luau tools/greenValley.luau
# Исходники и сохранённая модель карты должны совпадать.
luau tools/greenValley.luau | cmp - scene/Maps/GreenValley.model.json
find src -type f -name '*.luau' -exec luau-compile --null {} + >/dev/null
for suite in tests/*.luau; do
    luau "$suite"
done
