# A01. Текущий контракт входа и доступа

Проверено 26.11.2026 по рабочей копии main, HEAD ea82dc7976911aada2959a18d57873c314f09a2e (с существующими незакоммиченными изменениями). Пять обязательных исходников совпали с reference/source-hashes.json: [SHA-256](../../../outputs/mobile/A01/source-checks.json). Это контракт для дальнейшей реализации; Flutter в A01 не создаётся.

## HTTP и DTO

Все пути ниже относительно `/api`; JSON, защищённые методы используют `Authorization: Bearer <access_token>`. Глобальный ValidationPipe: whitelist + forbidNonWhitelisted + transform; лишние поля отклоняются с 400, включая переданную при signup роль. Ответы `/api` имеют `Cache-Control: private, no-store`. Источник: backend/src/main.ts:14–25,47–62; frontend/src/api/axios.ts:8–20.

| Метод и путь | Запрос | Успех | Доступ / источник |
|---|---|---|---|
| POST /auth/login | `email: string` непустой, ≤254; `password: string`; `demo?: boolean` | 201, AuthResponse | Публичный; auth.controller.ts:13–16, dto/login.dto.ts:9–19 |
| GET /auth/registration-options | Без тела | 200, массив `{id: string, name: string, organization: {id: string, name: string}}` | Публичный; auth.controller.ts:23–26, auth.service.ts:61–70 |
| POST /auth/signup | `email` IsEmail; `password` string ≥6; `name` string ≤200; `departmentId` UUID; `position?: string` ≤200 | 201, `{status: "pending"}`; токена нет | Публичный; auth.controller.ts:18–21, dto/register.dto.ts:10–28 |
| GET /auth/me | Без тела | 200, User ниже | JwtAuthGuard; auth.controller.ts:37–41 |
| POST /auth/change-password | `currentPassword` string ≤72; `newPassword` string 12–72 | 201, AuthResponse с новым токеном | JwtAuthGuard; auth.controller.ts:28–35, dto/change-password.dto.ts:3–11 |

В этой таблице сокращённые пути относятся к backend/src/auth/. Frontend-адаптер подтверждает все пять методов: frontend/src/api/auth.ts:4–14. POST 201 — стандарт Nest для этих обработчиков без переопределения статуса; успешные POST на работающем сервере не выполнялись.

`email` входа фактически принимает email **или служебный login**. Перед поиском trim; если есть `@`, ищется точный email без lowercase, иначе login приводится к lowercase. Не требовать email-формат на экране входа. Пароль не обрезать. LoginDto не устанавливает минимум или максимум длины пароля. Источник: backend/src/auth/auth.service.ts:112–164.

Signup обрезает email, name, position; пустое после trim имя запрещено. Подразделение должно существовать и не называться «Арендаторы»; options исключает такие подразделения и сортирует по организации/названию. Создаются неактивная учётная запись `role=NONE` и связанный Person с `status=active`, `portal=false`. Активность Person не означает активацию входа. Повтор signup не активирует существующую запись. Источник: backend/src/auth/auth.service.ts:61–109.

## AuthResponse и User

AuthResponse: `{access_token: string, user: User}`. Реальные поля User одинаковы в login/change-password и me:

| Поле | Фактический тип / смысл |
|---|---|
| id, email, name | string |
| login | string или null |
| mustChangePassword | boolean; при true доступны только me и change-password среди защищённых API |
| isActive | boolean; login/change-password возвращают true для обычного аккаунта; demo возвращает false |
| isDemo | boolean |
| role | DIRECTOR, DEPUTY, BRANCH_DIRECTOR, MANAGER, ACCOUNTING, HR, NONE, ADMIN |
| personId, departmentId | string или null; отсутствие связи не даёт расширенного доступа |
| permissions | массив строк разрешений из role-policy, см. карту ниже |

Источники: backend/src/auth/auth.service.ts:167–187,225–262; backend/src/auth/interfaces/request-user.interface.ts:3–9. `me` возвращает User напрямую, без обёртки и токена. Password/hash, credentialVersion, createdAt, updatedAt в этих ответах отсутствуют. Тип сайта `User` требует createdAt/updatedAt и не допускает null personId — это расхождение типизации, не реальные поля/ограничения wire-контракта (frontend/src/types/index.ts:5–19,75–78). Мобильную модель строить по серверному ответу.

JWT содержит sub, email, role, credentialVersion, опциональный demo, стандартные iat/exp. `expires_in`, refresh_token, sessionId в AuthResponse нет. Время жизни берётся из `JWT_EXPIRES_IN`; default и .env.example — `7d` (604800 секунд), допустимы положительные целые с суффиксом s/m/h/d. Фактическое значение запущенного сервера не проверялось: 7d нельзя объявлять гарантией окружения. Клиент ориентируется на exp и окончательный ответ сервера. Источники: backend/src/auth/auth.service.ts:239–248; backend/src/auth/auth.module.ts:17–25; backend/src/config/environment.ts:19–23,52–58; backend/.env.example:3.

## Пароли и жизненный цикл на сервере

- **Расхождение signup6 / change-password12:** регистрация принимает от 6 символов, без явного максимума/72-байтовой проверки; смена требует 12–72 символа и дополнительно ≤72 UTF-8 байт нового пароля. Не считать 72 символа равными 72 байтам. Общую политику сервер здесь не унифицирует. Источники: dto/register.dto.ts:14–16, dto/change-password.dto.ts:3–11, auth.service.ts:200–205 в backend/src/auth/.
- Bcrypt cost 10; смена требует правильный текущий пароль и отличающийся новый. Запись compare-and-set по старому hash и isActive; конкурентная смена возвращает 400. Сбрасывает mustChangePassword и увеличивает credentialVersion; новый токен содержит новую версию. Источник: backend/src/auth/auth.service.ts:190–222.
- JwtStrategy извлекает Bearer, проверяет подпись и срок, затем читает актуальную учётную запись из БД на каждом защищённом запросе. Неактивный/удалённый пользователь и несовпавшая credentialVersion → 401. Роль/personId/departmentId берутся из БД, роль внутри старого JWT не даёт прежние права. Источник: backend/src/auth/strategies/jwt.strategy.ts:20–71.
- При mustChangePassword=true защищённый доступ разрешён только для `GET /api/auth/me` и `POST /api/auth/change-password`; остальные защищённые запросы → 403. Публичные маршруты этим guard не защищены. Источник: backend/src/auth/strategies/jwt.strategy.ts:55–64.
- Demo существует только при DEV_FREE_LOGIN=true, для отдельных demo-идентичностей без Person; нельзя использовать как реальный мобильный вход. Production-конфигурация запрещает этот флаг. Demo login имеет побочный эффект upsert; в A01 не вызывался. Источники: backend/src/auth/auth.service.ts:113–143; backend/src/auth/strategies/jwt.strategy.ts:36–47; backend/src/config/environment.ts:38–46.

## Ошибки и безопасный повтор для будущего клиента

| Сценарий | Фактический ответ / обработка |
|---|---|
| Невалидный DTO, лишнее поле | 400; message может быть массивом validation errors |
| Нет пользователя, неверный пароль, обычный вход в demo | 401 `Invalid credentials`; ошибка формы, не сброс чужого текущего сеанса |
| Неактивный аккаунт при login | 401 `Account is disabled`; после signup показать ожидание активации, не выдавать токен |
| Пустое имя / недоступное подразделение | 400 `Введите имя.` / `Выберите существующее подразделение.` |
| Email занят | 409 `Email already registered`; гонка уникальности может дать 409 с общим русским сообщением |
| Нет/неверен/просрочен Bearer | 401; завершить только сеанс, токен которого отправлялся в запросе |
| Аккаунт выключен/удалён | 401 `Account is disabled or no longer exists` |
| Устарела credentialVersion | 401 `Пароль изменён. Войдите снова.` |
| Нужна смена временного пароля | 403 `Перед началом работы смените временный пароль.`; перейти к смене, не разлогинивать |
| Недостаточная роль | RolesGuard возвращает false → 403; скрыть недоступное действие, обновить me, не расширять роль |
| Неверный текущий пароль / повтор / UTF-8 >72 байт | 400 с сообщением из auth.service.ts:199–205 |
| Гонка смены пароля | 400 `Пароль уже изменён. Повторите вход.` |
| me не нашёл запись после guard | 401 `User not found` |
| Сеть, timeout, 5xx | Отдельное состояние недоступности; токен сохранить, защищённые операции до проверки не считать разрешёнными |

Источники ошибок: backend/src/auth/auth.service.ts:73–88,124–161,167–217; backend/src/auth/strategies/jwt.strategy.ts:44–64; backend/src/auth/guards/roles.guard.ts:10–27; backend/src/common/prisma-exception.filter.ts:27–37. Стандартное тело Nest содержит statusCode, message (строка/массив), обычно error; Prisma filter возвращает только statusCode/message. Не требовать наличия error и не использовать текст сообщения как стабильный машинный enum.

GET me/options допускают повтор по действию пользователя и ограниченный повтор при временной сетевой ошибке. POST автоматически не повторять: signup не идемпотентен, после потери ответа повтор может дать 409; предложить вход/ожидание или явный повтор без нового автоматического signup. Login повторять явно; после потери ответа change-password старый токен может уже быть отозван — предложить повторный вход с новым паролем, не зацикливать смену. Серверного requestId/идемпотентного replay у этих методов нет.

## Ограниченный fallback до G00

1. Один access_token в защищённом платформенном хранилище; пароль только в памяти запроса, без логирования. Не переносить localStorage сайта на телефон.
2. При запуске/возврате проверить me; при mustChangePassword открыть обязательную смену. При сетевой ошибке сохранить токен и дать повтор; роль и доступ брать из последнего подтверждённого me, не обещать offline-доступ к защищённым данным.
3. После login/change-password атомарно заменить token+user и поколение сеанса. Игнорировать поздние ответы старого поколения: и 401, и успешный me не должны разрушить/перезаписать новый аккаунт. Сайт уже сравнивает Authorization при 401: frontend/src/api/axios.ts:39–45; это ориентир для A06, не готовый мобильный код.
4. Выход пока локальный: очистить токен, пользовательский кэш/back stack, остановить фоновые запросы, обработать защищённые черновики по A07. Запросов `/auth/logout` и `/auth/refresh` нет; не вызывать их. Украденный действующий токен локальный выход не отзывает. Смена пароля уже отзывает все старые версии токена; отдельного списка устройств/точечного отзыва/refresh rotation ещё нет — G00.

Это требования к A06/S01–S04/G00, не заявленная реализация этих шагов. Backend и сайт в A01 не изменяются.

## Карта прав и области

Каждой роли автоматически добавлен `dashboard:personal`. NONE — авторизованный сотрудник. Меню использует permissions из me, но серверные guards и бизнес-правила остаются окончательными: RolesGuard проверяет точное вхождение текущей роли в @Roles, без иерархии и без автоматического ADMIN bypass (backend/src/auth/guards/roles.guard.ts:10–27). У auth/me и change-password нет RolesGuard. Не выводить право мутации только из доступа к экрану.

Области `dataScopeForUser`: DIRECTOR → company; NONE → self с nullable personId; прочие без departmentId → unassigned; прочие с departmentId → свой отдел, потомки только для BRANCH_DIRECTOR. `departmentIdsForScope`: company → null (без фильтра), self/unassigned → [], department → список ID. `leaderDepartmentIds` применяет фильтр только к MANAGER/BRANCH_DIRECTOR, для остальных возвращает null (не означает выдачу company). Источник: backend/src/auth/data-scope.ts:12–66. Поэтому общую область нельзя объявлять универсальным фильтром каждого сервиса; точный доступ к конкретной сущности проверяется её сервисом в соответствующем шаге.

Назначенный этап/замещение может дать доступ к отдельному документу, но не общую аналитику или company scope (SECURITY.md); подробный документный контракт относится к A02. DEPUTY и ADMIN не получают company автоматически. Должность не является ролью.

Ниже полная карта, вычисленная непосредственно через permissionsForRole; «+» означает присутствие в ответе. Источник: backend/src/auth/role-policy.ts:3–149; машиночитаемая копия: [permissions.json](../../../outputs/mobile/A01/permissions.json).

| Разрешение | NONE | ADMIN | MANAGER | BRANCH_DIRECTOR | HR | ACCOUNTING | DEPUTY | DIRECTOR |
|---|---|---|---|---|---|---|---|---|
| attendance:review | — | — | + | + | + | — | + | + |
| audit:read | — | — | — | — | — | — | + | + |
| community:manage | — | — | + | + | — | — | + | + |
| dashboard:area | — | — | + | + | — | — | — | — |
| dashboard:company | — | — | — | — | — | — | — | + |
| dashboard:functional | — | — | — | — | + | + | — | — |
| dashboard:personal | + | + | + | + | + | + | + | + |
| directories:manage | — | — | — | — | — | — | + | + |
| documents:approve | — | — | + | + | + | + | + | + |
| documents:company | — | — | — | — | — | — | — | + |
| documents:department | — | — | + | + | — | — | — | — |
| documents:hr | — | — | — | — | + | — | — | + |
| documents:self | + | + | — | — | + | + | + | — |
| finance:manage | — | — | — | — | — | + | + | + |
| finance:read | — | — | — | — | — | + | + | + |
| integrations:manage | — | + | — | — | — | — | + | + |
| meetings:manage | — | — | + | + | — | — | + | + |
| news:manage | — | — | — | — | — | — | + | + |
| news:read | + | + | + | + | + | + | + | + |
| notifications:read | + | + | + | + | + | + | + | + |
| people:manage | — | — | — | — | + | — | — | + |
| people:read | — | — | + | + | + | — | + | + |
| people:sensitive | — | — | — | — | + | — | — | + |
| planning:manage | — | — | + | + | — | — | + | + |
| reports:read | — | — | + | + | — | + | + | + |
| timesheet:manage | — | — | + | + | + | — | + | + |
| timesheet:read | — | — | + | + | + | — | + | + |
| users:manage | — | — | — | — | — | — | — | + |

## Фактическая проверка

- [auth-tests.txt](../../../outputs/mobile/A01/auth-tests.txt): 5 suites, 44 теста прошли; Prisma/JWT в unit tests замещены, это не успешная интеграция с БД.
- [contract-checks.json](../../../outputs/mobile/A01/contract-checks.json): реальные DTO, запрет лишней роли, 6/12 символов; strategy с mock БД — временный пароль, актуальная роль, старая версия credentials, удаление и отключение аккаунта.
- [http-checks.json](../../../outputs/mobile/A01/http-checks.json): работающий localhost API, 400 на пустой login, 401 для me без/с неверным токеном и смены без токена, 200 options. Сохранены только структура/число options, без списка подразделений. Записей в БД не выполнялось.
- Успешный реальный login/me/change-password и signup→активация не выполнялись: нет предоставленной тестовой учётной записи/отдельной среды с откатом. AuthResponse подтверждён исходниками и unit tests; реальные успешные ответы не выдуманы. Устройства и Flutter не проверялись, поскольку код приложения не создаётся в A01.
