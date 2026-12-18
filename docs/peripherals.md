# Aula Sword 1.1.1

Выберите устройство в боковом меню или на главной странице. Поиск USB идёт каждые 5 секунд, Bluetooth — примерно каждые 30 секунд. Подключайте по одному экземпляру модели. Закройте другие программы управления, если устройство не отвечает.

## Logitech G435

* LIGHTSPEED 046d:0acb или 046d:0adf. «Проверить заряд» показывает оценку по напряжению на момент проверки. Опрос 0acb временно переключает режим приёмника и может прервать звук. Не запускайте опрос при обновлении прошивки или во время звонка. Если приёмник перестал отвечать, переподключите его.
* Bluetooth. Windows должна сообщить активное подключение и свойство Battery Level. Система может кешировать данные. USB-C без беспроводного соединения процента не даёт. Факт зарядки не определяется.
* Вкладки «Звук», «Микшер» и «Микрофон» позволяют управлять громкостью выхода, отдельными Windows-приложениями, уровнем входа и программным отключением микрофона. Физические кнопки G435 изменяют громкость аудиовыхода Windows. Аппаратные комбинации управления описаны на вкладке «Кнопки». Если есть несколько активных выходов или входов G435, используйте «Звук Windows». Аппаратную кнопку mute программа не считывает.
* Для эквалайзера установите [Equalizer APO](https://sourceforge.net/projects/equalizerapo/), укажите нужный выход в Configurator. Нажмите «Обновить профиль APO» и один раз подключите показанный файл через Include в Configuration Editor в секции нужного устройства. Не заменяйте основной config.txt. При переключении подключения проверьте выбор выхода. При последующих изменениях нажмите «Обновить профиль APO». Сохранённые настройки вступают в силу при подключённом файле и работающем Equalizer APO.

## Другие устройства

| Модель | Функции |
| --- | --- |
| G403 HERO C08F | DPI 100–25600, частота опроса, пять ступеней DPI, шесть назначений кнопок, профиль во встроенной памяти с копией и проверкой CRC, HID++ RGB колесо и логотип |
| Royal Kludge RK61/RK68/RK84/RK84N/RK87/RK100 с указанными USB ID | Экспериментальная поддержка основного слоя, цветов клавиш, эффектов, скорости, яркости и сна. Для записи требуется совместимый HID-канал. |
| AJAZZ AJ159 APEX, отдельные AJ199 и AJ139/159/179 | Экспериментальный общий цвет, выключение, редактирование таблицы DPI и назначений вторичных кнопок для коллекции FFFF:2. Мыши без соответствующих светодиодов могут игнорировать команду |
| Logitech G522, G533, G535, G733, G930, G933, G935 и отдельные G PRO/X/X2/X3 | Проверка заряда и самопрослушивание через USB-приёмник. Свет для G522, G733, G933, G935. Прямой 10-полосный EQ для G522 и PRO X 3, для остальных экспорт APO |

Поддержка зависит от USB ID и ревизии. Вспомогательные программы для USB-гарнитур требуют запуска x64 Windows-приложений. Доступность функций зависит от конкретного протокола. Макросы, энкодеры, дополнительные слои и чтение параметров RK и AJAZZ остаются ограничениями. На G403 HERO проверено чтение текущих DPI, частоты и профиля с шестью назначениями и CRC. Запись аппаратных профилей и работа G435, RK и AJAZZ требуют проверки владельцем.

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
