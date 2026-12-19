# Sword 1.1.2

Откройте главную страницу или выберите устройство по типу в боковом меню. USB/HID сканируются автоматически каждые пять секунд, Bluetooth и Windows Audio отдельно. Если драйвер не установлен для конкретной ревизии, Sword показывает базовые настройки Windows и позволяет сохранить JSON-дамп идентификаторов и интерфейсов. Экспорт не содержит серийных номеров, HID-пути или записанных нажатий.

## AULA

В разделе «Клавиши» кнопка «Сбросить все бинды» и Ctrl+Shift+F9 (в пределах страницы) после подтверждения возвращают базовый и Fn-слои к заводским назначениям, удаляют пользовательские макросы из локальной конфигурации и снимают программные назначения колёсика S75 Pro. Команды отправляются сразу. F75 проверяет матрицу чтением. Протокол S75 Pro и L99 не предоставляет подтверждённой команды чтения матриц, поэтому после команды записи показано предупреждение о необходимости проверки клавиш. Проверьте F1–F12 в визуальной раскладке. Fn непосредственно в Windows не передаётся.

## Logitech G435

Поддерживаются ID приёмников 046D:0ACB и 046D:0ADF. Если нужная HID-коллекция не видна, гарнитуру обнаруживает каталог USB либо Windows Audio. Bluetooth определяется по PnP и активному аудиовыходу. Заряд по напряжению через LIGHTSPEED доступен кнопкой; на 0ACB возможна короткая пауза воспроизведения. USB-C используется для зарядки. Если Windows не сообщает уровень батареи, Sword оставляет поле пустым.

В разделе гарнитуры доступны громкость Windows, микрофон, микшер приложений, справка по аппаратным кнопкам и EQ. Физические кнопки G435 изменяют громкость конечного устройства Windows. Независимый внутренний регулятор, аппаратный EQ и аппаратный mute read-back в доступном протоколе не найдены. Для программного EQ подключите файл из вкладки «Эквалайзер» в Equalizer APO через Include один раз для нужного выхода. При смене режима проверьте выбранный выход.

## Мыши

* G403 HERO C08F. Чтение HID++ текущего DPI, частоты и профиля; 100–25600 с шагом 50, пять ступеней, DPI Shift, шесть назначений. 25550 и 25600 являются действительными значениями. Сохранение профиля в режиме onboard сопровождается резервной копией, CRC и чтением назад. Цвет, эффекты и зоны доступны через 0x8070. Временный RGB и сохранение в мышь разделены.
* AJAZZ NACODEX AJ139 V2 MC. Кабель A8A4:2255, донгл A8A5:2255, коллекция FF01 протокола YJX. Заряд, ступени DPI, частота, задержка переключателя, сон, инверсия прокрутки и пробуждение кликом. Настройки читаются, неизвестные поля сохраняются, запись проверяется чтением. Подсветка и переназначение кнопок этой ревизии пока недоступны.
* Другие поддержанные AJAZZ AJ159/AJ199/AJ139/AJ179 — отдельный экспериментальный драйвер известных ревизий.

## Клавиатуры и гарнитуры других марок

Royal Kludge RK61/RK68/RK84/RK84N/RK87/RK100 с указанными USB ID поддерживают экспериментальный основной слой, эффекты и цвета клавиш. Остальные гарнитуры используют каталог известных моделей и возможностей HeadsetControl. Для неизвестных ревизий аппаратные параметры заблокированы и доступны базовые настройки Windows. Наличие в каталоге не гарантирует, что каждая функция производителя доступна.

## Каталог расширений

Встроенная база src/shared/deviceCatalog.json хранит VID/PID, имя, тип, драйвер и возможности. Для дополнения без перекомпиляции можно создать %APPDATA%/Sword/devices.json как массив записей вида {"vid":6493,"pid":8289,"name":"Dark Project KD3B V2","driver":"generic","kind":"keyboard"}. Для совместимого оборудования используются зарегистрированные адаптеры generic, hc, g435, g403 и yjx. Если добавляется новый протокол, нужен отдельный драйвер. Проверяйте VID/PID и HID-коллекции по источникам.

## Проверка

120 автоматических тестов и проверка типов. На G403 в предыдущем прогоне считаны ступени, назначения и CRC. Реальные G435 и AJ139 V2 MC сейчас недоступны. Сравнение деревьев интерфейса S75 Pro до и после выявило только кнопку сброса и итоговое уведомление в содержимом страницы раскладки. Запись настроек на физические устройства в процессе разработки не запускалась.

## Источники и уведомления

См. THIRD-PARTY-NOTICES.md и лицензии в resources/peripherals/.
## Источники

* [OpenKey](https://github.com/BakulBd/OpenKey) (MIT) — таблицы клавиш RK classic и формат отчётов. Лицензия включена в resources/peripherals.
* [Logitech G435, руководство](https://www.logitech.com/assets/66152/g435-wireless-gaming-headset-qsg.pdf) — аппаратные кнопки, режим связи и sidetone.

* [g435-tray 0.2.3, MIT](https://github.com/deddroid/logitech-g435-battery/releases/tag/v0.2.3) — Windows x64, режим --once. Лицензия и уведомления рядом с бинарным файлом. [Bluetooth через PnP](https://github.com/GotardoN1/G435-Companion/blob/d36fc5a/Battery.ps1).
* [HeadsetControl 4.4.0, GPLv3](https://github.com/Sapd/HeadsetControl/releases/tag/4.4.0) — отдельная неизменённая программа hc.exe. [Соответствующий исходный код со сборочными скриптами](https://github.com/Sapd/HeadsetControl/archive/refs/tags/4.4.0.tar.gz).
* Протоколы [Solaar](https://github.com/pwr-Solaar/Solaar/tree/e7304c4), [UnifiedRGB](https://github.com/fikal/UnifiedRGB/tree/d2afb54), [RK84N](https://github.com/kawaiiDango/rk84n-sacn/tree/b79a43c), [AJAZZ Control Center](https://github.com/Aiacos/ajazz-control-center/tree/03a29f7).
* [Конфигурация Equalizer APO](https://sourceforge.net/p/equalizerapo/wiki/Configuration%20reference/).

## Иллюстрации для идентификации моделей

Цвет и ревизия могут отличаться. Права на фотографии принадлежат их владельцам.

- [AJ199](https://github.com/Aiacos/ajazz-control-center/blob/03a29f7/resources/devices/products/product-aj199.png)
- [aj159](https://ajazzstore.com/cdn/shop/files/IMG_8455_52b4a006-b4fd-476d-961c-61e53f947f4e_grande.jpg?v=1730184405)
- [g403](https://resource.logitechg.com/w_480,f_png/content/dam/gaming/en/non-braid/g403/g403-hero-mouse-top-angle-black-gallery-1.png)
- [g435](https://resource.logitechg.com/w_480,f_png/content/dam/gaming/en/products/g435/2025/gallery/g435-3qtr-front-left-angle-black-gallery-1.png)
- [g522](https://resource.logitechg.com/w_480,f_png/content/dam/gaming/en/products/g522-lightspeed-pdp/gallery-images/g522-midnight-black-3qtr-front-left-gallery-1.png)
- [g533](https://i.rtings.com/assets/products/5ZxXrG9n/logitech-g533-wireless/design-medium.jpg)
- [g535](https://resource.logitechg.com/w_480,f_png/content/dam/gaming/en/products/g535-wireless/g535-wireless-gallery-1.png)
- [g733](https://resource.logitechg.com/w_480,f_png/content/dam/gaming/en/products/g733/gallery/g733-white-gallery-1.png)
- [g930](https://i.rtings.com/assets/products/mkqptECu/logitech-g930-wireless/design-medium.jpg)
- [g933](https://i.rtings.com/assets/products/SedKNXW2/logitech-g933-wireless/design-medium.jpg)
- [g935](https://resource.logitechg.com/w_480,f_png/content/dam/gaming/en/products/g935/2025/g935-3qtr-back-right-angle-gallery-1.png)
- [pro](https://resource.logitechg.com/w_480,f_png/content/dam/gaming/en/products/pro-wireless/2025/pro-x-wireless-lifestyle-gallery-2.png)
- [pro2](https://resource.logitechg.com/w_480,f_png/content/dam/gaming/en/products/pro-x-2-lightspeed/gallery/gallery-1-pro-x-2-lightspeed-gaming-headset-black.png)
- [pro3](https://resource.logitechg.com/w_480,f_png/content/dam/gaming/en/products/pro-x3-lightspeed-pdp/gallery/pro-x3-lightspeed-headset-3qtr-front-left-angle-black-gallery-1.png)
- [rk84](https://rkgamingstore.com/cdn/shop/files/RKROYALKLUDGERK84WirelessRGBLimitedEditionKeyboard_4.png?v=1762461136)
- [rk68](https://cdn.shopify.com/s/files/1/0510/7866/0274/files/RoyalKludgeRK6865_WirelessMechanicalKeyboard-OWM_3.png?v=1783998980)
- [rk61](https://cdn.shopify.com/s/files/1/0510/7866/0274/files/RK6160_WirelessMechanicalKeyboardUpgraded_3.png?v=1776764328)
- [rk87](https://cdn.shopify.com/s/files/1/0510/7866/0274/files/RK87WirelessTKLMechanicalKeyboard_1.png?v=1762458955)
- [rk100](https://rkgaming.shop/cdn/shop/files/RK100_2_299c1f13-3a28-423c-8fe1-38fb7ddd3e8c.jpg?v=1774939808)

- [AJ139 V2 MC](https://ajazzstore.com.pk/product/ajazz-aj139-v2-mc-wireless-gaming-mouse-paw3311-sensor-rgb-magnetic-dock/)
- YJX: [AJ139 V2 MC protocol](https://github.com/Ripariav/Ajazz-AJ139V2MC-Linux-Driver), [OpenKey](https://github.com/BakulBd/OpenKey).
- Dark Project KD3B V2: [USB identification](https://gitlab.com/CalcProgrammer1/OpenRGB/-/issues/2292).
