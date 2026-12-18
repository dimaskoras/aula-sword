# Aula Sword 1.1.0

Откройте «Главная». Поиск USB идёт каждые 5 секунд, Bluetooth — примерно каждые 30 секунд, пока открыта страница. Подключайте по одному экземпляру модели. Закройте другие программы управления, если устройство не отвечает.

## Logitech G435

* LIGHTSPEED 046d:0acb или 046d:0adf. «Проверить заряд» показывает оценку по напряжению на момент проверки. Опрос 0acb временно переключает режим приёмника и может прервать звук. Не запускайте опрос при обновлении прошивки или во время звонка. Если приёмник перестал отвечать, переподключите его.
* Bluetooth. Windows должна сообщить активное подключение и свойство Battery Level. Система может кешировать данные. USB-C без беспроводного соединения процента не даёт. Факт зарядки не определяется.
* «Настройки» открывают громкость выхода G435 и программное отключение микрофона Windows. Если есть несколько активных выходов или входов G435, используйте «Звук Windows». Аппаратную кнопку mute программа не считывает.
* Для эквалайзера установите [Equalizer APO](https://sourceforge.net/projects/equalizerapo/), укажите нужный выход в Configurator. Сохраните отдельный файл профиля и подключите его через Include в Configuration Editor в секции нужного устройства. Не заменяйте основной config.txt. При переключении подключения проверьте выбор выхода. Экспорт сам по себе звук не меняет.

## Другие устройства

| Модель | Функции |
| --- | --- |
| G403 HERO C08F | HID++ 8070, колесо и логотип, цвет, цикл, дыхание, выключение и возврат управления мыши |
| RK84N 258A:00C8 Col05 | Экспериментальный поток RGB по USB. Для возврата к встроенным эффектам остановите управление |
| AJAZZ AJ159 APEX, отдельные AJ199 и AJ139/159/179 | Экспериментальный общий цвет и выключение для коллекции FFFF:2. Мыши без соответствующих светодиодов могут игнорировать команду |
| Logitech G522, G533, G535, G733, G930, G933, G935 и отдельные G PRO/X/X2/X3 | Проверка заряда и самопрослушивание через USB-приёмник. Свет для G522, G733, G933, G935. Прямой 10-полосный EQ для G522 и PRO X 3, для остальных экспорт APO |

Поддержка зависит от USB ID и ревизии. Вспомогательные программы для USB-гарнитур требуют запуска x64 Windows-приложений. Назначения кнопок, макросы и энкодеры новых марок пока не реализованы. На оборудовании проверено чтение возможностей G403 HERO. Для остальных устройств нужны испытания владельцев.

## Источники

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
