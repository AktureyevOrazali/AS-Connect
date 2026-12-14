# S16 — Заявка на аванс

`/work/documents/new/advance` → `AdvanceView` / `AdvanceController`.
Вход из S14 сохраняет переданный DraftRecord/clientDraftKey; из списка открываются
только собственные ADVANCE в статусах Создано/Черновик/Отклонено. Прямой вход создаёт
identity в памяти без пустой записи. Guard страницы требует известную роль и
`documents:self/department/company`; права конкретной записи проверяет сервер.

## Действующий контракт

- GET `/people?compact=true`: разрешённая серверная область; NONE дополнительно
  ограничен personId текущего me. departmentId берётся у выбранного сотрудника.
- POST `/documents`: type ADVANCE, clientDraftKey, personId, departmentId,
  subject (новый документ: «Аванс»), comment (назначение), amount, optional date/
  endDate (дата документа/срок возврата), data.region, lines, attachments.
- PATCH `/documents/:id`: только изменения и обязательный для клиента
  expectedUpdatedAt; участники/type/status не передаются. Пользователь не выбирает
  согласующих, платёжный статус или реквизиты карты.
- В DTO amount только IsNumber/optional, но исполняемый DocumentsService требует
  **0 < amount <= 1 000 000 000 ₸**, конечное число с точностью до тиынов. Это
  ограничение действует и на сохранение серверного черновика. Неверный сырой ввод
  остаётся в зашифрованном локальном черновике и не отправляется в API.
- Статьи необязательны. Если есть lines, сервер computeAmount использует их сумму
  вместо введённой вручную amount. UI объясняет это и показывает вычисленный итог;
  после удаления всех строк возвращается поле ручной суммы. ITEM/PERSON,
  name/personId, quantity, unitPrice/totalAmount, comment — по реальному DTO.
  Деньги разбираются через BigInt в тиыны, итог складывается без float-дрейфа.
  Количество до шести десятичных знаков; каждая строка и общий итог не выше 1 млрд.
- date/endDate необязательны, будущая дата разрешена; клиент не вводит запрет
  будущего дня и не подменяет пустую дату сегодняшней. Новый день передаётся
  `YYYY-MM-DDT00:00:00.000Z`; существующий timestamp сохраняется без изменения,
  пока пользователь не поменяет календарный день. Очистка → null.
- Назначение допускает пустой серверный draft, но блокирует продолжение. Серверный
  POST `/documents/:id/preflight` обязателен перед предпросмотром готовности:
  проверяются issues/ready/route и documentUpdatedAt. Правка сбрасывает ready.
- Мобильная ЭЦП не подключена: «Подписать и отправить» disabled с объяснением;
  submit/sign/финансовые операции не вызываются. Согласование аванса не означает
  фактической выдачи денег — она регистрируется отдельной финансовой операцией.

## Переиспользуемая основа S15/S16

`document_creation/document_form_controller.dart`: общий
`DocumentFormController<T extends DocumentFormData>`, `DocumentFormLocalStore`,
`VaultDocumentFormStore(vault,media)`. Модель формы задаёт type/payloadKey,
empty/fromLocal/fromServer, проверку save/continue, changes/local.
Общие деньги/строки — `document_creation/document_lines.dart` (DocumentLine,
decimalMinor/minorText). `document_form_data.dart` задаёт интерфейс и сравнение
canonical JSON без зависимости от порядка ключей.

`LetterController` стал тонким типизированным адаптером; LetterLocalStore/
VaultLetterStore/LetterLine сохранены как aliases, payload LETTER не менялся.
S15 проверен своим прежним набором. Дублирования двух реализаций save/upload нет.
Другие формы S17–S19 этой работой не включены.

## Сохранение, повтор и жизненный цикл

Общий S14 coordinator делает GET по стабильному key, один POST, привязку id/версии;
форма затем проверяет полный GET и сохранённые поля. Одинаковый save не делает
лишний PATCH. После неизвестного create/PATCH — GET-сверка без слепого replay;
несовпадение блокирует сохранение до явной загрузки серверной версии. UI просит
подтвердить замену правок. Это не G05 durable mutation queue.

Единственный AppLocalData.vault/media, A07 CAS/owner/environment/TTL. Локальный
payload `{type:'ADVANCE',advance:{...}}` хранит поля/сырой ввод, строки и metadata
вложений; не справочник людей, session token, полный Document или signing payload.
Identity записывается до серверной мутации. При восстановлении сначала GET проверяет
owner/type/editable status/baseVersion; ошибка сети/403/404/409 не открывает
непроверенные поля. Устаревшую/отказанную/чужую запись нельзя отправить из формы.

Back ожидает vault, при ошибке даёт выбор остаться/выйти. Переход к проверке
сбрасывает фокус и начинает новый раздел сверху. Фон/lock/смена доступа очищают
память, поздние ответы отсекаются; dispose удаляет слушатели и отменяет upload.
Последняя незавершённая запись при принудительной остановке не обещана сохранённой;
подтверждённые записи можно открыть через список черновиков S14.

Файл/фото/камера — A07 picker, 20 MiB, явный multipart POST `/upload` (file).
Отмена/поздний ответ не прикрепляют файл; внешние path отклоняются. Удаление из формы
удаляет metadata вложения, не исходный файл пользователя. Delete upload API нет:
при отмене не обещается удалить уже принятый сервером файл; подготовленная локальная
копия остаётся зашифрованной по TTL/квоте A07. Нет auto upload replay.

После подтверждённого save инвалидируются documents/attention/today/calendar;
после возврата в chooser перечитываются локальные черновики. Нижние вкладки скрыты.

## Фактическая проверка

65 новых unit/widget tests; 364 целевых вместе с S15/chooser/documents/session/
navigation/A07. 35 renderer PNG: form/review ×320/390×100/130/200%×light/dark =24,
три заполненных состояния и восемь состояний загрузки/пустоты/ошибок/прав.
Снимки — fixtures; live API и устройства они не подтверждают.
Ручные проверки отложены пользователем, ЭЦП/Android device/OS pickers/iOS/SF
не приняты. Backend/frontend/зависимости не менялись.
