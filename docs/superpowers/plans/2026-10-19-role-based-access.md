# Роли и доступ в портале — план реализации

> **Для исполнителя:** перед работой применить `superpowers:subagent-driven-development` (рекомендуемый вариант) или `superpowers:executing-plans`. Выполнять задачи по порядку; шаги отмечать `- [ ]`.

**Цель:** Реализовать разные панели и доступ к данным для восьми ролей портала, включая отдельного администратора, который назначает бизнес-роли.

**Архитектура:** Backend хранит единую политику возможностей и текущую область пользователя, проверяет каждое API-действие и ограничивает выборки данных. `/auth/me` и ответы авторизации передают возможности интерфейсу, который фильтрует меню и маршруты; сервер остаётся решающим уровнем доступа. Отдельный раздел ADMIN управляет аккаунтами, карточками сотрудников, подразделениями и ролями.

**Стек:** NestJS, Prisma, PostgreSQL, Jest; React, TypeScript, React Router, Zustand; существующие Node `node:test` проверки frontend.

**Спецификация:** [2026-10-19-role-based-access-design.md](../specs/2026-10-19-role-based-access-design.md)

## Общие ограничения

- `ADMIN` отделён от бизнес-роли `DIRECTOR` и явно получает полный доступ и управление аккаунтами.
- `DIRECTOR` и `DEPUTY` имеют обзор компании; `BRANCH_DIRECTOR` ограничен своим филиалом и его дочерними подразделениями; `MANAGER` — назначенным подразделением.
- `HR` и `ACCOUNTING` получают только функциональные полномочия, зафиксированные матрицей доступа.
- `NONE` видит общую информацию компании и собственные данные; роль из публичной регистрации полномочий не выдаёт.
- Проверки и фильтры данных обязательны на backend; фильтрация UI не заменяет их.
- Смена роли/подразделения, активация и административные изменения записываются в аудит.
- Последнего активного ADMIN нельзя удалить, выключить или лишить роли.
- Начальный ADMIN создаётся только контролируемым bootstrap-процессом, не открытой регистрацией.
- Сохранить несвязанные пользовательские изменения в рабочем дереве; коммитить только явно относящиеся к задаче файлы.
- После зелёной проверки каждой задачи фиксировать её отдельным commit из явно выбранных task files; исходные изменения рабочего дерева не включать.

## Фокус review

1. Подмена `role`, `departmentId` или `personId` в запросе не расширяет доступ; неприкреплённый руководитель получает пустую область/отказ.
2. Смена роли администратором действует сразу на следующих запросах и не оставляет старые права в JWT или frontend-кэше.
3. Регистрация с поддельным `role: ADMIN` создаёт только неактивную заявку без полномочий.
4. ADMIN-операции не позволяют отключить/понизить последнего активного администратора, даже при конкурентном запросе.
5. Прямой URL и видимость меню используют один набор возможностей; скрытая ссылка не является единственной защитой маршрута/API.

---

### Задача 1: Зафиксировать матрицу возможностей и область данных

**Файлы:**
- Изменить: `backend/prisma/schema.prisma`
- Создать: `backend/prisma/migrations/<timestamp>_add_admin_role/migration.sql`
- Изменить: `frontend/src/types/index.ts`
- Изменить: `backend/src/auth/role-policy.ts`
- Создать: `backend/src/auth/data-scope.ts`
- Создать: `backend/src/auth/role-policy.spec.ts`
- Создать: `backend/src/auth/data-scope.spec.ts`
- Создать: `frontend/src/utils/permissions.ts`
- Создать: `frontend/tests/roles.test.mjs`

**Интерфейсы:**
- Backend `PortalPermission` — union фиксированных строк: `dashboard:personal`, `dashboard:area`, `dashboard:functional`, `dashboard:company`, `news:read`, `notifications:read`, `documents:self`, `documents:department`, `documents:company`, `documents:approve`, `people:read`, `people:manage`, `people:sensitive`, `finance:read`, `finance:manage`, `timesheet:read`, `timesheet:manage`, `attendance:review`, `planning:manage`, `reports:read`, `meetings:manage`, `directories:manage`, `audit:read`, `integrations:manage`, `community:manage`, `users:manage`.
- `permissionsForRole(role: UserRole): readonly PortalPermission[]` задаёт карту ролей; `ADMIN` получает весь список, ни одна числовая иерархия не наследует `users:manage`.
- `hasPermission(role: UserRole, permission: PortalPermission): boolean` — общий backend-предикат.
- `ScopeUser = Pick<RequestUser, 'userId' | 'role' | 'personId' | 'departmentId'>`; `DepartmentNode = { id: string; parentId: string | null }`.
- `AccessScope` — union `{ kind: 'company' } | { kind: 'department'; departmentId: string; includeDescendants: boolean } | { kind: 'self'; userId: string; personId: string | null } | { kind: 'unassigned'; userId: string }`.
- `dataScopeForUser(user: ScopeUser): AccessScope` возвращает компанию для `ADMIN`/`DIRECTOR`/`DEPUTY`, дерево подразделения для `BRANCH_DIRECTOR`, только назначенное подразделение для `MANAGER`, `self` для `NONE`; для руководителя без подразделения — `unassigned`.
- `departmentIdsForScope(scope: AccessScope, tree: readonly DepartmentNode[]): readonly string[] | null` возвращает null для company, подразделение и потомков филиала, только root для менеджера, пустой массив для self/unassigned.
- `dataScopeForUser()` возвращает company для HR/ACCOUNTING только в дополнение к проверке конкретного функционального permission; наличие company scope не даёт им универсального доступа.
- Зафиксировать маршрутную матрицу: ADMIN — все разделы; DIRECTOR/DEPUTY — все бизнес-разделы, без управления ролями; BRANCH_DIRECTOR/MANAGER — рабочие функции своего scope; HR — кадры, персонал, отпуска и настройки рабочего времени; ACCOUNTING — финансы и финансовые документы; NONE — обзор, новости, уведомления и собственные документы/запросы.
- Конкретное назначение dashboard permissions: NONE=`dashboard:personal`; BRANCH_DIRECTOR/MANAGER=`dashboard:area`; HR/ACCOUNTING=`dashboard:functional`; DIRECTOR/DEPUTY=`dashboard:company`; ADMIN получает все четыре.
- Остальные назначенные permissions: DIRECTOR/DEPUTY получают business permissions, но не `users:manage`; HR — people/read+manage+sensitive, HR/leave docs, timesheet/read+manage и attendance/review; ACCOUNTING — finance/read+manage, financial docs и reports; BRANCH_DIRECTOR/MANAGER — department docs, people/read, timesheet/read+manage, attendance/review, planning, area reports, meetings/community в scope; NONE — self docs, notifications/read и news/read.
- Frontend `can(permission, permissions)` читает только серверный массив permissions; повторной role-to-permission карты во frontend нет.
- Frontend объявляет `PortalPermission` как строковый API key type; backend остаётся источником допустимого набора ключей.

- [ ] **Шаг 1: Добавить падающие unit-тесты политики ролей**
  - В `role-policy.spec.ts` проверить каждую роль: ADMIN получает всё; DIRECTOR/DEPUTY — company dashboard и business permissions, но не users/manage; BRANCH_DIRECTOR/MANAGER — area dashboard и department permissions; HR — functional dashboard и кадровые permissions; ACCOUNTING — functional dashboard и finance permissions; NONE — personal dashboard, новости/уведомления и self docs без управленческих permissions.
  - В `data-scope.spec.ts` проверить company, ветку филиала, точное подразделение, self и unassigned.
  - Во `frontend/tests/roles.test.mjs` проверить helper `can()` и фильтрацию навигационных групп по переданному массиву permissions без повторной матрицы ролей.
- [ ] **Шаг 2: Запустить тесты и подтвердить, что они падают**
  - `npm --prefix backend test -- --runInBand src/auth/role-policy.spec.ts src/auth/data-scope.spec.ts`
  - `node --test frontend/tests/roles.test.mjs`
- [ ] **Шаг 3: Реализовать типы и предикаты в `role-policy.ts` и `data-scope.ts`**
  - Сначала добавить `ADMIN` в Prisma enum и frontend `UserRole` через additive migration, затем сгенерировать Prisma client; существующие строки остаются неизменными.
  - Ролевые карты и scope должны соответствовать матрице выше.
- [ ] **Шаг 4: Повторно запустить эти тесты**
  - Те же команды; ожидание: PASS.

### Задача 2: Добавить роль ADMIN и безопасный bootstrap

**Файлы:**
- Изменить: `backend/prisma/schema.prisma`
- Создать: `backend/prisma/migrations/<timestamp>_add_admin_role/migration.sql`
- Изменить: `backend/src/config/environment.ts`, `backend/.env.example`, `backend/src/auth/auth.service.ts`, `backend/scripts/set-admin-password.ts`
- Изменить: `backend/src/config/environment.spec.ts`
- Изменить: `frontend/src/utils/auth.ts`, `frontend/src/components/Layout.tsx` (только отображаемое имя роли)
- Создать: `backend/src/auth/auth.service.spec.ts`

**Интерфейсы:**
- Prisma enum `UserRole` добавляет `ADMIN`; существующие сохранённые значения не меняются.
- Bootstrap при пустой таблице пользователей создаёт пользователя роли `ADMIN` только из заданных `ADMIN_EMAIL` и `ADMIN_PASSWORD`; при отсутствии параметров завершает запуск с понятной ошибкой вместо небезопасного пароля по умолчанию.
- Для существующей базы без ADMIN скрипт `set-admin-password.ts` требует явные email и пароль существующего пользователя, назначает ADMIN один раз, отказывается создавать неизвестный аккаунт и отказывается менять роль при уже существующем ADMIN.
- Тип `UserRole` frontend включает `ADMIN`.

- [ ] **Шаг 1: Добавить тесты миграционной совместимости и bootstrap**
  - Тесты подтверждают, что существующие аккаунты не повышаются до ADMIN, пустая база с настройками создаёт ровно одного ADMIN, пустая база без секретов получает явную ошибку.
- [ ] **Шаг 2: Запустить `auth.service.spec.ts` и убедиться, что новые сценарии падают**
- [ ] **Шаг 3: Добавить enum-значение, миграцию и контролируемое первичное назначение ADMIN**
  - Не создавать ADMIN через seed с известным паролем; локальный ADMIN использует те же явно заданные bootstrap-параметры. Утилита первичного назначения работает только с существующим аккаунтом и не имеет пароля/email по умолчанию.
- [ ] **Шаг 4: Запустить тест и миграционную проверку**
  - `npm --prefix backend test -- --runInBand src/auth/auth.service.spec.ts`
  - `npm --prefix backend run db:generate`
  - Проверить, что миграция только добавляет enum-значение и не меняет текущие роли пользователей.

### Задача 3: Передавать актуальные permissions и scope текущего пользователя

**Файлы:**
- Изменить: `backend/src/auth/interfaces/request-user.interface.ts`, `backend/src/auth/strategies/jwt.strategy.ts`, `backend/src/auth/auth.service.ts`, `backend/src/auth/auth.controller.ts`
- Изменить: `frontend/src/types/index.ts`, `frontend/src/api/auth.ts`, `frontend/src/store/auth.ts`, `frontend/src/App.tsx`
- Создать: `backend/src/auth/auth-session.spec.ts`

**Интерфейсы:**
- `RequestUser` включает `userId`, `email`, актуальную `role`, `personId: string | null`, `departmentId: string | null`.
- `AuthUser` в login/me включает текущие `permissions: PortalPermission[]`, `personId`, `departmentId`; права вычисляются backend-ом из роли.
- Во frontend `AuthUser.permissions` — `string[]`, а `PortalPermission` — alias строкового API ключа; ролевую матрицу не копировать.
- `JwtStrategy.validate()` загружает активный аккаунт, текущую роль и привязку Person/Department из БД; права не берутся из устаревшего JWT.
- `/auth/me` возвращает один и тот же `AuthUser` контракт, что и login.

- [ ] **Шаг 1: Добавить падающие тесты текущей сессии**
  - Проверить `/me` и `validate`: новая роль после изменения в БД немедленно меняет permissions; отключённый аккаунт не получает сессию; непривязанный пользователь получает `personId/departmentId = null`.
- [ ] **Шаг 2: Запустить новые тесты, убедиться, что они падают**
- [ ] **Шаг 3: Ввести общий `AuthUser` backend response и frontend состояние**
  - Смена или очистка токена очищает также старого пользователя/permissions; после изменения аккаунта запрос `/me` обновляет auth store.
- [ ] **Шаг 4: Повторно запустить тесты и frontend typecheck**
  - `npm --prefix backend test -- --runInBand src/auth/auth-session.spec.ts`
  - `npm --prefix frontend run build`

### Задача 4: Перевести регистрацию и управление аккаунтами на ADMIN

**Файлы:**
- Изменить: `backend/src/auth/dto/register.dto.ts`, `backend/src/auth/auth.controller.ts`, `backend/src/auth/auth.service.ts`
- Изменить: `backend/src/users/users.controller.ts`, `backend/src/users/users.service.ts`, `backend/src/users/dto/create-user.dto.ts`, `backend/src/users/dto/update-user.dto.ts`
- Изменить: `backend/src/users/users.module.ts` (импортировать `AuditModule`)
- Создать/изменить: `backend/src/users/users.service.spec.ts`, `backend/src/users/users.controller.spec.ts`
- Создать: `frontend/src/pages/UserAdmin.tsx`, `frontend/src/api/users.ts`
- Изменить: `frontend/src/components/MeetingModal.tsx`, `frontend/src/pages/Meetings.tsx` (использовать assignable users, не административный полный список)
- Изменить: `frontend/src/router/index.tsx`, `frontend/src/router/pages.ts`, `frontend/src/router/sections.ts`, `frontend/src/components/Layout.tsx`, `frontend/src/pages/Register.tsx`, `frontend/src/api/auth.ts`

**Интерфейсы:**
- Публичный `POST /auth/signup` принимает `{ name, email, password }`, сохраняет `role: NONE`, `isActive: false`; присланное дополнительное `role` не влияет на запись.
- `GET /users` (только ADMIN) возвращает аккаунты с person/departments для очереди заявок.
- Добавить `GET /users/assignable` с минимальными полями `{ id, name, role }` активных пользователей; существующие Meeting selectors переходят на этот метод.
- `GET /users/:id` разрешён владельцу аккаунта или ADMIN; посторонний пользователь не может просматривать произвольную запись.
- `PATCH /users/:id` (только ADMIN) принимает `role`, `isActive`, `personId`; сервер проверяет существующую Person, уникальную связь user/person и назначение подразделения из карточки сотрудника.
- UI `/users` показывает заявки и активные аккаунты; действия: привязать карточку, назначить бизнес-роль, активировать/приостановить, сохранить.
- Все изменения выполняются в транзакции и пишут audit log с инициатором, прошлой/новой ролью, аккаунтом и подразделением.
- Менять собственную роль/доступ запрещено; нельзя отключить/удалить/понизить последнего активного ADMIN.

- [ ] **Шаг 1: Написать падающие backend-тесты DTO, регистрации, ADMIN guard и аудита**
  - Проверить spoofed `role: ADMIN` на signup, запрещённые запросы к `/users` не-ADMIN, валидную/невалидную person-связь, событие аудита, self-demotion и последнего ADMIN.
- [ ] **Шаг 2: Запустить `users.service.spec.ts` и `users.controller.spec.ts`, подтвердить падение новых сценариев**
- [ ] **Шаг 3: Реализовать signup и административные операции**
  - Удалить неиспользуемый `POST /auth/register`; создание пользователя и назначение роли идут через ADMIN-only `/users` service.
  - Ограничение последнего ADMIN выполнить транзакционно с блокировкой/атомарным условием.
- [ ] **Шаг 4: Добавить экран `/users` и убрать выбор полномочной роли из публичной регистрации**
  - Новый signup UI сообщает «Заявка отправлена, роль назначит администратор».
- [ ] **Шаг 5: Повторно запустить тесты и проверить build frontend/backend**

### Задача 5: Ограничить документы и кадровые данные

**Файлы:**
- Создать: `backend/src/auth/guards/permissions.guard.ts`, `backend/src/auth/decorators/permissions.decorator.ts`
- Изменить: `backend/src/auth/auth.module.ts`, `backend/src/auth/guards/roles.guard.ts`, `backend/src/auth/decorators/roles.decorator.ts`
- Изменить: `backend/src/documents/documents.service.ts`, `backend/src/documents/document-workflow.service.ts`
- Изменить: `backend/src/people/people.controller.ts`, `backend/src/people/people.service.ts`
- Изменить: `backend/src/users/users.controller.ts` (self-read для `GET /users/:id`)
- Изменить тесты: `backend/src/documents/document-workflow.service.spec.ts`, `backend/src/people/people-card.spec.ts`; создать `backend/src/documents/documents.service.spec.ts` и `backend/src/people/people-access.spec.ts`

**Интерфейсы:**
- `@Permissions(...permissions: PortalPermission[])` добавляет capability guard поверх JWT; ADMIN проходит все permission проверки через явный policy.
- `PermissionsGuard` регистрируется в `AuthModule`; существующие `@Roles` endpoints переводятся на явные permissions, а узкие ролевые workflow остаются только с отдельным тестом.
- Сервисные методы используют `RequestUser` и `AccessScope`; scope никогда не принимается из query/body.
- Documents: NONE читает собственные/назначенные документы; MANAGER/BRANCH_DIRECTOR видят свою область; DIRECTOR/DEPUTY/ADMIN видят все документы в рамках business policy; HR и ACCOUNTING видят только документы типов своей функции.
- People: NONE видит разрешённую часть своей карточки; HR имеет кадровый доступ и чувствительные поля; руководители видят только карточки своей области без зарплатных/чувствительных полей; остальные роли видят только разрешённые общие сведения.
- Изменения реквизитов заявки проверяют право на конкретный документ, а не только право открыть список.

- [ ] **Шаг 1: Написать падающие тесты области documents и people**
  - Проверить чужой document/person ID, прямое перечисление чужой области, sensitive fields и разрешённый доступ HR/менеджера/директора/ADMIN.
- [ ] **Шаг 2: Запустить только новые доменные тесты и подтвердить падение**
- [ ] **Шаг 3: Перенести документы и карточки на permissions и AccessScope**
- [ ] **Шаг 4: Повторно запустить затронутые тесты**
  - Ожидание: чужая запись не раскрывается через get/list/update; поведение 403/404 сохраняет существующий API-контракт.

### Задача 6: Ограничить операции, табель, планирование и отпуска

**Файлы:**
- Изменить: `backend/src/operations/operations.service.ts`, `backend/src/operations/planning.service.ts`
- Изменить: `backend/src/timesheet/timesheet.controller.ts`, `backend/src/timesheet/timesheet.service.ts`, `backend/src/vacations/vacations.controller.ts`, `backend/src/vacations/vacations.service.ts`
- Изменить тесты: `backend/src/operations/operations.service.spec.ts`, `backend/src/operations/planning.service.spec.ts`, `backend/src/timesheet/timesheet-attendance.spec.ts`; создать `backend/src/timesheet/timesheet-access.spec.ts`, `backend/src/vacations/vacations-access.spec.ts`.

**Интерфейсы:**
- `departmentWhere(scope)` ограничивает review, schedules, time sheets, vacations и расходы exact department или descendants филиала.
- NONE может читать только собственную посещаемость/отпуска и не может review, закрыть/переоткрыть табель, планировать сотрудников или править чужие записи.
- ACCOUNTING может работать с финансовыми advance/expense flows, не получая кадровые/СКУД сведения; HR имеет только утверждённые кадровые/timekeeping действия.
- Клиентский `departmentId` является фильтром внутри разрешённой области, а не источником полномочий.

- [ ] **Шаг 1: Добавить падающие тесты подмены departmentId и собственных/чужих records**
- [ ] **Шаг 2: Запустить тесты operations, planning, timesheet и vacations, подтвердить падение новых сценариев**
- [ ] **Шаг 3: Перенести domain queries/actions на `AccessScope`/`PortalPermission` и ограничить агрегаты**
- [ ] **Шаг 4: Повторно запустить тесты; подтвердить 403/404 или пустой результат без утечки чужих данных**

### Задача 7: Ограничить справочники, аудит и коммуникационные API

**Файлы:**
- Изменить: `backend/src/organizations/organizations.controller.ts`, `backend/src/departments/departments.controller.ts`, `backend/src/audit/audit.controller.ts`, `backend/src/audit/audit.service.ts`, `backend/src/integrations/integrations.controller.ts`, `backend/src/hikcentral/hikcentral.controller.ts`, `backend/src/upload/upload.controller.ts`
- Изменить: `backend/src/community/community.controller.ts`, `backend/src/community/community-calls.controller.ts`, `backend/src/meetings/meetings.controller.ts`, `backend/src/news/news.controller.ts`, `backend/src/global-tasks/global-tasks.controller.ts`, `backend/src/catalog/catalog.controller.ts`
- Изменить: `frontend/src/pages/Community.tsx`, `frontend/src/utils/roles.ts` (перенести проверку публикации/удаления новостей на permission helper)
- Изменить: `backend/src/departments/departments.service.spec.ts`, `backend/src/community/community-permissions.spec.ts`, `backend/src/community/community-calls.service.spec.ts`.
- Создать: `backend/src/audit/audit.service.spec.ts`, `backend/src/integrations/integrations.service.spec.ts`, `backend/src/organizations/organizations.service.spec.ts`, `backend/src/meetings/meetings.service.spec.ts`, `backend/src/news/news.service.spec.ts`, `backend/src/global-tasks/global-tasks.service.spec.ts`, `backend/src/catalog/catalog.service.spec.ts`, `backend/src/upload/upload.controller.spec.ts`, `backend/src/hikcentral/hikcentral.controller.spec.ts`, `backend/src/community/community-calls.controller.spec.ts`.

**Интерфейсы:**
- Все authenticated read/write endpoints декларируют `PortalPermission` и пропускают ADMIN через общий guard; публичные auth/health endpoints остаются публичными.
- Структурные справочники доступны для чтения согласно роли; изменение структуры ограничено `directories:manage`.
- Audit list требует `audit:read`; публичный `POST /audit` удаляется, внутренние события пишутся `AuditService.log()` от `RequestUser`, роль инициатора никогда не берётся из клиентского DTO.
- Community permissions для каналов остаются объектными и объединяются с новой role capability policy; rank-based `MANAGER_PLUS` не используется.
- Все frontend/backend потребители `isManagerPlus` переходят на `community:manage` до удаления rank-based helper из обеих `roles.ts`/`role-policy.ts`.
- Общие новости разрешено читать всем авторизованным, публикация/изменение проверяются отдельной capability.

- [ ] **Шаг 1: Добавить падающие controller/service тесты на каждый защищаемый read/write и подмену audit role**
- [ ] **Шаг 2: Запустить соответствующие domain tests и подтвердить падение новых сценариев**
- [ ] **Шаг 3: Перенести guards и действия на permissions; запретить клиентское создание привилегированных audit-событий**
- [ ] **Шаг 4: Запустить все затронутые domain tests и проверить, что ADMIN остаётся полным администратором**

### Задача 8: Ограничить страницы и навигацию по тем же permissions

**Файлы:**
- Изменить: `frontend/src/router/sections.ts`, `frontend/src/router/index.tsx`, `frontend/src/router/pages.ts`
- Изменить: `frontend/src/components/ProtectedRoute.tsx`, `frontend/src/components/Layout.tsx`, `frontend/src/components/SectionNavigation.tsx`
- Изменить: `frontend/src/types/index.ts`, `frontend/src/utils/permissions.ts`, `frontend/src/store/auth.ts`
- Создать: `frontend/tests/navigationRoles.test.mjs`

**Интерфейсы:**
- `PortalPage` получает `permission: PortalPermission` или `anyOf: PortalPermission[]` для существующего пути `/advances`, который находится в двух разделах; все страницы/секции размечены по матрице из задачи 1.
- `can(permission: string, permissions: readonly string[]): boolean` использует выданные сервером permissions; роль не определяет отдельную frontend-матрицу.
- `PermissionRoute({ permission?, anyOf?, children })` при запрещённом deep link показывает экран «Нет доступа» и ссылку на первый разрешённый раздел; для `/` использует разрешённый обзор.
- `Layout` и `SectionNavigation` фильтруют страницы/разделы по `can()`; пустые секции не рендерятся.

- [ ] **Шаг 1: Добавить падающие Node tests фильтрации секций и direct route**
  - Проверить NONE не видит `/people`, `/reports`, `/integrations`; HR видит кадровые разделы, но не финансы; ACCOUNTING видит finance; ADMIN видит все.
- [ ] **Шаг 2: Запустить `node --test frontend/tests/navigationRoles.test.mjs` и подтвердить падение**
- [ ] **Шаг 3: Добавить permission metadata, helper и одинаковую фильтрацию меню/роутов**
- [ ] **Шаг 4: Повторно запустить тест и `npm --prefix frontend run build`**

### Задача 9: Сделать разные панели управления

**Файлы:**
- Изменить: `frontend/src/pages/Dashboard.tsx`, `frontend/src/api/operations.ts`, `frontend/src/api/documents.ts`, `frontend/src/api/timesheet.ts`
- Создать: `frontend/src/utils/dashboard.ts`
- Создать: `frontend/tests/dashboardRoles.test.mjs`
- Изменить: `backend/src/operations/operations.controller.ts`, `backend/src/operations/operations.service.ts`, `backend/src/operations/operations.service.spec.ts`, чтобы dashboard-агрегаты возвращали только разрешённую область.

**Интерфейсы:**
- В Dashboard выбираются блоки по permissions: company metrics (`dashboard:company`), функции HR/бухгалтерии, подразделенческая сводка и personal workspace (`dashboard:personal`).
- `dashboardBlocksForPermissions(permissions: readonly string[]): DashboardBlock[]` в `frontend/src/utils/dashboard.ts` возвращает именованные блоки персонального, подразделенческого, функционального или общего обзора.
- `GET /operations/dashboard` с `OperationsService.dashboard(user: RequestUser): Promise<DashboardSummary>` возвращает только разрешённые счётчики и summary rows; `OperationsDashboardApi.getSummary()` типизирует ответ для React dashboard.
- Компания-широкие числа всегда поступают из backend query, уже ограниченного scope; фронтенд не вычисляет KPI по массиву чужих записей.
- NONE получает новости/общие объявления, свои задачи, уведомления, документы и ссылки на собственные заявления; не получает общий attendance, отчётные суммы или подразделенческую сводку.
- Руководитель получает показатели закреплённой области; HR/ACCOUNTING — только своей функции; ADMIN/DIRECTOR/DEPUTY — общую сводку компании.

- [ ] **Шаг 1: Добавить тесты состава dashboard для NONE, MANAGER, HR, ACCOUNTING, DIRECTOR и ADMIN**
  - Тесты фиксируют наличие и отсутствие конкретных блоков, не только заголовок роли.
- [ ] **Шаг 2: Запустить `node --test frontend/tests/dashboardRoles.test.mjs` и подтвердить падение**
- [ ] **Шаг 3: Сгруппировать dashboard-блоки по permissions и использовать безопасные агрегаты backend**
- [ ] **Шаг 4: Повторно запустить тест, frontend build и затронутые backend tests**

### Задача 10: Синхронизировать справку и выполнить контроль всего потока

**Файлы:**
- Изменить: `frontend/src/pages/About.tsx`, `docs/superpowers/specs/2026-10-19-role-based-access-design.md`
- Проверить: миграции Prisma, signup/login/me, admin users, API permissions, dashboard/navigation, актуальный diff.

- [ ] **Шаг 1: Обновить таблицу ролей в AboutPage под реализованную матрицу и новую роль ADMIN**
- [ ] **Шаг 2: Выполнить backend/frontend build и полный установленный lint/check набор для затронутых проектов**
- [ ] **Шаг 3: Выполнить относящиеся к изменениям backend unit/e2e и frontend `node --test` проверки**
- [ ] **Шаг 4: Проверить миграцию и ручные сценарии по всем ролям**
  - Сотрудник не видит управленческий dashboard и не получает чужие данные через URL/API.
  - Руководители получают только назначенную область; неподвязанный руководитель закрыт по scope.
  - HR/ACCOUNTING видят только согласованные функциональные данные.
  - ADMIN назначает роль/подразделение, видит все разделы, а аудит фиксирует изменения.
  - Регистрация с поддельной ролью не повышает права; изменение роли действует при следующем запросе.
- [ ] **Шаг 5: Просмотреть staged diff и фиксировать только файлы этой задачи**

## Передача реализации

Рабочее дерево уже содержит многочисленные незакоммиченные изменения, в том числе в auth, users, departments, documents, operations и frontend. Исполнителю необходимо сначала изучить текущий diff каждого планируемого файла и интегрировать изменения без отката/перезаписи пользовательской работы. Миграции и новые проверки добавлять поверх текущего состояния схемы.
