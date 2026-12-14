# S15 — Служебное письмо

`/work/documents/new/letter` → `LetterView` / `LetterController`.
Вход: S14 передаёт тот же `DraftRecord` через route extra; собственные серверные
письма в статусах Создано/Черновик/Отклонено открываются из списка по id.
Прямой вход создаёт identity только в памяти. Другие типы здесь не открываются.
Права страницы совпадают с S14, сервер повторно проверяет сотрудника/область/автора.

## Данные и запросы

- GET `/people?compact=true`: текущая серверная область; для NONE дополнительно
  остаётся только personId из me. Подразделение берётся у выбранного сотрудника,
  после создания участники неизменяемы. Не сохраняется весь справочник.
- Шаблоны из `frontend/src/utils/documentTemplates.ts`: purchase/payment/repair/
  access/**note**, а не устаревший memo из P15. `templateValues`, `templateExtra`,
  `region` лежат в data; итоговый текст передаётся как **comment**, поля content
  в DTO нет. Неизвестные {{...}} и пустые поля допустимы в черновике, запрещают
  продолжение. Оплата требует вложение. Серверный preflight остаётся обязательным.
  Старые письма без templateValues сохраняют исходный comment как свободный текст.
- Строки ITEM/PERSON: name/personId, quantity, unitPrice/totalAmount, comment.
  Ввод денег с запятой/точкой, до двух знаков; расчёт через BigInt и тиыны.
  Количество до шести знаков; произведение округляется до тиына. Сервер независимо
  валидирует/считает amount; финансовый тип и согласующие не выбираются клиентом.
- Создание: общий `DocumentDraftCoordinator.createOnce` (GET по стабильному ключу,
  один POST `/documents`, GET полного документа и сверка сохранённых полей).
- Обновление: PATCH `/documents/:id` только изменений + expectedUpdatedAt;
  type/personId/departmentId/status в PATCH не передаются. Один активный save;
  одинаковый повтор не делает лишний PATCH. Unknown create сверяется общим GET;
  unknown PATCH — только GET и сравнение полей, без слепого replay. Несовпадение
  блокирует запись; загрузка серверной версии требует явного подтверждения в UI.
- POST `/documents/:id/preflight` проверяет issues/ready/route и точную версию.
  Предпросмотр только после реального ready; правка сбрасывает готовность.
  Submit/sign не вызываются: G03 не подключён, действие disabled с объяснением.
- Вложения: A07 MediaRepository (файл/фото/камера, 20 MiB) → явный multipart POST
  `/upload`, поле file. Ответ проверяется на относительный `/uploads/...`.
  ApiClient/SessionController получили необязательный upload/abortTrigger: прежние
  JSON-запросы используют прежний путь обработки, 401/фон отменяют общий transport.
  Отмена picker/загрузки и поздний ответ не добавляют вложение, авто retry нет.

## Восстановление и жизненный цикл

`LetterLocalStore` внедряется в controller; production `VaultLetterStore` использует
единственный AppLocalData.vault/media. Изменения сериализуются в A07 с CAS revision
и снимком payload; identity сохраняется до первого POST. Payload `{type,letter}`;
`letter` хранит поля формы, исходные строки ввода и metadata уже загруженных файлов.
Не сохраняются ответы справочника, токены, signing bytes, полный Document/route.

При восстановлении локальной записи сначала проверяются owner/type/status/version
через общий coordinator. Offline/404/403/409 не открывают непроверенные поля.
Конфликт оставляет локальные правки, серверную версию можно открыть отдельно.
При Back ожидается локальное сохранение; если оно не удалось, показывается выбор
остаться/выйти. Фон/lock/смена scope очищают память, отсекают late replies; dispose
закрывает upload и слушатель. Восстанавливаются только подтверждённые записи vault:
последняя незавершённая запись при принудительной остановке не обещана сохранённой.
После server save инвалидируются documents/attention/today/calendar, после возврата
в chooser перечитываются локальные черновики. Нижних вкладок на форме нет.

Общая реализация save/upload/CAS с S16 находится в
`document_creation/document_form_controller.dart`; модель строк/денег — в
`document_creation/document_lines.dart`. LetterController/LetterLocalStore/
VaultLetterStore/LetterLine сохраняют интерфейсы S15 через адаптер и aliases.

## Проверки и границы

`mobile/test/letter_form_test.dart`: 45 unit/widget tests; вместе с document_creation,
session/navigation/documents/local_data/local_media_widget — 299 тестов.
39 renderer PNG в outputs/mobile/S15 (fixture, не серверная/устройственная приёмка).
Ручные проверки отложены пользователем. Live create/update/upload/preflight,
реальные OS pickers, Android-устройство, iOS/SF и подпись не приняты.
Отмена upload не обещает удалить файл, уже принятый сервером: delete API отсутствует;
локальная подготовленная копия остаётся зашифрованной по TTL/квоте A07.
Новые endpoint/пакеты/backend-изменения не добавлены. S16–S19 не реализовывались.
