# S01 — запуск и восстановление сеанса

Рабочий экран `/boot` использует существующий SessionController A06 и реальные
AuthRepository/SecureTokenStore. Нет отдельного mock repository в продукте,
новых endpoint, пакетов или дополнительного источника прав.

- `lib/features/startup/presentation/startup_view.dart`: StartupView(session,
  onSignOut), подписка ListenableBuilder; dispose автоматически снимает listener.
- `lib/app/session_navigation.dart`: маршрут /boot показывает StartupView;
  A06 redirect выбирает login, разрешённую цель, shell, denied или S04 placeholder.
- `lib/core/session/session_controller.dart`: null token ведёт на вход без me;
  пустая запись/пробелы/control/non-ASCII очищаются через штатный logout до HTTP.
  Это проверка пригодности Authorization header, не локальная валидация JWT/прав.
  Подпись JWT, expiry, деактивацию/удаление аккаунта проверяет существующий сервер.

Пока me не завершён, видны фирменный SVG, текст и структурный skeleton без
данных пользователя. Нет искусственной задержки. При reduced motion progress
статичен. Использованы только DS01/AppTypography/AppSpacing/AppCard/AppButton;
контент растёт и прокручивается при 200%, края16/20, максимальная ширина560.

Сеть/timeout/5xx сохраняют token, но не открывают защищённые страницы. Offline
не предлагает неподтверждённого кэша. Повтор проверки запускает одно явное
чтение; кнопка исчезает до завершения запроса. 403/404/409/ошибки storage имеют
понятные состояния. Ошибка удаления повреждённого token остаётся fail-closed;
повтор сначала завершает удаление и не даёт войти другому аккаунту раньше него.
Sign-out использует прежнее предупреждение A07, без новой политики черновиков.

InitialLocation/NavigationIntent A06 сохраняют в памяти только допустимую цель.
После me разрешения проверяются заново; запрет ведёт на denied. Whitelist
server href остаётся в route_policy.dart. Проверка входящих ОС app/universal links
на устройстве и доменные association/entitlements здесь не выдаются за готовые.
Фон скрывает UI и отменяет поколение, resume перепроверяет me через A06.

Биометрическая блокировка приложения не настроена и не имитируется. Ошибка
платформенного хранилища предлагает разблокировать устройство и повторить;
реальная доступность Keychain/Keystore на locked-device остаётся приёмкой устройств.
Экран входа пока технический A06: пользовательская форма — отдельный S02.

Тесты: `flutter test test/startup_test.dart`; renderer evidence создаётся только
с `--dart-define=CAPTURE_S01=true --update-goldens`. Полная suite/сборки и точные
результаты — docs/mobile-app-plan/handoffs/S01.md и outputs/mobile/S01/.
Ручная проверка на устройстве отложена пользователем до общей приёмки приложения;
S01 остаётся PARTIAL с незакрытыми A06/A08 и iOS, не с выдуманной интеграцией.
