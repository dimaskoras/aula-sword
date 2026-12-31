# Swordry

## 2.0.1

Левый клик по значку в трее открывает окно, правый показывает меню. Чтобы закрыть программу полностью, выберите «Выход». Поведение крестика меняется в настройках.

[2.0.0 для Windows x64. Переход на Tauri, измерения и ограничения](docs/native-2.md)

## 1.7.1

[Подсветка R75 и настройка AULA SC590 Pro](docs/peripherals-171.md)

## 1.7.0

[R75, CIDOO QK75 и мыши IO — режимы подключения и ограничения](docs/peripherals-170.md)

## 1.6.1

[CIDOO QK75 — 2D и 3D, колёсико, подсветка и горячие клавиши](docs/qk75.md)

## 1.5.0

[Swordry Truck Sync, Game Mode и сохранение RGB](docs/truck-sync.md)

[Игровая подсветка S75 Pro по USB](docs/game-lighting.md)

[Карточки устройств, уведомления и предпросмотр подсветки](docs/motion-1.3.1.md)

[Что изменилось и как настроить профили, эквалайзер и обновление](docs/swordry-1.3.md)

Для работы с исходниками используйте только [main](https://github.com/dimaskoras/aula-sword/tree/main). Правила выпуска описаны в [AGENTS.md](AGENTS.md).

В обзоре устройства откройте «Поддержка функций». Для HID++, VIA, G5KB и HERO RGB выберите вкладку протокола и считайте возможности. Экспериментальную запись нужно разрешить отдельно на странице устройства. Для OpenRGB нажмите «Запустить или подключить OpenRGB». Для обращения в поддержку сохраните JSON через диагностику.

Перед обновлением ознакомьтесь с [изменениями](CHANGELOG.md). Запись части параметров AULA04 и аппаратный сброс заблокированы из-за отсутствия восстанавливаемой копии. Каталог включает устройства только с системным управлением.

[Каталог моделей и доступные настройки](docs/model-support.md)

Windows utility for keyboards, mice and headsets. Distributed under GPL-3.0-or-later.

[Download the Windows installer](https://github.com/dimaskoras/aula-sword/releases/latest)

## Подключение

Подключите поддерживаемое устройство через USB или приёмник 2,4 ГГц. Во время установки и запуска приложение по умолчанию закрывает распознанные официальные утилиты AULA и отключает их автозапуск. Изменить это можно в настройках «Контроль ПО». Перед установкой закройте другие программы управления клавиатурой.

В «Обзоре» выберите 2D или 3D. Ctrl добавляет клавиши к выделению. Перетаскивание левой кнопкой красит. Правая кнопка вращает модель, колесо меняет масштаб. Изменения автоматически отправляются на подключённую клавиатуру. Если профиль не совпадает с текущей подсветкой, проверьте его перед редактированием.

На S75 Pro и F75 Max подключите USB и откройте «Экран». На Max включите экспериментальную запись. Выберите GIF, нажмите «Заполнить», перетащите изображение для обрезки или выберите «Вписать». Нажмите «Загрузить на экран» и подтвердите замену. Считать прошлую картинку с клавиатуры нельзя. Проверьте результат на экране.

На S75 Pro боковая полоса имеет пять режимов. Яркость переключается на клавиатуре сочетанием Fn + правый Alt, цвет — Fn + / ?. Произвольный RGB поддерживается для клавиш.

### Колёсико S75 Pro

В разделе «Клавиши → Основной слой» нажмите на колёсико в 2D или 3D. Для нажатия и каждого направления можно оставить штатное действие или выбрать мультимедиа, клавишу, сочетание, мышь либо макрос. Настройка общая для профилей. Для Play/Pause выберите «Нажатие → Мультимедиа → Воспроизведение / пауза».

Обработчик работает в Windows, пока Swordry открыта или свёрнута в трей. Он сопоставляет событие Windows с HID-отчётом подключённой S75 Pro по USB или 2,4 ГГц. Если сопоставить событие не удалось, передаётся обычная команда громкости. Одновременные одинаковые команды от двух устройств могут быть неоднозначны. Конфликтующие привязки в AutoHotkey следует отключить. Настройка не записывается в клавиатуру.

## Build and update

The single installer includes x64, x86 and ARM64 builds and creates a Swordry desktop shortcut. Use Windows x64, Node.js 22 and npm. Run `npm ci`, `npm run typecheck`, `npm test` and `npm run dist`. Output is in `release/`. The keyboard studio shares the vendor layout in `src/shared/models/s75pro.layout.json`. Three.js ships locally. The simulator can be started with `AULA_SIM_ONLY=1`, `AULA_SIM=s75pro` and a temporary `AULA_USER_DATA` folder.

Increment the stable package version before pushing a new release to main. The release workflow checks types and tests before packaging NSIS. Installed clients read the latest stable release metadata, verify SHA-512 on download and restart after a requested or enabled automatic update. The installer is unsigned.


## 1.1.0

[Logitech, AJAZZ и Royal Kludge — модели, настройка, ограничения и исходники адаптеров](docs/peripherals.md)

## 1.1.1

[Страницы устройств, Logitech G435 и G403 HERO, настройки RK и AJAZZ](docs/peripherals.md)

## 1.1.2

Swordry — [подключение и настройка периферии](docs/peripherals.md).
