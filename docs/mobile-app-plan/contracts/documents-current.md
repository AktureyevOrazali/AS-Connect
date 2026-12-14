# A02. Текущий контракт документов, маршрутов и подписи

Проверено 26.11.2026, main / ea82dc7976911aada2959a18d57873c314f09a2e, включая существующие изменения рабочей копии. Зависимость A00 — DONE. Это сверка для будущего мобильного клиента, без изменения backend/frontend и без реализации Flutter или G03.

Четыре обязательных исходника A02 совпадают с reference/source-hashes.json. Дополнительные файлы без snapshot проверены чтением текущего кода; `expected=null, matches=null` означает отсутствие эталона, а не обнаруженное изменение. [Хеши](../../../outputs/mobile/A02/source-checks.json).

## Методы и реальные ответы

Префикс `/api`, далее `/documents`. На всём контроллере JwtAuthGuard; параметры `id`, `personId`, `key` проходят ParseUUIDPipe. Отдельного RolesGuard на контроллере нет: доступ проверяют сервисы. JSON, Bearer, Cache-Control private, no-store; ошибки валидации 400, отсутствующего/неверного токена 401. Источники: backend/src/documents/documents.controller.ts:30–180; backend/src/main.ts:14–25,47–62.

| Метод / относительный путь | Запрос | Успех по реализации |
|---|---|---|
| GET /documents | query `type?`, `departmentId?`, `status?`, `analytics?` | 200, массив Document; сортировка createdAt desc, пагинации нет; analytics включён только строкой `true` |
| GET /documents/:id | UUID | 200, Document с approvalAccess; чужой/отсутствующий — 404 |
| POST /documents | CreateDocumentDto ниже | 201, Document; при повторе обычного create по ключу возможно `draftReused:true` |
| PATCH /documents/:id | UpdateDocumentDto ниже | 200, Document |
| DELETE /documents/:id | Без DTO тела/версии | 200, удалённая скалярная запись Document, без гарантии relations |
| GET /documents/draft-key/:key | UUID ключа | 200, `{id, authorId, type, status, updatedAt}` или null, только для текущего автора |
| GET /documents/approvers | — | 200, массив `{id,name,role,person:{name,departmentId,department:{name}\|null}\|null}`; активные аккаунты с Person, кроме себя; это не готовый маршрут |
| POST /documents/:id/preflight | `{approverId?:UUID,secondApproverId?:UUID}` или `{}` | **200**, `{ready, issues:[{code,field,message}], checkedAt, documentUpdatedAt, route:[{id,name}]}` |
| POST /documents/:id/submit | Тот же DTO или `{}` | 201, Document в «На подпись автора»; ошибки checklist — 400 с message и issues |
| GET /documents/:id/signing | — | 200, `{content:string,hash:string,fileName:string,cms:string\|null,verificationConfigured:boolean}` |
| POST /documents/:id/sign | `{cms:string,hash:string}` | 201, Document с обновлённым этапом/статусом после проверки |
| POST /documents/:id/reject | `{reason:string,decision?:"return"\|"reject"}` | 201, Document; отсутствие decision трактуется как возврат по конечному status |
| POST /documents/:id/personnel-order | Без DTO тела | 201, связанный HR_CHANGE; повтор для того же sourceHash возвращает существующий |
| GET /documents/hire-candidates | — | 200, массив `{id,name,iin,position,departmentId,department:{name}\|null,documents:[{id,status}]}` |
| GET /documents/hire-profile/:personId | UUID | 200, `{birthDate,birthPlace,citizenship,marital,address,phone,email}` или null; nullable поля, birthDate сериализуется как дата |
| POST /documents/:id/advance | Исторический `{role,user,date,action}` | Успеха нет: сервис всегда отклоняет 400 «Используйте отправку на подпись и подписание ЭЦП» |

Источники ответов/фильтров: backend/src/documents/documents.service.ts:114–156,297–433,724–765,872–900; backend/src/documents/document-workflow.service.ts:53–88,234–265,454–467,725–726. Frontend-адаптер подтверждает пути: frontend/src/api/documents.ts:138–158. 201 — стандарт POST Nest без переопределения; успешные HTTP-мутации в A02 не запускались. `preflight` явно имеет HttpCode(200). Не путать POST preflight с мутацией документа: он читает БД/файлы и возвращает checklist.

`approverId`/`secondApproverId` принимаются DTO ради совместимости, но **игнорируются** prepareSubmission (`void first/second`); мобильный клиент может посылать `{}` и показывать серверный route. `firstForDepartmentIds`/`higherThanIds` из frontend-типа не возвращаются данным методом. Источник: backend/src/documents/document-workflow.service.ts:53–88,91–168; frontend/src/api/documents.ts:135–145.

## Пять типов, создание и изменение

DocumentType строго `LETTER | ADVANCE | LEAVE | TRIP | HR_CHANGE`; Document.status и ApprovalStep.state — строки, не придумывать новый enum протокола. Источник: backend/prisma/schema.prisma:174–234,257–278.

| Поля CreateDocumentDto | Валидация / бизнес-поведение |
|---|---|
| type, departmentId | Обязательные enum и UUID |
| personId | Обязательный UUID, кроме запроса с newEmployee; наличие newEmployee переключает на специальный HIRE-путь |
| clientDraftKey | Необязательный UUID; для newEmployee обязателен сервисом; один стабильный ключ на намерение создания |
| legacyId, number, status, subject, destination, comment | Необязательные string; для нового клиента legacyId и status не нужны |
| date, startDate, endDate | Необязательные ISO date strings; startDate/endDate поддерживают null для очистки; не менять календарный день при отображении |
| amount, used, stage | Необязательные number; rejected — boolean; при create stage/rejected/status принудительно заменены на 0/false/«Черновик» |
| data | Необязательный объект, структурированные поля зависят от типа; это не произвольные разрешённые действия workflow |
| lines, attachments | Необязательные массивы с nested validation, см. ниже |
| newEmployee | `{name,iin,birthDate?,phone?,email?,address?,birthPlace?,citizenship?,marital?}`; name 2–200, ИИН 12 цифр, профиль с ограничениями DTO |

Источники: backend/src/documents/dto/create-document.dto.ts:20–102; backend/src/documents/dto/new-hire.dto.ts:11–25; backend/src/documents/documents.service.ts:531–721. Вся полнота формы не требуется для сохранения обычного черновика, но ADVANCE уже при сохранении требует положительную сумму; даты должны идти по порядку. Для обычного create Person обязан существовать и соответствовать отделу; исключение — HIRE существующего сотрудника без departmentId. Ветка newEmployee сохраняет выбранные поля HIRE (type/key/Person/отдел/автор/number/date/startDate/subject/comment/data), а не весь Create DTO: amount/used/endDate/lines/attachments из такого запроса не записываются.

Line: `lineType: ITEM|PERSON`, `name:string`, `id?:UUID`, `personId?:UUID`, `quantity?:number` (default 1), `unitPrice?:number`, `totalAmount?:number`, `comment?:string`. При сохранении строки пересчитываются; ID из входа не сохраняется как прежняя строка. Quantity >0, цена/итог ≥0, итог ≤1 млрд; денежные поля максимум 2 знака, явный итог должен совпасть с quantity×price в тиынах. Непустые lines определяют amount как сумму округлённых итогов, иначе используется dto.amount. Amount неотрицателен, ≤1 млрд, до 2 знаков; ADVANCE >0. `used` не заменяет issued/expense ledger. Источники: backend/src/documents/dto/document-line.dto.ts:14–43; backend/src/documents/documents.service.ts:444–517.

Attachment: `originalName,fileName,path:string`, `id?:UUID`, `mimeType?:string`, `size?:number`; передаётся метаинформация уже загруженного файла, не бинарник. Preflight проверяет безопасный `/uploads/${fileName}`, отсутствие дублей, реальный непустой файл ≤20 МиБ; submit повторно читает байты и фиксирует SHA-256. Это не доказательство принадлежности/защиты скачивания: доступ к файлам — G07. Источники: backend/src/documents/dto/document-attachment.dto.ts:3–23; backend/src/documents/submission-validation.ts:365–384; backend/src/documents/submission-checks.ts:40–78; backend/src/documents/document-workflow.service.ts:268–288.

UpdateDocumentDto — отдельный класс, не просто разрешение менять всё из create. Поддерживает optional expectedUpdatedAt (строгая ISO date string), обычные поля, массивы; **нет clientDraftKey/newEmployee**. Несмотря на наличие в DTO, `type/personId/departmentId/status/stage/rejected` сервис запрещает изменять при любом переданном значении. Редактировать может только автор в «Создано», «Черновик», «Отклонено»; для HR_CHANGE дополнительно documents:hr. `lines:[]`/`attachments:[]` очищают массив, непустой массив полностью заменяет строки, отсутствие поля сохраняет прежние. Источники: backend/src/documents/dto/update-document.dto.ts:18–98; backend/src/documents/documents.service.ts:767–869. После возврата само сохранение не сбрасывает rejected; новая отправка сбрасывает его.

## Проверка полноты по типу

| Тип | Условия перед submit сверх базовых DTO |
|---|---|
| LETTER | Непустая subject; comment или хотя бы строка; для `data.template=payment` нужно вложение. Незаполненные `{{...}}` в subject/comment запрещены |
| ADVANCE | amount>0, назначение в comment |
| LEAVE | Для `data.kind=другое` нужен comment, период не обязателен. Для остальных нужен startDate и endDate, кроме `увольнение` (только startDate); конец ≥ начала |
| TRIP | subject (цель), destination, период; при наличии data.employees — непустой массив без повторов personId, затраты daily/stay/transport/taxi/fuel/office неотрицательны до 2 знаков и совпадают с amount; проверяются доступность участников и конфликты периодов |
| HR_CHANGE | При наличии data.hrKind: HIRE/TRANSFER/SALARY/VACATION/DISMISSAL, дата действия, comment, основание (кроме языка kk); HIRE/TRANSFER — должность/график с исключениями templateVersion=2; VACATION — endDate; TRANSFER — targetDepartment; зарплатные значения и HIRE-профиль валидируются |

Для templateVersion=2 у HIRE/VACATION/DISMISSAL дополнительно обязательны employeeName/position, language ru|kk|both, нужные русские/казахские реквизиты и тексты, договор (HIRE/DISMISSAL), основания увольнения, рабочий период оплачиваемого отпуска. `comment` обязан совпасть с композицией textRu/textKk/titleKk. Исторические HR_CHANGE без hrKind не получают все проверки нового шаблона. Возвращать пользователю весь issues с field, включая неизвестный клиенту code; не заменять серверную проверку своей неполной копией. Источник: backend/src/documents/submission-validation.ts:34–363.

Общие проверки: уволенный сотрудник, изменение его отдела; у всех подписантов включая автора — активный аккаунт/неуволенный Person с 12-значным ИИН. Контекст проверяет файлы, область участников TRIP и пересечение подтверждённых отпусков/подписанных TRIP/LEAVE по включительным дням. Эти проверки выполняются и при preflight, и заново при submit. Источники: backend/src/documents/submission-checks.ts:21–166; backend/src/documents/document-workflow.service.ts:116–250,259–265.

## Document в ответе

Основная запись: `id,type,departmentId,personId,authorId,status,stage,rejected,createdAt,updatedAt`; nullable `sourceDocumentId,sourceHash,legacyId,clientDraftKey,number,date,subject,amount,used,startDate,endDate,destination,comment,data,signatures,approverId,submittedAt,signedAt`. Даты сериализуются ISO; data/signatures — JSON (не считать гарантированно объектом/массивом в старых данных); amount/used в текущей схеме Float, JSON numbers. Для клиента деньги считать точно в минимальных единицах, не менять тип wire на строку без нового контракта. Источник: backend/prisma/schema.prisma:182–234.

findAll/findOne и большинство мутаций включают person, department.organization, author `{id,email,name,role}`, lines с person, attachments, approver `{id,name,role}|null`, sourceDocument/personnelOrder `{id,number,subject,status,authorId}|null`, approvalSteps и signing. В шаге есть `id,position,userId,actedById,actedBy:{id,name}|null,state,startedAt,dueAt,signedAt,signerName,serialNumber,hash,user:{name,role}`. signing в Document — `{hash,verifiedAt,signerName,serialNumber}|null`, без обязательного content/cms. `approvalAccess:{canAct,delegationId?,actingFor?:{id,name},deputy?:{id,name}}` вычисляется для чтения; прямой create/update возвращает relations без гарантии approvalAccess. Источник: backend/src/documents/documents.service.ts:35–104,182–240,605–625,850–859.

Не копировать frontend-тип как гарантию non-null: например number/date/amount/personId в разных вложенных объектах имеют nullable-поля по схеме; строковые времена этапа могут быть null. Read-путь маскирует person.iin и lines.person.iin всем кроме ADMIN/HR, **но это не обещание полной очистки всех персональных данных**: data/signatures могут содержать исходный снимок/ИИН, прямые мутации возвращают include без того же маскирования. Не логировать ответы/подписи, не сохранять кадровую выдачу в незащищённый кэш. Источники: backend/src/documents/documents.service.ts:228–240,605–625,699–721,850–859; backend/src/documents/document-workflow.service.ts:619–638.

## Маршрут и статусы/действия

Новая обычная отправка: **автор → MANAGER отдела → HR либо ACCOUNTING → ближайший BRANCH_DIRECTOR отдела/предков той же организации**. Финансовый профиль: ADVANCE/TRIP; LETTER с amount>0 или template purchase/payment/repair. Остальное → HR, свободный текст не участвует. Правила выбираются среди active по типу, подходящей minAmount, отделу/global; приоритет отдела, затем большей суммы, затем createdAt. Для обычного маршрута используются только правила с тремя approverIds и правильной ролью среднего этапа; выборы руководителей проверяются относительно дерева/кандидатов. Несколько кандидатов без подходящего выбора — ошибка configuration, не выбор первого. Источники: backend/src/documents/automatic-route.ts:16–143; backend/src/documents/document-workflow.service.ts:100–174.

Автор добавляется первым. Самосогласование автора/получателей запрещено; все три обычных согласующих различны. Отправленный snapshot хранит маршрут, изменение правил не перестраивает его. **HR_CHANGE** без sourceDocumentId направляется автору (кадровику/директору) и BRANCH_DIRECTOR, а связанный приказ — автору и последнему согласующему заявления. Источники: backend/src/documents/document-workflow.service.ts:147–230,331–375,433–448; backend/src/documents/automatic-route.ts:97–111.

| Серверный status | Разрешённое действие / переход |
|---|---|
| Создано / Черновик | Автор: PATCH, DELETE, preflight, submit. Submit → «На подпись автора», stage=1, approverId автора, rejected=false |
| Отклонено | Возврат: автор исправляет PATCH и повторяет preflight/submit; DELETE не разрешён. Старая подписанная версия не подменяется локально |
| На подпись автора | Только автор с соответствующим approverId подписывает; sign → следующий этап «На подпись». Это не обычный черновик, PATCH/DELETE/повтор submit запрещены |
| На подпись | Текущий согласующий/действующее замещение подписывает; следующий этап сохраняет «На подпись», последний → «Подписан». Reject/return доступны по условиям ниже |
| Подготовка приказа | Кадровая пауза после позиции 3 (HR) в заявлении workflowVersion=2; нужен связанный приказ, ожидание директора ещё не активно. Нельзя редактировать заявление как черновик |
| Подписан | Завершённый маршрут, signedAt и verifiedAt; новый sign/submit/PATCH/DELETE не разрешены |
| Отказано | Окончательный отказ decision=reject; не отправлять повторно тем же workflow |
| На согласовании / Завершено / иные | Совместимое отображение старых данных; новые сервисы здесь не создают эти статусы. Не выводить доступность действий только из подписи UI |

Источники: backend/src/documents/document-workflow.service.ts:43,97–99,388–448,470–539,603–618; backend/src/documents/documents.service.ts:788–809,872–900,903–1018; frontend/src/utils/documentProgress.ts:24–27. Приоритет финального отказа над rejected; `Отклонено` или rejected=true при нефинальном статусе — возврат. Для кнопок использовать и status, и authorId/approverId, и approvalAccess, и актуальный серверный ответ.

## Права и область

- DIRECTOR читает все документы. Остальным accessWhere разрешает свои авторские/назначенные/маршрутные, по собственной карточке, некоторые связи с заявлением/приказом, ранее выполненные замещённые этапы и текущие активные замещения. HR/docs:hr дополнительно видит опубликованные LEAVE/HR_CHANGE. MANAGER видит документы отдела, BRANCH_DIRECTOR — отдела и потомков. «На подпись автора» скрыт от всех кроме автора и DIRECTOR, даже при иных основаниях доступа. Недоступный ID → 404. Источник: backend/src/documents/documents.service.ts:248–305.
- `analytics=true` добавляет фильтр области руководителей к уже разрешённой выдаче; не даёт доступа к чужим документам и не делает ADMIN/DEPUTY полноправными директорами. Источник: backend/src/documents/documents.service.ts:138–150,243–245.
- Создание: NONE — только для собственной Person; MANAGER/BRANCH_DIRECTOR — в своей области; HR_CHANGE/newEmployee — только documents:hr (HR/DIRECTOR). Не изобретать более широкую или более строгую ролевую матрицу вместо фактических проверок. Изменять/удалять чужой черновик нельзя и директору. Источник: backend/src/documents/documents.service.ts:535–577,644–659,781–809,872–884.
- `approvalAccess.canAct` — автор своего этапа либо назначенный согласующий/активный заместитель. Для руководящих этапов: роли ADMIN/DIRECTOR/DEPUTY/BRANCH_DIRECTOR/MANAGER/ACCOUNTING/HR, без самосогласования автора и бенефициара, повторного фактического подписанта и другого участника маршрута. Наличие ADMIN в этом списке не создаёт права на произвольную подпись. Заместитель подписывает собственным сертификатом, actingFor/delegationId сохраняются; право перепроверяется в транзакции после внешней проверки. Источники: backend/src/documents/approval-access.ts:5–13,48–117; backend/src/documents/document-workflow.service.ts:470–478,579–601.
- Reject требует canAct либо DIRECTOR veto, причём только «На подпись»; авторский этап не возвращается этой кнопкой. reason trim, длина 1–2000; decision=return/нет → «Отклонено», decision=reject → «Отказано», rejected=true, текущий шаг rejected. При отсутствии decision запись истории называется «Отклонено», хотя status означает возврат: **всегда отправлять decision явно**. Источник: backend/src/documents/documents.service.ts:903–1018.

## Версии, повтор и потеря ответа

| Операция | Что действительно защищено | Поведение будущего клиента |
|---|---|---|
| create | Уникальная пара authorId+clientDraftKey; существующий обычный create возвращает прежний документ с draftReused=true, включая обработку гонки P2002. Payload/type при reuse не сравнивается; предварительные проверки Person/суммы всё равно могут отклонить повтор | Стабильный UUID до первого запроса; после timeout GET draft-key; не создавать новый ключ автоматически и не считать reuse применением изменённой формы |
| newEmployee HIRE | Ключ обязателен, Person+досье+Document создаются одной транзакцией; advisory lock по ИИН, существующий ИИН → 409; повтор ключа возвращает прежний Document, без гарантии draftReused | После неизвестного исхода восстановить документ по тому же ключу; не создавать сотрудника отдельным запросом |
| PATCH | expectedUpdatedAt optional; при наличии сравнение с текущим updatedAt → 409; всегда compare-and-set по прочитанному updatedAt/status; P2025 преобразован в 409 | Всегда передавать последнее серверное updatedAt. На конфликт загрузить свежую версию и сохранить пользовательский ввод отдельно, не перезаписывать слепо |
| preflight / submit | Preflight ничего не резервирует. Submit читает свежий черновик, заново проверяет и CAS по серверному updatedAt; DTO **не принимает expectedUpdatedAt/hash/check token** | Проверка могла устареть; submit может отправить уже обновлённый другим клиентом черновик. После сохранения перечитать содержимое/показать версию; абсолютной привязки к ранее просмотренному preflight контракт пока не даёт |
| sign | hash обязан совпасть с сохранённым snapshot; контроль текущего этапа, аккаунта, ИИН/роли и CAS по status/approverId/updatedAt после внешней проверки | После timeout перечитать Document/шаги; повтор не идемпотентный replay успеха. При смене hash получить новый payload и новую подпись, не переиспользовать CMS |
| reject | CAS по текущему updatedAt и «На подпись», перепроверка замещения; отдельного client requestId/expectedUpdatedAt нет | После timeout перечитать решение/историю; не повторять автоматически |
| personnel-order | Блокировка заявления, unique sourceDocumentId; тот же sourceHash возвращает existing; новая основа обновляет только редактируемый приказ | После timeout перечитать personnelOrder; не создавать самостоятельный HR_CHANGE вместо связи |
| DELETE | Только свой Создано/Черновик; CAS по updatedAt/status, нет клиентской версии/replay | После timeout GET; 404 может означать удаление или отсутствие доступа, не выдавать как доказательство права |

Источники: backend/src/documents/documents.service.ts:114–127,308–433,586–641,671–721,793–885,932–1018; backend/src/documents/document-workflow.service.ts:234–265,377–450,470–512,579–644. Общая идемпотентность остаётся отдельной G05; не добавлять неизвестные поля к DTO (глобальная валидация отвергнет их).

## Кадровая пара и HIRE

Для LEAVE с kind `отпуск`/`без содержания` → VACATION, `увольнение` → DISMISSAL. Иные заявления не порождают обязательную пару. После HR-подписи позиции 3 заявление workflowVersion=2 → «Подготовка приказа»; директорский шаг приостановлен. Кнопка personnel-order доступна HR/DIRECTOR, а среди HR — кадровику, реально обработавшему этап (userId или actedById). Проверяются подпись основания/статус/HR-step. Источники: backend/src/documents/personnel-workflow.ts:6–10; backend/src/documents/documents.service.ts:308–354; backend/src/documents/document-workflow.service.ts:535–539,611–618.

Создаётся/обновляется HR_CHANGE с sourceDocumentId/sourceHash, теми же Person/отделом/датами, hrKind и leaveKind. Существующий неизменённый приказ переиспользуется, изменённый возвращённый черновик обновляется из новой основы. Отправка/подпись сверяет hash, сотрудника, отдел, вид и даты; VACATION также endDate/leaveKind. Источники: backend/src/documents/documents.service.ts:355–433; backend/src/documents/personnel-workflow.ts:13–61.

Кадровик заполняет приказ и подписывает авторский этап → приказ «На подпись», заявление снова «На подпись», активируется тот же директор. Директор обязан сначала подписать заявление (приказ уже должен быть подготовлен и подписан кадровиком), затем приказ. Проверки/решения пары блокируют строку заявления для согласованности. Возврат приказа оставляет подписи заявления и переводит его с «На подпись» в «Подготовка приказа»; финальный отказ распространяется на ожидающее заявление. Возврат заявления помечает незавершённый приказ возвращённым/отказанным. Источники: backend/src/documents/document-workflow.service.ts:484–491,540–577,686–723; backend/src/documents/documents.service.ts:932–1018.

HIRE не требует заявления: автор HR/DIRECTOR → BRANCH_DIRECTOR. Новый сотрудник создаётся атомарно с черновиком; hireRequired=true ещё не приём. Финальная проверенная подпись HR_CHANGE/HIRE в той же транзакции вызывает completeEmployeeAdmission: проверка предыдущего приёма/ИИН/профиля, обновление Person (active, hireRequired=false, отдел, должность), EmployeeAdmission и одна приветственная публикация с детерминированным ID. Это **не** автоматическая активация пользовательского аккаунта. Источники: backend/src/documents/documents.service.ts:644–721; backend/src/documents/document-workflow.service.ts:718–724; backend/src/documents/employee-admission.ts:6–115.

## Подписываемый payload и внешняя G03

Submit фиксирует форматированный JSON (`JSON.stringify(..., null, 2)`) с workflowVersion=2, documentId/sourceDocumentId/sourceHash, type/number/date/subject, employee/employeeId, department/departmentId, author, approver/approverId, approvalRoute (position,userId,name,role,days), submittedAt, comment/amount/startDate/endDate/destination, data, lines (name,employee,quantity,price,total,comment), attachments (name,sha256). SHA-256 считается от точных UTF-8 байтов content. Создаются pending-шаги и DocumentSigning; повторная отправка заменяет snapshot/steps и очищает прежний финальный CMS/verification. Источник: backend/src/documents/document-workflow.service.ts:290–448.

GET signing возвращает **Base64 от UTF-8 JSON**, hash — hex SHA-256, cms предыдущей финальной подписи или null. Подписывать исходные байты после корректного декодирования, не base64-текст, не hash, не локально пересобранный JSON/PDF. POST sign ждёт attached CMS в каноническом Base64 (≤250000 символов, без PEM/пробелов/переносов) и hash длиной ровно 64 символа; DTO не проверяет hex регуляркой, но сервис требует точное совпадение. Сайт нормализует CMS/PKCS7 и бинарный CMS до транспорта: frontend/src/utils/cms.ts:1–25. Источники: backend/src/documents/dto/workflow.dto.ts:24–38; backend/src/documents/document-workflow.service.ts:454–512.

Проверка на backend: наличие собственного ИИН подписанта, ровно один действительный подписант, соответствие исходного content и ИИН. При NCANODE_URL используется `/cms/extract` + `/cms/verify`, статус цепочки/ключ SIGN и подтверждённый отзыв OCSP/CRL. Иначе fallback на `https://ezsigner.kz/checkSign` + `extractSrc`, проверяются сертификат/подпись/метка времени и извлечённые байты. Недоступность/неверный ответ провайдера → 503, неуспешная проверка → 400; подпись и продвижение не сохраняются до верификации и транзакционных перепроверок. **configured() всегда true**, поэтому verificationConfigured не является health-check. Источник: backend/src/documents/signature-verifier.service.ts:41–49,52–121,124–201.

**G03 остаётся внешней незавершённой интеграцией.** Мобильный провайдер, attached CMS/возврат в приложение и реальные устройства/сертификаты здесь не выбраны и не испытаны. Закрытый ключ и пароль не передавать порталу. Отмена выбора ключа, уход в фон, timeout или callback от внешнего приложения не равны успешной подписи: успех только после ответа sign/повторного чтения серверного этапа. После возврата в приложение сверить userId/сеанс, Document/status/approvalAccess и hash; устаревшую подготовленную подпись отбросить. Настоящие CMS/content/ИИН и токены не логировать и не класть в открытое хранилище.

## Ошибки и расхождения с прежними описаниями

- 400: неверный DTO/UUID/лишнее поле, полнота/маршрут/конфликт дат, отсутствующий snapshot/старый hash, нет ИИН/невалидная CMS/сертификат, недоступное вложение, незавершённый предыдущий этап/приказ, конкурентное действие submit/sign/reject. Показывать issues полей, иначе message; тело может иметь message строкой/массивом, поля error/statusCode не считать единственной схемой.
- 403: не автор/не тот этап/отсутствующее замещение/запрет HR/выход за область, смена аккаунта во время проверки; принудительная смена временного пароля также возможна на уровне auth. Обновить me/карточку, не трактовать каждый 403 как истёкший сеанс.
- 404: Document вне accessWhere/не найден; P2025 вне специальной обработки. 409: устаревший PATCH, конфликт ИИН/уникальных связей. 503: внешний verifier. Сеть/5xx — неизвестный исход, не автоматический повтор мутации; сохранить защищённый ввод и сверить сервер.

Источники: backend/src/documents/documents.service.ts:297–354,644–686,781–809,850–918,982–985; backend/src/documents/document-workflow.service.ts:97–99,259–286,454–512,518–601,641–644; backend/src/common/prisma-exception.filter.ts:22–35.

| Описание/тип | Уточнение по текущему коду |
|---|---|
| WORKFLOWS перечисляет базовые статусы | Дополнить «Подготовка приказа», без которой кадровая пара не реализуется |
| Frontend позволяет Partial<CreateDocumentDto> при PATCH | Сервер запрещает менять статус/тип/участников; ключ/newEmployee вообще не входят в Update DTO |
| Frontend принимает ручных согласующих | DTO совместим, сервис их игнорирует; route только серверный |
| verificationConfigured означает готовую проверку | Всегда true; доступность/настоящая подпись не проверены |
| Старые маршруты сохраняются | Снимок не переписывается, однако sign явно запрещает маршрут с <2 шагами; старый документ может потребовать возврата/новой отправки |
| docs/document-signing.md:9: автоматическое изменение карточки не входит | Уже есть отдельное исключение HIRE: completeEmployeeAdmission изменяет Person при финальной подписи; автоматическую мутацию по любому HR_CHANGE не обещать |
| «Отпуск только после подписания пары» | confirmedAbsences требует обе проверенные подписи, **если связанный приказ существует**; для legacy `personnelOrder:null` есть исключение. Фильтр LEAVE учитывает отпуск/больничный, но не «без содержания», хотя кадровая пара для него строится |
| Preflight равен гарантии готовности | Не резервирует версию; submit повторяет проверки, но не принимает клиентский token версии |

Источники расхождений: backend/src/documents/document-workflow.service.ts:114–115,234–265,495–498,718–724; backend/src/timesheet/confirmed-absence.util.ts:17–58; остальные ссылки выше. Внешние сведения о текущем сертификате/миграциях/доступности из старой docs/document-signing.md не принимались за результат A02. Исправление выявленных серверных различий требует отдельного согласованного scope; здесь описано фактическое поведение.

## Проверки и пределы результата

- [documents-tests.txt](../../../outputs/mobile/A02/documents-tests.txt): 16 suites, 125 passed; маршруты/полнота, права/замещение, гонки и hash, запрет обхода через PATCH/advance, суммы, DTO и verifier с подменёнными БД/fetch.
- [absence-tests.txt](../../../outputs/mobile/A02/absence-tests.txt): 1 suite, 2 passed; подтверждённые периоды и фильтр связанного приказа.
- [http-guards.json](../../../outputs/mobile/A02/http-guards.json): все 16 маршрутов реального localhost API без токена → 401; мутации обработчика не выполнялись. Это проверка guard, не бизнес-успехов/DTO за guard.
- [verification.json](../../../outputs/mobile/A02/verification.json): исходники неизменны, ссылки/номера строк проверены, STATUS изменён только во вводной строке и A02.
- Реальные create/submit/sign/reject/HIRE и сквозная кадровая пара на БД не запускались: нет выделенной среды с откатом и действующего тестового сертификата/аккаунтов. Не выполнялись внешние вызовы ezSigner/NCANode. Unit tests не доказывают готовность ЭЦП/Android/iOS; мобильная интеграция остаётся G03/S21/Q01–Q03.
