# Aula Sword

Windows utility for supported AULA, Logitech, AJAZZ and Royal Kludge peripherals. Based on AULA Toolkit 0.3.0 by Livvaa. Distributed under GPL-3.0-or-later. Product photography belongs to its respective owners. This is an independent project.

[Download the Windows installer](https://github.com/dimaskoras/aula-sword/releases/latest)

## Подключение

Подключите поддерживаемое устройство через USB или приёмник 2,4 ГГц. Во время установки и запуска приложение по умолчанию закрывает распознанные официальные утилиты AULA и отключает их автозапуск. Изменить это можно в настройках «Контроль ПО». Перед установкой закройте другие программы управления клавиатурой.

В «Обзоре» выберите 2D или 3D. Ctrl добавляет клавиши к выделению. Перетаскивание левой кнопкой красит. Правая кнопка вращает модель, колесо меняет масштаб. Изменения автоматически отправляются на подключённую клавиатуру. Если профиль не совпадает с текущей подсветкой, проверьте его перед редактированием.

На S75 Pro передача изображения на TFT доступна по USB. При первой настройке снимите флажок заставки, если нужно сохранить изображение, которого нет на этом компьютере. Боковая полоса имеет пять режимов. Яркость переключается на клавиатуре сочетанием Fn + правый Alt, цвет — Fn + / ?. Произвольный RGB поддерживается для клавиш.

### Колёсико S75 Pro

В разделе «Клавиши → Основной слой» нажмите на колёсико в 2D или 3D. Для нажатия и каждого направления можно оставить штатное действие или выбрать мультимедиа, клавишу, сочетание, мышь либо макрос. Настройка общая для профилей. Для Play/Pause выберите «Нажатие → Мультимедиа → Воспроизведение / пауза».

Обработчик работает в Windows, пока Aula Sword открыта или свёрнута в трей. Он сопоставляет событие Windows с HID-отчётом подключённой S75 Pro по USB или 2,4 ГГц. Если сопоставить событие не удалось, передаётся обычная команда громкости. Одновременные одинаковые команды от двух устройств могут быть неоднозначны. Конфликтующие привязки в AutoHotkey следует отключить. Настройка не записывается в клавиатуру.

## Build and update

The single installer includes x64, x86 and ARM64 builds and creates an Aula Sword desktop shortcut. Use Windows x64, Node.js 22 and npm. Run `npm ci`, `npm run typecheck`, `npm test` and `npm run dist`. Output is in `release/`. The keyboard studio shares the vendor layout in `src/shared/models/s75pro.layout.json`. Three.js ships locally. The simulator can be started with `AULA_SIM_ONLY=1`, `AULA_SIM=s75pro` and a temporary `AULA_USER_DATA` folder.

Increment the stable package version before pushing a new release to main. The release workflow checks types and tests before packaging NSIS. Installed clients read the latest stable release metadata, verify SHA-512 on download and install on exit or on request. The installer is unsigned.

Protocol research credits include open-aula, OpenMouse, IncottHIDApp and AulaSofwareLinux. See LICENSE.

## 1.1.0

[Logitech, AJAZZ и Royal Kludge — модели, настройка, ограничения и исходники адаптеров](docs/peripherals.md)

## 1.1.1

[Страницы устройств, Logitech G435 и G403 HERO, настройки RK и AJAZZ](docs/peripherals.md)
