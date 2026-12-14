# S11 — Настройки приложения

`/settings` использует `SettingsView`, без нижней панели. Назад возвращает в прежний
стек, при прямом входе — в `/more`. Другие S-страницы этим шагом не выполняются.

## Состав и контракты

- Тема `system/light/dark`, без отдельного Apply. Выбор применяется после успешной
  локальной записи; ошибка оставляет подтверждённое значение. `system` следует ОС.
- `SettingsController` живёт в `AsConnectApp`, отдельно от сменяемого по правам
  роутера. В production создаётся всегда; тесты с внедрённым SessionController
  могут дополнительно внедрить SettingsController, изоляция старых fixtures сохранена.
- `SecurePreferencesStore` использует существующий flutter_secure_storage,
  Android resetOnError=false, iOS unlocked_this_device/non-synchronizable.
  Ключ содержит окружение/API и base64url userId; JSON v1: theme, lock. Plaintext
  fallback отсутствует. Повреждённая/непрочитанная запись не выключает блокировку:
  доступ закрыт, доступны повтор загрузки и выход. Настройки сохраняются после выхода
  только для того же аккаунта. При смене пользователя тема сбрасывается до system.
- Сведения о черновиках: только `AppLocalData.vault.hasData()` текущего аккаунта.
  UI различает «есть/нет», загрузку, ошибку и повтор; не считает документы и не удаляет
  данные. Шифрование/TTL30 дней/изоляция остаются A07.
- `as_connect/settings`: `version` → String из native package/bundle metadata;
  `permissions` → bool открытия настроек именно этого приложения. Произвольные
  адреса/идентификаторы приложения из Dart не принимаются. Android использует
  ACTION_APPLICATION_DETAILS_SETTINGS, iOS — UIApplication.openSettingsURLString.
- G01 не выполнен: категории push недоступны, запросов/успешного сохранения нет.
  Новых backend endpoint, серверных предпочтений или операций ЭЦП нет.

## Локальная блокировка и жизненный цикл

`SessionController.remoteReady` обозначает проверенный активный серверный сеанс;
`authorized` дополнительно требует снятой локальной блокировки. `setLocalBlocked`
при закрытии меняет generation/отменяет запросы. Все защищённые repositories и
SessionLocalGate продолжают использовать `authorized`: скрытия экрана недостаточно.

До чтения настроек доступ закрыт. Если lock=true, `LocalUnlockView` закрывает всё
содержимое, Back не открывает защищённый route. Отмена/ошибка/отсутствие датчика
не снимают блокировку. Есть явный повтор и выход, без обещания server revoke.

Для включения нужен enrolled biometric и успешный biometricOnly prompt.
Для разблокировки/выключения разрешён системный PIN/passcode fallback. После
локального unlock приложение повторно делает существующий `GET /auth/me` и
открывает доступ лишь при подтверждённом актуальном ответе; 401 — общий logout,
сеть/403/5xx оставляют доступ закрытым. Биометрия не заменяет login/ЭЦП.

Обычный inactive/paused/hidden закрывает доступ и очищает сведения о черновиках.
Resume → me → повторное чтение настроек после завершения прежних записей →
при lock=true явный unlock. Inactive от собственного OS prompt прикрывает UI,
но не отменяет сам prompt; настоящий paused/hidden отменяет его и отсекает поздний
успех. ID пользователя и epoch отсекают старые чтения/записи/биометрию после
logout/смены аккаунта/dispose. Записи сериализованы и остаются привязаны к исходному ID.

## Платформы и зависимость

Добавлен только direct package `local_auth: 3.0.2`, lockfile сохраняет совместимые
local_auth_android2.0.8, darwin2.0.5, platform_interface1.1.0, windows2.0.2 и intl0.20.3.
SDK и прежние зависимости не обновлялись. Настроены FlutterFragmentActivity,
USE_BIOMETRIC и AppCompat DayNight темы Android; Face ID description — в iOS Info.plist.
Прежние profile-contact/local-storage adapters и debug API37 render mode сохранены.

Источники: [local_auth3.0.2](https://pub.dev/packages/local_auth/versions/3.0.2),
[Android setup](https://pub.dev/packages/local_auth_android/versions/2.0.8),
[iOS setup](https://pub.dev/packages/local_auth_darwin/versions/2.0.5); сверены
27.11.2026 с установленными исходниками пакетов. Web/desktop не обещают биометрию
или native permissions; native защищённый сеанс там по-прежнему не реализован.

Автотесты используют memory preferences и device doubles; они не подтверждают
настоящий Face ID/датчик/Keychain/process restart. Ручная/device/iOS приёмка отложена
до общей проверки по запросу пользователя. S11 остаётся PARTIAL вместе с A06/A08/G01.
