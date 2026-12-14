# A07: защищённые черновики и подготовленные вложения

Это инфраструктура; S-формы/чат/расходы/отправка файлов ещё не реализованы.
Доступна только проверенному активному сеансу. A06 остаётся PARTIAL по внешней
приёмке: успешный вход подтверждён пользователем, восстановление/смена реальных
аккаунтов ещё не закрыты. iOS и реальные системные picker-сценарии не приняты.

## Интерфейсы и политика

- core/local_data/local_models.dart: DraftRecord, PreparedMedia, LocalLease,
  LocalSessionGate, LocalFailure. DraftRecord.schemaVersion=1; id/userId/scope,
  revision, clientDraftKey, requestId, entityId?, baseVersion?, updatedAt UTC,
  payload, mediaIds. clientDraftKey/requestId — UUIDv4.
- DraftRecord.create создаёт намерение; edit(payload) создаёт новый requestId,
  сохраняя clientDraftKey. Повтор того же record сохраняет requestId. Это не
  обещание идемпотентности всех серверных API: requestId не отправляется туда,
  где его DTO не поддерживает (G05). Для документов используется clientDraftKey.
- encrypted_vault.dart: saveDraft(record,expectedRevision), readDraft, drafts,
  removeDraft(id,expectedRevision), saveMedia/readMedia/removeMedia, cleanup/hasData.
  Единственный writer в процессе приложения, очередь операций и compare-and-set
  по локальной revision. Другой editor не перетирает версию молча.
- native_local_storage.dart: NativeVaultKeys, nativeLocalRoot. AES-256-GCM через
  cryptography; свежий случайный nonce на каждую запись; AAD связывает среду,
  пользователя, тип записи и id. Ключ только в Keystore/Keychain, отдельно для
  environment+API URL+userId. Пропавший ключ не заменяется при наличии ciphertext.
- На диске только аутентифицированный ciphertext: payload, имена файлов и
  метаданные зашифрованы. Имена каталогов — SHA-256 области, файлов — opaque UUID.
  Запись через encrypted .pending + flush/rename. Нет plaintext fallback или
  персистентного кэша HTTP/no-store выдачи.
- Срок: 30 дней от сохранения черновика/подготовки вложения. Вложения не получают
  новый срок от редактирования текста: по истечении потребуется выбрать файл
  заново. Размер одного draft JSON<=256KiB, quota ciphertext<=200MiB на пользователя
  и окружение. Очистка при проверенном входе удаляет просроченное и .pending.
- После logout данные сохраняются зашифрованными для того же аккаунта в пределах
  срока; при наличии данных есть предупреждение/отмена выхода. Новый аккаунт не
  читает прежние записи. Автоматический401 закрывает доступ без обхода guard.
- SessionLocalGate связан с owner и navigationRevision; фон закрывает доступ.
  Результат picker ждёт успешного me на resume. Смена аккаунта/прав/dispose
  отбрасывает поздний результат. Caller не передаёт произвольного owner для чтения.

## Серверная версия

draft_recovery.dart: DraftRecovery.forSession(session).check(record,verifiedUser).
Только GET /documents/:id либо /documents/draft-key/:clientDraftKey; никогда POST.
Сверяются authorId, редактируемый status, id и baseVersion↔updatedAt (timestamp).
Потеря ответа создания/найденный clientDraftKey требует сверки с сервером.
Недоступность сети не разрешает перезапись. Проверка восстановления не заменяет
expectedUpdatedAt на самой поддерживающей его мутации; S-страница обязана применять
подтверждённые preconditions и права. Нет выдуманного универсального version API.

## Медиа

media_repository.dart: MediaPicker/NativeMediaPicker, PickedLocalFile,
MediaRepository.pick(camera|photos|file,purpose); null означает отмену.
shared/widgets/media_actions.dart: три явных действия, loading/disabled/ошибка
разрешения, onPrepared; нет сетевой отправки и автоматического повтора.

media_policy.dart сверена с сервером:

| Назначение | Лимит | Цель будущего multipart | Форматы |
|---|---|---|---|
| general |20MiB|/upload|общий серверный upload без MIME-фильтра |
| chat |50MiB|/community/upload|audio/video/image, PDF, Word/Excel/OpenXML, text/plain |
| receipt |20MiB|/upload|PDF/JPEG/PNG/WebP; расширение и magic bytes по planning.service |

PreparedMedia хранится зашифрованно; bytes выдаются в память только текущему
владельцу. MIME определяется по заголовку/имени, сервер остаётся окончательной
проверкой. Размер проверяется до чтения целого файла. Обработка буферная: приёмка
максимальных50MiB на физическом устройстве ещё нужна, не заявлена пройденной.

Pickers запрашиваются только по нажатию. Android использует системные intent/
photo picker/SAF без broad storage/CAMERA/microphone permissions приложения.
iOS plist содержит назначение камеры и выбора фото; requestFullMetadata=false.
Видео/аудио можно выбрать как файл; запись микрофона/видео, share и viewer — не A07.

Системные pickers временно создают app-private plaintext cache, пока выполняется
выбор. После импорта/ошибки копия удаляется только внутри canonical app cache;
оригиналы пользователя вне cache не удаляются. На startup retrieveLostData
потребляется без auto-attach и весь app-private temporary directory очищается
от оставшихся копий. Crash между созданием системной копии и следующим запуском
оставляет окно до startup-cleanup; проверка на устройствах ещё не закрыта.
Будущие features не должны хранить durable данные в temporary directory.

## Платформы и зависимости

AppLocalData в app/app.dart связывает vault/picker с сеансом, startup/expiry cleanup
и logout warning. Android backup/transfer запрещены существующим manifest/rules. Нативные три процесса подтвердили запись, восстановление, изоляцию синтетических владельцев и удаление; см. outputs/mobile/A07/native-verification.json от корня.
iOS AppDelegate channel as_connect/local_storage/excludeFromBackup разрешает только
Application Support/a07-v1 и ставит isExcludedFromBackup; при ошибке vault закрыт.
Компиляция/backup/Keychain на iOS требуют macOS и пока не проверены.

Пакеты закреплены точно: cryptography2.9.0, path_provider2.1.6,
image_picker1.2.4, file_selector1.1.0, mime2.1.0. SDK3.41.7/Dart3.11.5 прежний.
Источники: [cryptography](https://pub.dev/packages/cryptography/versions/2.9.0),
[path_provider](https://pub.dev/packages/path_provider/versions/2.1.6),
[image_picker](https://pub.dev/packages/image_picker/versions/1.2.4),
[file_selector](https://pub.dev/packages/file_selector/versions/1.1.0),
[mime](https://pub.dev/packages/mime/versions/2.1.0).
Установленный path_provider_foundation2.6.0 не добавляет bundleId к iOS app-support
(src/path_provider_foundation_real.dart:122–141); native channel проверяет этот путь.

