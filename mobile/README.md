# AS Connect mobile

Минимальная основа Android/iOS. Web — только доступная в Windows среда smoke-проверки.

Тема, Inter и общие элементы — [DESIGN.md](DESIGN.md). Сеанс, сеть, четыре стека,
guards, whitelist и ограничения внешней приёмки A06 — [SESSION.md](SESSION.md).
Экран запуска и восстановления S01 — [STARTUP.md](STARTUP.md).
Каталог «Работа» S08 — [WORK_HUB.md](WORK_HUB.md).
Профиль, управление и выход в «Ещё» S09 — [MORE.md](MORE.md).
Черновики и локальные вложения A07 — [LOCAL_DATA.md](LOCAL_DATA.md). Ниже сохранены версии, команды и исторические сведения основы A04.

## Версии

Flutter **3.41.7**, revision cc0734ac716fbb8b90f3f9db8020958b1553afa7; Dart **3.11.5**.
SDK ограничен в pubspec.yaml, версия также в .flutter-version. Использовать установленный Puro stable.
Прямые пакеты закреплены точно; транзитивные — в **pubspec.lock**:

- go_router **17.5.0**: декларативные маршруты и будущие независимые стеки.
- http **1.6.0**: небольшой клиент с внедрением для тестов, без автоповтора мутаций.
- flutter_secure_storage **11.2.0**: Android Keystore / iOS Keychain; адаптер A06 подключён; Android read/write/delete и перезапуск процесса проверены, iOS ещё не проверена.
- flutter_lints **6.0.0** только для разработки.

Android **7.0 / API 24+** по фактическому android/build.gradle secure-storage 11.2.0
(README пакета ещё пишет 23). Java source/target 17, локальный Android Studio JBR 21.
compile/target/NDK берутся из закреплённого Flutter. iOS **13.0+** по Runner и
podspec flutter_secure_storage_darwin **0.4.3**. Сборка требует macOS/Xcode.

Источники: [go_router 17.5.0](https://pub.dev/packages/go_router/versions/17.5.0),
[http](https://pub.dev/packages/http/versions/1.6.0),
[secure-storage](https://pub.dev/packages/flutter_secure_storage/versions/11.2.0),
[Flutter architecture](https://docs.flutter.dev/app-architecture/guide).
Метаданные и требования установленных пакетов — в ../outputs/mobile/A04/.
Новейший go_router 18.1.4 требует Flutter >=3.44 / Dart ^3.12, поэтому не выбран.

## Запуск из mobile

```powershell
flutter --no-version-check --suppress-analytics pub get --enforce-lockfile
flutter --no-version-check --suppress-analytics analyze
flutter --no-version-check --suppress-analytics test
flutter run -d <android-device-id> --dart-define-from-file=config/dev.json
```

dev.json рассчитан на Android Emulator: http://10.0.2.2:3001/api.
Для телефона передать доступный LAN URL через --dart-define=API_BASE_URL=...;
он заменяет значение из файла. Доступ с устройства пока не проверен.
Android HTTP разрешён только debug manifest; release/profile исключения не имеют.
На iOS широких ATS-исключений нет: задать рабочий HTTPS dev URL.

Staging/production адреса владельцем не заданы. config/staging.json и config/prod.json
содержат пустой API_BASE_URL: без HTTPS URL запуск показывает сообщение о конфигурации,
не создавая сетевой клиент. Пример:

```powershell
flutter run --dart-define-from-file=config/staging.json --dart-define=API_BASE_URL=https://<ваш-сервер>/api
```

В конфигурациях только имя окружения и URL; config/*.local.json игнорируются.
Не помещать секреты в dart-define: значения входят в бинарник. URL не допускает
credentials/query/fragment; путь строго /api. Dev application/bundle ID:
com.example.asconnect.dev; production ID/подпись — Q04. Debug-подпись для release
отключена. Иконки пока шаблонные Flutter, не брендовые/release.

## Основа A04 — историческое описание

Текущий app/app.dart создаёт сеанс, router, lifecycle, dispose по SESSION.md.
Ниже описан сохранённый health feature A04, а не текущая точка входа:
core/config/app_config.dart — проверка окружения.
features/foundation/presentation/FoundationView → FoundationViewModel →
data/HealthRepository / ServerHealthRepository → HealthService.
Состояние: встроенные ChangeNotifier/ListenableBuilder, без DI-контейнера.
Общие shared/models/integration_test слои добавляются по реальной потребности.

Единственный запрос — публичный GET /api/health: успех при HTTP 200,
status=ok, database=up. Таймаут 10 секунд, только ручной запуск/повтор,
без polling/авторизации/автоповтора. Повторное нажатие до результата блокируется.
Поздние ответы после ухода в фон/закрытия игнорируются; при возврате проверка ручная.
Транспорт освобождается при dispose; полная отмена и авторизованная сеть — A06.
Маршрут только /; неизвестный маршрут даёт возврат на главную.

Нет входа, бизнес-экранов, четырёх стеков, permission guards, сеанса, кэша,
черновиков или фиктивных API. Secure storage выбран/подключён; Keychain entitlement
и запрет Android backup подготовлены. Чтение/запись токена и native-проверка — A06;
использовать Keychain unlocked_this_device без plaintext fallback. Биометрия не подключена.

## Проверка в Windows

Web release запущен в браузере. Debug DDC падает с SDK root directory not found;
SDK не модифицировался. Рабочий запуск:

```powershell
flutter run --release -d web-server --web-hostname 127.0.0.1 --web-port 5214 --dart-define-from-file=config/dev.json --dart-define=API_BASE_URL=http://127.0.0.1:3001/api
```

Backend CORS не разрешает origin 5214. Для реальной успешной smoke-проверки
использован локальный QA proxy только к health; backend не меняется:

```powershell
flutter build web --release --no-web-resources-cdn --dart-define-from-file=config/dev.json --dart-define=API_BASE_URL=http://127.0.0.1:5215/api
node ../work/mobile/A04/serve-web.cjs
```

Открыть http://127.0.0.1:5215 и нажать «Проверить подключение».
Android не собран: нет command-line tools/подтверждённых лицензий/устройства.
iOS не собран: нет macOS/Xcode. Web не подтверждает native secure storage.

24 unit/widget проверки включают конфигурацию, transport failure/retry, поздние
ответы, запуск и сетку 320/360/390 × 100/130/200% × light/dark. Для старых A04-снимков тема задаётся обёрткой fixture; текущий каталог и шрифты описаны в DESIGN.md. Экспорт старых снимков:

```powershell
flutter test --dart-define=CAPTURE_A04=true --update-goldens
```

PNG — в ../outputs/mobile/A04/, это QA artifacts, не эталон дизайна. На Windows
тест читает установленный Segoe UI, не копирует его в приложение. Обычный flutter test
не сравнивает локальные снимки между разными ОС.


