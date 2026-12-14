# S14 — Выбор типа документа и идентичность черновика

`/work/documents/new` — DocumentCreationView/Controller в SessionNavigation.
Вход из «Сегодня» и списка документов; Back возвращает в исходный экран либо
`/work/documents`. Нижних вкладок нет. Пять типов из общего documentTypes;
HR_CHANGE виден только с documents:hr, остальные четыре — с общим документным
доступом. Guard страницы требует известную роль и documents:self/department/company.
Чужие кадровые полномочия не выводятся из должности/названия роли.

## Выбор без записи

Выбор вызывает DraftRecord.create в памяти: новый UUIDv4 clientDraftKey,
userId текущего me, scope `document:create:TYPE`, payload `{type: TYPE}`.
Повторный тап по тому же типу сохраняет identity; другой тип/отмена создают новое
намерение. При закрытии выбора/фоне/lock/смене доступа selection удаляется.
Ни POST, ни запись пустого DraftRecord на диск при открытии/выборе не выполняются.

Формы LETTER (S15), ADVANCE (S16), LEAVE (S17), TRIP (S18) подключены через
onOpenLetter/onOpenAdvance/onOpenLeave/onOpenTrip с тем же DraftRecord/clientDraftKey.
Кадровый приказ S19 остаётся disabled. После возврата
из формы selection очищается, список локальных черновиков перечитывается. Сам chooser
по-прежнему не делает POST и не сохраняет пустой draft. Поля/PATCH/preflight/media
описаны в [LETTER_FORM.md](LETTER_FORM.md), [ADVANCE_FORM.md](ADVANCE_FORM.md)
[LEAVE_FORM.md](LEAVE_FORM.md) и [TRIP_FORM.md](TRIP_FORM.md).

## Сохранённые черновики

DocumentDraftStore.list — узкий интерфейс к существующему A07 EncryptedVault.drafts.
В production используется VaultDocumentDraftStore; выдача уже защищена ключами
аккаунта/окружения, схемой/30-дневным сроком A07. Дополнительно фильтруются userId,
scope/известный type и действующие права HR. Иные feature-черновики не перечисляются.
Payload/кадровые поля не показываются в списке. В injected-session fixtures без
AppLocalData хранилище недоступно явно, без plaintext fallback.

Загрузка/ошибка локального хранилища независимы от восстановления API. Ошибка
хранилища имеет retry и не запрещает выбор типа. Сохранение изменений будущей
формы идёт через vault.saveDraft(record,expectedRevision:...), сохраняя A07 CAS;
сам S14 vault не записывает и не удаляет. Выбор сохранённой строки сначала проверяет
сервер; offline не объявляется успешно восстановленным черновиком.

## Общий контракт DocumentDraftCoordinator

- `recover(record)` → GET `/documents/:entityId`, если связан; иначе GET
  `/documents/draft-key/:clientDraftKey`. Owner должен совпасть с текущим me;
  type — с scope/payload; status только Создано/Черновик/Отклонено; id UUID,
  updatedAt — валидный timestamp. Для связанного черновика обязательны тот же id
  и равная базовая версия (сравнение instant). Чужой владелец →403, новая версия/
  тип/не редактируемый status →409; нет связанного объекта →404. Если сервер нашёл
  unbound key, локальные поля не накладываются вслепую:409, нужна актуальная форма.
  GET null для unbound key разрешает локальный черновик без серверной записи.
- `createOnce(record,dto)` — общий **первый** save для будущих форм. DTO копируется
  до await; нельзя подменить type/clientDraftKey. Поля формы валидирует её шаг и
  сервер CreateDocumentDto, сервер также проверяет person/department/HR/owner scope.
  Сначала GET по identity; найденный доступный draft возвращается с тем же id,
  повторного create и PATCH нет. Если записи нет — один POST `/documents` с
  неизменным clientDraftKey/type. Проверенный ответ привязывает entityId/baseVersion.
- Параллельные вызовы для одного actor/key используют один Future. Backend
  create ключуется по authorId+clientDraftKey, включая уникальную гонку P2002.
  Два последовательных save одного намерения разрешаются в один draft. Смена
  данных уже созданного документа требует отдельного PATCH с expectedUpdatedAt
  в соответствующей форме; createOnce не выдаётся за update.
- Перед POST ключ отмечается uncertain. Network/timeout/5xx/прерывание/невалидный
  success не запускают replay. Следующий явный вызов сначала делает GET; найденный
  draft связывается, null при неизвестном исходе блокирует ещё один POST (409).
  Это pending в памяти координатора, не G05/durable очередь. После перезапуска
  остаётся стабильный ключ сохранённого A07 record и серверная уникальность.
- Epoch/cacheScope/dispose контроллера и общего сеанса отсекают late restore/
  read/create при фоне/lock/смене аккаунта; данные разных пользователей не смешиваются.

`createOnce` вызывается формами LETTER/ADVANCE/LEAVE/TRIP S15–S18; chooser S14 его не вызывает.
Повторные save проверены HTTP fixtures. Восстановление проверяет identity/version,
после чего формы LETTER/ADVANCE/LEAVE/TRIP можно открыть; кадровый приказ disabled.

## Граница

Не добавлены API/пакеты/хранилище, не изменены backend/A07. Сохранённые файлы/поля
не отправляются при выборе типа или восстановлении. Нет подписи/submit/polling.
Состояния401/403/404/409/offline и storage errors явные. iOS/SF, реальные API/device
и ручная приёмка отложены; A06/A08 и использованная основа A07 имеют прежние ограничения.
