# A03. Индекс контрактов остальных модулей

Проверено 26.11.2026, main / ea82dc7976911aada2959a18d57873c314f09a2e, с существующими изменениями рабочей копии. Зависимость A00 выполнена. Это компактный навигатор по объявлениям адаптеров, API_ROUTES и ограничениям контроллеров; полные DTO, nullable-поля, бизнес-переходы и права конкретного объекта проверяются в первом S-шаге модуля. Код приложения/сервера в A03 не меняется.

Шесть обязательных адаптеров совпали со snapshot. Проверены также нужные адаптеры справочников и объявления контроллеров: **17 адаптеров, 130 объявлений HTTP-запросов → 141 маршрут 18 контроллеров**. Несколько запросов используют один маршрут с разными фильтрами, часть серверных методов отсутствует в адаптерах; числа не означают количество успешных интеграций. Все 41 сохранённый source hash совпал со snapshot: [хеши](../../../outputs/mobile/A03/source-checks.json).

Машиночитаемая детализация без персональных данных: [каждый запрос, объявленный response type, аргументы, соответствующий controller/guards/roles](../../../outputs/mobile/A03/adapter-requests.json); [все маршруты выбранных контроллеров с source:line и service delegation](../../../outputs/mobile/A03/routes-current.json). Статический указатель: [API_ROUTES](../reference/API_ROUTES.md), не результат вызова сервера. Тип из generic адаптера — ожидание сайта, а не доказанный успешным HTTP ответ.

## Обозначения доступа и загрузки

Все пути ниже относительно **/api**, все выбранные контроллеры имеют JwtAuthGuard. `J` = этот guard и дальнейшая проверка сервиса; это **не обещание права любому пользователю**. Явные роли в таблице — ограничения RolesGuard/проверенного входа сервиса, без автоматического повышения ADMIN/DEPUTY. Более узкая область и разрешённые действия сущности проверяются сервером.

- `D3` = ADMIN, DIRECTOR, DEPUTY. `H4` = D3 + HR. `T6` = H4 + MANAGER, BRANCH_DIRECTOR. `M5` = D3 + MANAGER, BRANCH_DIRECTOR. `F4` = D3 + ACCOUNTING.
- `весь список` = адаптер не передаёт page/cursor; это не гарантия отсутствия серверного лимита. `—` = одиночный результат/мутация. Параметры периода и фильтры не являются пагинацией.
- Permissions из role-policy нужны для интерфейса (finance:read/manage, timesheet:read/manage, attendance:review, planning:manage, reports:read, people:read/manage/sensitive, directories:manage, community:manage, users:manage). Они **не заменяют** точные RolesGuard и service scope. Например операции F4 включают ADMIN, хотя меню ADMIN не получает автоматически finance:manage; меню и API не считать одной и той же проверкой. Источники: backend/src/auth/role-policy.ts:58–149; backend/src/operations/operations.service.ts:41–49,102–129.

## Finance / expenses / действия

Источник адаптеров: frontend/src/api/operations.ts:6–161; frontend/src/api/planning.ts:16–52,84–109. Контроллеры: backend/src/operations/operations.controller.ts:24–104; backend/src/operations/planning.controller.ts:16–60.

| Сущность / тип результата адаптера | Endpoint и вход | Право / граница | Пагинация; gap / первый шаг |
|---|---|---|---|
| Мои действия / `{items:AttentionItem[],checkedAt}` | GET /operations/attention | J, персональная серверная выдача; href не готовый mobile route | Весь список; маршрутизация A06, S06 |
| Уведомления / NotificationItem[] | GET /operations/notifications; POST /operations/notifications/:id/read | J, read конкретного уведомления; id кодируется encodeURIComponent, не предполагать UUID | Весь список; push отсутствует (G01), S07 |
| Авансы / AdvanceLedger[] | GET /operations/advances; query analytics=true для аналитики | J, документы по accessWhere; analytics дополнительно сужает область | Весь список; S33/S36 |
| Выдача/возврат / AdvanceEntry | POST /operations/advances/:id/entries `{kind,amount,date,note,requestId,attachmentId?}`; response generic не указан | F4 + доступ к документу/его состояние, не только canManage | —; стабильный requestId, повтор G05; S37 |
| Расходы / `{items:ExpenseClaim[],canSubmit,canReview}` | GET /operations/advances/:id/expenses | J + доступ к ADVANCE; canSubmit — подтверждённый подписанный аванс и автор/получатель/F4; canReview=F4 | Весь список; S34/S35, агрегат G06 отсутствует |
| Подача расхода / response не типизирован | POST /operations/advances/:id/expenses `{requestId,amount,date,category,note,files}` | Серверный canSubmit, не произвольный finance:manage | —; отдельная строка, не отправка всего отчёта; G05/G06 |
| Решение по расходу / response не типизирован | POST /operations/expenses/:id/decision `{state,reason}` | F4 + доступ к исходному документу; state accepted/rejected, reason 5–2000 | —; перечитать при неизвестном исходе; S34/G05 |
| Маршруты / ApprovalRule[] | GET /operations/approval-rules; POST /operations/approval-rules (upsert DTO); POST /operations/approval-rules/:id/disable | Чтение J (D3 видит также неактивные, остальные active); обе мутации только DIRECTOR | Весь список; S53, не ручная замена маршрута отправленного документа |
| Досье сотрудника / `{person,documents,vacations,advances,tasks}` | GET /operations/employees/:id | J + personAccess, не общий доступ по знанию id | Одиночный агрегат без page; S46 |

AdvanceLedger содержит document, entries, issued, expenses, returned, balance, overdue, canManage. Заявленная Document.amount не равна выданным деньгам. В объявлениях денежных полей встречаются number|string (AdvanceEntry.amount, ExpenseClaim.amount, ApprovalRule.minAmount) и number (итоги ledger): не терять точность при разборе. Подробную денежную модель/состояния подтверждать в S33–S37. Подтверждённые входы сервиса: backend/src/operations/operations.service.ts:903–955,1030–1105; backend/src/operations/planning.service.ts:344–388,450–455. DTO расхода: backend/src/operations/planning.dto.ts:46–62 (фактические поля/границы сверять по классу ExpenseDto/ExpenseDecisionDto).

**Нет report aggregate:** API_ROUTES и оба operations-контроллера дают только построчные expenses/decision, а также ledger entries. Не существует подтверждённого здесь endpoint для draft→submitted→review всего авансового отчёта, его версии и атомарного пакета чеков. Кнопку «Отправить весь отчёт» нельзя считать реализованной последовательностью POST отдельных строк. Решение — отдельная G06, общая безопасная повторяемость — G05.

## Community / calls / news

Источник: frontend/src/api/community.ts:4–158; frontend/src/api/communityCalls.ts:4–17; backend/src/community/community.controller.ts:58–179; backend/src/community/community-calls.controller.ts:16–67.

| Сущность / тип | Endpoint и вход | Право / граница | Пагинация; gap / первый шаг |
|---|---|---|---|
| Каналы / CommunityChannel[]; один CommunityChannel | GET/POST /community/channels; DELETE /community/channels/:id | J + доступ/управление каналом в сервисе; type GLOBAL/BRANCH/CHAT, allowedRoles/memberIds, canPublish, isNews | Весь список; S24/S26/S27 |
| Авторы канала / CommunityChannel | PATCH /community/channels/:id/publishers `{publisherIds}` | Явно DIRECTOR/DEPUTY + сервис; кнопка ADMIN в UI не доказывает серверное разрешение | —; S26/S30 |
| История / CommunityMessage[] | GET /community/channels/:id/messages, query before? | J + assertChannelAccess; before — id сообщения этого канала, не timestamp | Курсор, 50, без page/total; G02/G05; S25 |
| Комментарии / CommunityMessage[] | GET /community/messages/:id/comments | J + доступ к каналу родителя | Адаптер без cursor; текущий сервис ограничивает 500; S29 |
| Сообщение/пост/комментарий / CommunityMessage | POST /community/channels/:id/messages CreateMessageDto; DELETE /community/messages/:id | J + членство/право публикации/удаления; комментарий задаётся parentId | —; requestId отсутствует в объявлении сообщения, G05 |
| Реакции / CommunityReaction[] | POST /community/messages/:id/reactions `{emoji}` | J + проверка сообщения/канала сервисом | Toggle: повтор может отменить действие; не retry автоматически; S25/S29 |
| Медиа / UploadResult; Blob | POST /community/upload multipart `file`; GET /community/media/:fileName | J, сервер регистрирует владельца upload и отдельно mediaAccess; upload limit 50 МиБ в контроллере | —; G07/A07, не общий неавторизованный URL |
| Каталог участников / Pick<User,...>[] | GET /community/directory | J + сервис; это учётные записи участников, не весь people-досье | Весь список; S27 |
| События / CommunityNewcomer[], birthdays, welcome | GET /community/newcomers; /birthdays; /welcome; POST /community/welcome/:documentId/seen | J; welcome может быть null, seen относится к приветствию, не read receipt чата | Без cursor; S32; G02 не заменяется seen |
| Текущий звонок / CommunityCall\|null; RTCConfiguration | GET /community/calls/current; GET /community/calls/config | J + сервис; config может содержать временные ICE credentials, не логировать | —; current-кэш сайта userId + 500 мс, retry=false; G04/S31 |
| Создание/приём/завершение / CommunityCall, часть ответов не типизирована | POST /community/channels/:id/calls `{mode:audio\|video}`; POST /community/calls/:id/accept; /end | J + проверка канала/участника звонка сервисом | —; не серверный push, не гарантия background; G04 |
| Сигналы / CommunityCall & `{signals:CallSignal[]}` | GET /community/calls/:id?after=N; POST /community/calls/:id/signals `{kind,payload}` | J + участник; kind offer/answer/ice; payload — JSON.stringify в string, DTO ≤30000 | after — sequence, не offset истории; G04, не повторять start/signal вслепую |
| **Legacy news** / News, News[] | GET/POST /news; GET/PATCH/DELETE /news/:id | GET J; мутации M5 через RolesGuard | Весь список; отдельная старая сущность, не CommunityMessage; S28–S30 |

CommunityMessageType: TEXT/STICKER/GIF/VOICE/FILE. CreateMessageDto содержит type, text?, parentId?, contentUrl?, duration?, mimeType?, fileName?, fileSize?, attachments?; **нет подтверждённых delivered/read/typing/online полей**. У CommunityChannel есть canPublish, но allowedRoles/memberIds и точную политику создания/удаления не выводить из UI. Подробную проверку сервисных прав сделать в S24–S30. История сейчас сортируется createdAt/id desc, берёт 50 и разворачивает для отображения; comments asc, максимум 500: backend/src/community/community.service.ts:382–415.

Legacy `/news` остаётся в backend и frontend/src/api/news.ts:14–19; его ещё вызывает NewsModal. Текущий канал новостей работает через CommunityChannel.isNews и сообщения/комментарии в frontend/src/pages/Community.tsx. Не объединять ID/DTO `/news` с каналом и не обещать миграцию. Кнопка publishers для ADMIN на сайте шире backend-декоратора DIRECTOR/DEPUTY — явное расхождение для проверки S30, backend в A03 не меняется.

G01 — доставки push нет в этом контракте; G02 — серверного общего read cursor/unread/read receipts нет, сайт показывает локальное прочтение; G04 — foreground WebRTC и временный сигналинг одного server instance (`Map`), без доказанной доставки при закрытом/заблокированном приложении. Источник: backend/src/community/community-calls.service.ts:15–36; [BACKEND_GAPS](../BACKEND_GAPS.md). Мобильный background/call lifecycle не реализован данным индексом.

## Tasks / planning / time

Источник: frontend/src/api/globalTasks.ts:4–25; frontend/src/api/planning.ts:4–15,53–87; frontend/src/api/timesheet.ts:5–102. Контроллеры: backend/src/global-tasks/global-tasks.controller.ts:22–62; backend/src/timesheet/timesheet.controller.ts:30–202; operations-контроллеры выше.

| Сущность / тип | Endpoint и вход | Право / граница | Пагинация; gap / первый шаг |
|---|---|---|---|
| Задачи / GlobalTask[], GlobalTask | GET /global-tasks (`scope=mine` для личных); GET /global-tasks/:id | J+RolesGuard без @Roles на read; сервис ограничивает видимость | Весь список; S22/S23 |
| Создание/редактор задач / GlobalTask | POST /global-tasks; PATCH/DELETE /global-tasks/:id | D3 через RolesGuard, дальнейшие ограничения сервиса | —; Create/UpdateGlobalTaskDto, нет обещанных комментариев/файлов/подзадач |
| Выполнение задачи / GlobalTask | PATCH /global-tasks/:id/status `{status:"В работе"\|"Выполнено"}` | J + сервисное право исполнителя/участника, не разрешение общего редактора | —; без requestId в адаптере, G05 |
| Личный календарь / `{people,plans,calendar,absences,tasks}` | GET /operations/my-calendar?month=YYYY-MM | J + личная область сервиса | Период, без page; S12 |
| Графики / DayPlan и `{people,plans,calendar,absences,canManage}` | GET /operations/schedules?month=YYYY-MM; POST /operations/schedules ScheduleDto | J; мутация вызывает reviewAccess (T6) и personAccess | Период, без page; S41 |
| Сроки согласований / `{rows:ApprovalMetric[]}` | GET /operations/approval-metrics | J, выдача по documents analytics access; subject адаптер дополнительно преобразует через documentTitle | Весь список; S52 |
| Проверка дней / ReviewReport | GET /operations/reviews?month=YYYY-MM&departmentId?; POST /operations/reviews `{personId,date,hash,reason,hours?}` | J + scope, мутация T6 и personAccess; canReview не игнорировать | Период, без page; hash обязателен, S40 |
| Закрытие месяца / Closure[]/Closure | GET/POST /operations/closures; GET /operations/closures/:key/versions/:revision; POST /operations/closures/:key/reopen `{reason}` | J + область; close/reopen через reviewAccess T6. key кодировать, не считать UUID | Список/отдельная ревизия, без page; S38/Q02 |
| Настройки / TimesheetSettings[], TimesheetSettings | GET /timesheet/settings (year?,month?,departmentId?); POST; PATCH/DELETE /timesheet/settings/:id | Чтение T6; мутации H4 | Весь список с фильтрами; S42 |
| Праздники / `{date,name}[]` | GET /timesheet/holidays?year=N | T6 | По году, без page; не локальная копия календаря |
| Записи / TimesheetRecord[] | GET /timesheet/records (personId?,start?,end?,compact=true); POST /timesheet/records/bulk `{records}`; PATCH/DELETE /timesheet/records/:id | T6 + сервисная область/закрытие; bulk → `{count}` | Фильтр периода, без page; S38/S39 |
| Сводка / TimesheetSummary; BreaksReport | GET /timesheet/summary; /breaks-report (year,month,organizationId?,departmentId?,personId? только breaks) | T6 + сервисная область | Период, без page; S38/S51 |
| Посещаемость / AttendanceReport; data status | GET /timesheet/attendance-report (year,month,organizationId?,departmentId?,personId?); GET /timesheet/data-status | T6 **+ ACCOUNTING** (метод переопределяет class @Roles) | Период/одиночный статус; S39/S51 |
| Импорт табеля / `{created,updated,errors}` | POST /timesheet/import-csv multipart `file` | H4 | —; не выполнять ради просмотра, S42/S59 |
| Отпуска / Vacation[], Vacation | GET/POST /vacations; GET/PATCH/DELETE /vacations/:id; фильтры departmentId?,status? | T6 + сервисная область | Весь список; S43, не заменяет кадровый workflow |

GlobalTask берётся из frontend/src/types/index.ts:209, а не из макета. CreateGlobalTaskDto: title,priority,text,assigneeIds?,assignToSelf?,dueDate?,status?,legacyId?; границы и допустимые значения priority/status проверить по серверным DTO в S23. DayPlan — дата/сотрудник, рабочий флаг, workStart/workEnd/lunchStart/lunchEnd/creditHours/reason. ScheduleDto передаёт диапазон from/to, weekdays, времена и workOnHolidays; его серверные границы не выводить из любого произвольного Record в UI.

Operations scope: NONE ограничен своей Person (без связи — пустой sentinel), DIRECTOR без фильтра компании, прочим нужна привязка к подразделению; потомки только по правилу BRANCH_DIRECTOR. Это входная граница operations, а не универсальная политика всех сервисов: backend/src/operations/operations.service.ts:62–129. Месяц YYYY-MM не смешивать с парой year/month; даты-дни YYYY-MM-DD и timestamps различать, рабочая timezone Asia/Qyzylorda. Hash review и closure.revision — реальные контрольные данные; клиент не пересчитывает часы/нормы по картинке. Закрытый месяц и гонки глубже проверяются в S38–S42.

## People / directories / административные точки

| Сущность / тип адаптера | Endpoint | Право / граница контроллера | Пагинация; следующий потребитель |
|---|---|---|---|
| Сотрудники / Person[] / `{items:Person[],total,page,limit}` | GET /people/page (page,limit,search?,status?,departmentId?,organizationId?); GET /people (`compact=true` либо с фото); GET /people/fired; GET /people/:id | J + серверный доступ к карточке/полям/области | page/limit у /page; остальные без page; S45/S46 |
| Карточка / Person с optional accountAccess | POST /people; PATCH/DELETE /people/:id; PATCH /people/:id/status | H4 через RolesGuard + сервис; наличие role в DTO не разрешение назначить любую роль | —; accountAccess.login/temporaryPassword чувствительны, не логировать; S47 |
| Заметки / `{notes}` | PATCH /people/:id/notes `{notes}` | DIRECTOR/DEPUTY/HR, **без ADMIN** | —; S46 |
| Импорт сотрудников | POST /people/import-csv; /import-skud; /import-skud-csv | H4 | —; файлы/СКУД — S47/S59, не чтение |
| Организации / Organization[]/Organization | GET/POST /organizations; GET/PATCH/DELETE /organizations/:id; GET /organizations/lookup-bin?bin=... | GET J (сервисная область у списка/id); мутации D3 | Весь список; lookup → BinLookupResult\|null, source external/mock/database; S55 |
| Подразделения / Department[]/Department | GET/POST /departments; GET/PATCH/DELETE /departments/:id; GET /departments/tree (только controller) | GET J + область; мутации D3 | Весь список/дерево, не page; S56 |
| Номенклатура / CatalogItem[]/CatalogItem | GET/POST /catalog; GET/PATCH/DELETE /catalog/:id | GET J; мутации D3 | Весь список; S57 |
| Пользователи / User[]/User, AssignableUser[] | GET /users; GET /users/assignable; GET /users/:id; POST/PATCH/DELETE; POST /users/:id/reset-password | Управление/список/reset только DIRECTOR; assignable и id — J + сервис | Весь список; временный пароль — секрет; S62 |
| Протоколы / Meeting[], Meeting | GET/POST /meetings; GET/PATCH/DELETE /meetings/:id; POST :id/approve, :id/cancel, :id/tasks/:index/toggle | M5 на всём controller | Без page; адаптер реализует только list/create/delete, остальные — API_ROUTES; S48/S49 |
| Аудит | GET /audit/page; GET /audit (type?,userId?,departmentId?) | D3 | /page — PageQueryDto, остальные без page; response по сервису в S58, отдельного прочитанного адаптера нет |
| Интеграции / Integration[], Integration\|null, IntegrationStatus | GET /integrations; GET/PUT /integrations/:type; POST :type/test, :type/scan-csv, :type/scan-csv-now, :type/csv-jobs; GET /integrations/csv-jobs/:id | D3 | Без page; jobId/state — состояние фоновой работы, не доказательство успеха; S59 |
| СКУД / HikCentralConfig, LiveSkudFeed, events/persons/timesheet | GET /hikcentral/config, /live-events, /events, /events/db, /persons, /persons/db, /timesheet; POST /sync, /sync-attendance, /sync-attendance-report, /sync-attendance-db | H4 | Адаптеры имеют фильтры дат, не page; методы /db и /sync-attendance-report есть только в controller; S39/S59 |
| Общий upload / UploadResponse | POST /upload multipart `file` | J | —; не смешивать с community owner-bound media, G07/A07/S61 |

Источники типов/методов: frontend/src/api/people.ts:23–62; frontend/src/api/organizations.ts:11–26; frontend/src/api/departments.ts:12–17; frontend/src/api/catalog.ts:11–16; frontend/src/api/vacations.ts:26–33; frontend/src/api/users.ts:4–11; frontend/src/api/meetings.ts:16–20; frontend/src/api/integrations.ts:1–82; frontend/src/api/hikcentral.ts:16–82; frontend/src/api/upload.ts:3–21. Точные guards, переопределения @Roles и source:line каждого метода — routes-current.json; это не углублённая приёмка сервисного доступа.

PageQueryDto: default page=1, limit=50; page 1–100000, limit 1–100; status active/fired; search ≤200. Источник: backend/src/common/page-query.dto.ts:12–45. Ограничения накладывает DTO, а не тип `number` адаптера. `collectPages` — клиентская выгрузка всех страниц по total/limit, не дополнительный endpoint: frontend/src/api/pagination.ts:1–10. Краткий кэш referenceData привязан к userId и живёт 30 секунд; это не разрешение персистировать персональные справочники в мобильном открытом хранилище.

## Ошибки, повтор, права и жизненный цикл

1. 400 — DTO/query/UUID, неправильный cursor, даты/суммы/структура файла; показывать серверное сообщение/ошибки полей. 401 — завершать только актуальный сеанс, не поздний ответ прежнего токена; сеть/timeout не равны 401. 403 — запрет роли/области/состояния, обновить me/сущность, не расширять доступ и не повторять бесконечно. 404 — объект недоступен/отсутствует. 409 — конфликт/гонка, перечитать; 5xx/сеть при мутации — неизвестный исход. Это правила будущего клиента, а не утверждение, что каждый endpoint использует все эти коды.
2. Читающие GET повторять ограниченно, устаревшие ответы фильтра/аккаунта/канала отменять или игнорировать; page и before/after держать раздельно. Нет page в адаптере — не добавлять выдуманные limit/cursor. Экспорт всех страниц — отдельное пользовательское действие, не фоновая загрузка всего каталога при входе.
3. POST/PATCH/DELETE/PUT автоматически не повторять без доказанного replay. Сохранять requestId при том же намерении expense/entry; наличие поля ещё не доказывает общую идемпотентность. Сообщения/реакции/start-call могут дать дубликат или обратный toggle; синхронизировать с сервером, G05 остаётся незавершённой.
4. При смене аккаунта очищать пользовательские списки, cursors, poll/signals/ICE credentials и back stack; фоновый опрос остановить при выходе/неактивном экране. При возврате сверять актуальные роли/членство/состояние звонка, не показывать сохранённый «active» как доказательство соединения. Камера/микрофон/файлы — по действию, отказ с понятным повтором; background — отдельная G04.
5. Персональные/финансовые ответы, чеки, пароли и integration credentials не логировать, не складывать в открытый cache; защищённое хранение/cleanup — A07/G07. Конфигурационный DTO с полем password не даёт основания утверждать, что реальный GET возвращает пароль: проверить masking в S59.
6. Не доверять произвольному href из attention/notifications как внутреннему маршруту: карта server href→mobile route относится к A06. Нет требуемого API — показывать честное ограничение/отдельное состояние, не генерировать успешный fixture вместо интеграции.

## Проверка и ограничения

- [inventory-checks.json](../../../outputs/mobile/A03/inventory-checks.json): 130 запросов (включая PUT) сопоставлены метод+шаблон пути с текущими контроллерами; все 141 маршрута выбранного набора найдены в API_ROUTES. Извлечены статические response types, query/body declarations и class/method guards/roles; это проверка объявлений, не полных схем JSON.
- [http-guards.json](../../../outputs/mobile/A03/http-guards.json): 12 реальных GET без токена → 401 (финансы/расходы/графики/community/calls/tasks/time/people/справочники/legacy news). Успешные ответы, права авторизованных ролей, мутации, СКУД/интеграции и внешние вызовы не проверялись.
- [verification.json](../../../outputs/mobile/A03/verification.json): неизменность сохранённых source files, локальные ссылки/диапазоны строк и только вводная рекомендация/строка A03 в STATUS.
- Нового Flutter/backend-кода нет; unit/build/визуальные тесты модулей не запускались ради документационного индекса. Глубокие поля, серверная пагинация/лимиты и объектные права там, где это явно отложено, сверить в первом S-шаге. Это предусмотренная граница A03, а не завершение S/G-задач.

Следующий рекомендуемый шаг — **A04**, зависимости A00 и A01 имеют DONE. Он в A03 не выполняется; проверить требования Android toolchain из A00 перед соответствующей сборкой.
