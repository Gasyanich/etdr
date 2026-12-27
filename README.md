# ETDR

Одиночная Roblox Tower Defense о взаимодействии стихий. Сейчас есть каркас проекта и статическая Зелёная долина. Камера, башни, враги и волны ещё не реализованы.

[Первый плейтест](specs/first-playtest.md) — пройти [Зелёную долину](specs/green-valley.md) с водой, льдом и огнём. В MVP к этим трём стихиям добавляются молния и воздух.

[Промпт для нового чата](docs/playtest/start.md) · [План из десяти этапов](docs/playtest/plan.md) · [Журнал проверок](docs/playtest/run.md) · [Бюджет Meshy](docs/playtest/meshy.md)

[Замысел](docs/vision.md) · [Волны и скорость](specs/waves.md) · [Противники](specs/enemies.md) · [Размещение на телефоне](specs/placement.md) · [Стихии](specs/elements.md) · [Вода и лёд](specs/water-ice.md) · [Экономика матча](specs/match-economy.md) · [Улучшения башен](specs/tower-upgrades.md) · [Инструкции агентам](AGENTS.md)

## Локальная сборка

В корне проекта с установленным Rokit выполни при первом запуске `rokit install`. Версия Rojo закреплена в `rokit.toml`.

```sh
mkdir -p build
rojo build -o build/etdr.rbxlx
```

Открой полученный файл в отдельном окне Roblox Studio. В Explorer проверь `Workspace/Maps/GreenValley`. Вход с красными стрелками слева, мост над речкой в центре, ворота с синими крышами справа. Тестовая сцена ReactionLab сохранена отдельно в `ServerStorage/Maps`. Автозагрузка персонажа отключена. Для проверки сцены пока достаточно режима Edit.

## Что хранится в Git

| Исходник | Назначение |
| --- | --- |
| `default.project.json` | Дерево сервисов и свойства проекта |
| `scene/Maps/` | Игровая карта в Workspace/Maps, тестовая в ServerStorage/Maps |
| `src/server/` | Правила матча в ServerScriptService/Server |
| `src/shared/` | Общие модули в ReplicatedStorage/Shared |
| `src/client/` | Камера, ввод и визуальные эффекты в StarterPlayerScripts/Client |
| `specs/` | Сценарии приёмки, гипотезы и результаты проб |

## Как сохранить изменения сцены

Для Зелёной долины используй [генератор карты](specs/green-valley.md#модель-для-первой-пробы). Правь геометрию тестовой карты в `scene/Maps/ReactionLab.model.json`. Если заменяешь тестовую карту экспортом из Studio, сохрани модель как `scene/Maps/ReactionLab.rbxmx` или `scene/Maps/ReactionLab.rbxm`. В `default.project.json` укажи новый путь в `tree.ServerStorage.Maps.ReactionLab.$path` и оставь в каталоге один исходник модели. Убедись, что повторная сборка воспроизводит правку.

Перед массовым переносом сохрани отредактированную копию под другим именем, например `build/edited.rbxlx`. Посмотри, какие файлы затронет обратная синхронизация, командой `rojo syncback --input build/edited.rbxlx --dry-run --list`. Проверь список до применения изменений. Сборка перезаписывает `build/etdr.rbxlx`.

Для быстрой синхронизации через плагин Rojo используй `rojo serve` только с локальной копией ETDR. В конфигурации разрешён ID 0, который не отличает друг от друга несохранённые в облаке проекты. Перед подключением сверяй имя файла. Для некоторых свойств, включая данные Terrain и ссылки на меши, проверяй полную сборку. Подробнее в документации Rojo о [настройке проекта](https://rojo.space/docs/v7/project-format/) и [синхронизации](https://rojo.space/docs/v7/sync-details/).
