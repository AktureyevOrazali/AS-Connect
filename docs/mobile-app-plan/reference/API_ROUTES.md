# API01. Найденные маршруты контроллеров

Источник — декораторы текущих файлов, не ответ работающего сервера. Общий prefix /api из backend/src/main.ts. Параметры, payload, guard и ответы обязательно смотреть в контроллере/DTO/сервисе. Список может не отражать динамические маршруты; ничего не вызывать только по этому указателю.

## backend/src/audit/audit.controller.ts

[Контроллер](../../../backend/src/audit/audit.controller.ts)

- GET /api/audit/page — строка13.
- GET /api/audit — строка20.

## backend/src/auth/auth.controller.ts

[Контроллер](../../../backend/src/auth/auth.controller.ts)

- POST /api/auth/login — строка13.
- POST /api/auth/signup — строка18.
- GET /api/auth/registration-options — строка23.
- POST /api/auth/change-password — строка29.
- GET /api/auth/me — строка38.

## backend/src/catalog/catalog.controller.ts

[Контроллер](../../../backend/src/catalog/catalog.controller.ts)

- GET /api/catalog — строка24.
- GET /api/catalog/:id — строка29.
- POST /api/catalog — строка34.
- PATCH /api/catalog/:id — строка41.
- DELETE /api/catalog/:id — строка51.

## backend/src/community/community-calls.controller.ts

[Контроллер](../../../backend/src/community/community-calls.controller.ts)

- GET /api/community/calls/current — строка27.
- GET /api/community/calls/config — строка30.
- POST /api/community/channels/:id/calls — строка35.
- GET /api/community/calls/:id — строка42.
- POST /api/community/calls/:id/accept — строка49.
- POST /api/community/calls/:id/end — строка55.
- POST /api/community/calls/:id/signals — строка61.

## backend/src/community/community.controller.ts

[Контроллер](../../../backend/src/community/community.controller.ts)

- GET /api/community/channels — строка63.
- POST /api/community/channels — строка68.
- GET /api/community/directory — строка76.
- GET /api/community/newcomers — строка81.
- GET /api/community/birthdays — строка86.
- GET /api/community/welcome — строка91.
- POST /api/community/welcome/:documentId/seen — строка96.
- PATCH /api/community/channels/:id/publishers — строка104.
- DELETE /api/community/channels/:id — строка115.
- GET /api/community/channels/:id/messages — строка123.
- GET /api/community/messages/:id/comments — строка132.
- GET /api/community/media/:fileName — строка137.
- POST /api/community/channels/:id/messages — строка153.
- DELETE /api/community/messages/:id — строка162.
- POST /api/community/messages/:id/reactions — строка170.
- POST /api/community/upload — строка179.

## backend/src/departments/departments.controller.ts

[Контроллер](../../../backend/src/departments/departments.controller.ts)

- GET /api/departments — строка26.
- GET /api/departments/tree — строка31.
- GET /api/departments/:id — строка36.
- POST /api/departments — строка44.
- PATCH /api/departments/:id — строка51.
- DELETE /api/departments/:id — строка61.

## backend/src/documents/approval-delegations.controller.ts

[Контроллер](../../../backend/src/documents/approval-delegations.controller.ts)

- GET /api/approval-delegations — строка22.
- GET /api/approval-delegations/candidates — строка25.
- POST /api/approval-delegations — строка28.
- POST /api/approval-delegations/:id/revoke — строка34.

## backend/src/documents/documents.controller.ts

[Контроллер](../../../backend/src/documents/documents.controller.ts)

- GET /api/documents/approvers — строка38.
- GET /api/documents/hire-candidates — строка43.
- GET /api/documents/hire-profile/:personId — строка48.
- GET /api/documents/draft-key/:key — строка56.
- GET /api/documents — строка64.
- GET /api/documents/:id — строка78.
- POST /api/documents — строка86.
- PATCH /api/documents/:id — строка94.
- DELETE /api/documents/:id — строка103.
- POST /api/documents/:id/advance — строка111.
- POST /api/documents/:id/reject — строка120.
- POST /api/documents/:id/submit — строка129.
- POST /api/documents/:id/personnel-order — строка143.
- POST /api/documents/:id/preflight — строка151.
- GET /api/documents/:id/signing — строка166.
- POST /api/documents/:id/sign — строка174.

## backend/src/global-tasks/global-tasks.controller.ts

[Контроллер](../../../backend/src/global-tasks/global-tasks.controller.ts)

- GET /api/global-tasks — строка26.
- GET /api/global-tasks/:id — строка32.
- POST /api/global-tasks — строка38.
- PATCH /api/global-tasks/:id/status — строка44.
- PATCH /api/global-tasks/:id — строка51.
- DELETE /api/global-tasks/:id — строка58.

## backend/src/health/health.controller.ts

[Контроллер](../../../backend/src/health/health.controller.ts)

- GET /api/health — строка8.

## backend/src/hikcentral/hikcentral.controller.ts

[Контроллер](../../../backend/src/hikcentral/hikcentral.controller.ts)

- GET /api/hikcentral/config — строка13.
- GET /api/hikcentral/live-events — строка18.
- POST /api/hikcentral/sync — строка23.
- GET /api/hikcentral/events — строка28.
- GET /api/hikcentral/events/db — строка36.
- GET /api/hikcentral/persons — строка44.
- GET /api/hikcentral/persons/db — строка49.
- GET /api/hikcentral/timesheet — строка54.
- POST /api/hikcentral/sync-attendance — строка62.
- POST /api/hikcentral/sync-attendance-report — строка75.
- POST /api/hikcentral/sync-attendance-db — строка88.

## backend/src/integrations/integrations.controller.ts

[Контроллер](../../../backend/src/integrations/integrations.controller.ts)

- GET /api/integrations — строка32.
- POST /api/integrations/:type/csv-jobs — строка37.
- GET /api/integrations/csv-jobs/:id — строка42.
- GET /api/integrations/:type — строка47.
- PUT /api/integrations/:type — строка52.
- POST /api/integrations/:type/test — строка64.
- POST /api/integrations/:type/scan-csv — строка69.
- POST /api/integrations/:type/scan-csv-now — строка78.

## backend/src/meetings/meetings.controller.ts

[Контроллер](../../../backend/src/meetings/meetings.controller.ts)

- GET /api/meetings — строка26.
- GET /api/meetings/:id — строка31.
- POST /api/meetings — строка36.
- PATCH /api/meetings/:id — строка41.
- DELETE /api/meetings/:id — строка49.
- POST /api/meetings/:id/approve — строка54.
- POST /api/meetings/:id/cancel — строка59.
- POST /api/meetings/:id/tasks/:index/toggle — строка64.

## backend/src/news/news.controller.ts

[Контроллер](../../../backend/src/news/news.controller.ts)

- GET /api/news — строка24.
- GET /api/news/:id — строка29.
- POST /api/news — строка34.
- PATCH /api/news/:id — строка41.
- DELETE /api/news/:id — строка48.

## backend/src/operations/operations.controller.ts

[Контроллер](../../../backend/src/operations/operations.controller.ts)

- GET /api/operations/attention — строка28.
- GET /api/operations/notifications — строка31.
- POST /api/operations/notifications/:id/read — строка34.
- GET /api/operations/reviews — строка40.
- POST /api/operations/reviews — строка47.
- GET /api/operations/closures — строка50.
- POST /api/operations/closures — строка53.
- GET /api/operations/closures/:key/versions/:revision — строка56.
- POST /api/operations/closures/:key/reopen — строка63.
- GET /api/operations/advances — строка70.
- POST /api/operations/advances/:id/entries — строка76.
- GET /api/operations/approval-rules — строка83.
- POST /api/operations/approval-rules — строка86.
- POST /api/operations/approval-rules/:id/disable — строка92.
- GET /api/operations/employees/:id — строка98.

## backend/src/operations/planning.controller.ts

[Контроллер](../../../backend/src/operations/planning.controller.ts)

- GET /api/operations/my-calendar — строка20.
- GET /api/operations/schedules — строка26.
- POST /api/operations/schedules — строка32.
- GET /api/operations/approval-metrics — строка38.
- GET /api/operations/advances/:id/expenses — строка41.
- POST /api/operations/advances/:id/expenses — строка47.
- POST /api/operations/expenses/:id/decision — строка54.

## backend/src/organizations/organizations.controller.ts

[Контроллер](../../../backend/src/organizations/organizations.controller.ts)

- GET /api/organizations — строка27.
- GET /api/organizations/lookup-bin — строка32.
- GET /api/organizations/:id — строка37.
- POST /api/organizations — строка45.
- PATCH /api/organizations/:id — строка52.
- DELETE /api/organizations/:id — строка62.

## backend/src/people/people.controller.ts

[Контроллер](../../../backend/src/people/people.controller.ts)

- GET /api/people — строка39.
- GET /api/people/page — строка47.
- GET /api/people/fired — строка52.
- GET /api/people/:id — строка57.
- PATCH /api/people/:id/status — строка65.
- PATCH /api/people/:id/notes — строка76.
- POST /api/people — строка87.
- PATCH /api/people/:id — строка94.
- DELETE /api/people/:id — строка105.
- POST /api/people/import-csv — строка115.
- POST /api/people/import-skud — строка129.
- POST /api/people/import-skud-csv — строка139.

## backend/src/timesheet/timesheet.controller.ts

[Контроллер](../../../backend/src/timesheet/timesheet.controller.ts)

- GET /api/timesheet/settings — строка39.
- GET /api/timesheet/holidays — строка52.
- POST /api/timesheet/settings — строка57.
- PATCH /api/timesheet/settings/:id — строка63.
- DELETE /api/timesheet/settings/:id — строка72.
- GET /api/timesheet/records — строка78.
- GET /api/timesheet/data-status — строка92.
- GET /api/timesheet/summary — строка106.
- GET /api/timesheet/breaks-report — строка125.
- GET /api/timesheet/attendance-report — строка146.
- POST /api/timesheet/records/bulk — строка176.
- PATCH /api/timesheet/records/:id — строка184.
- DELETE /api/timesheet/records/:id — строка193.
- POST /api/timesheet/import-csv — строка201.

## backend/src/upload/upload.controller.ts

[Контроллер](../../../backend/src/upload/upload.controller.ts)

- POST /api/upload — строка21.

## backend/src/users/users.controller.ts

[Контроллер](../../../backend/src/users/users.controller.ts)

- GET /api/users — строка27.
- GET /api/users/assignable — строка34.
- GET /api/users/:id — строка39.
- POST /api/users — строка49.
- PATCH /api/users/:id — строка56.
- DELETE /api/users/:id — строка67.
- POST /api/users/:id/reset-password — строка77.

## backend/src/vacations/vacations.controller.ts

[Контроллер](../../../backend/src/vacations/vacations.controller.ts)

- GET /api/vacations — строка30.
- GET /api/vacations/:id — строка39.
- POST /api/vacations — строка47.
- PATCH /api/vacations/:id — строка53.
- DELETE /api/vacations/:id — строка63.
