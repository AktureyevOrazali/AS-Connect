# Страницы

Каждая строка — отдельный подробный файл. Выбор формы/вкладки входит в указанный экран; серверный доступ всё равно проверяется.

| ID | Страница | Мобильный путь | Источник сайта | Шаг |
|---|---|---|---|---|
| [P01](pages/01-startup.md) | Запуск и восстановление сеанса | /boot | Новый мобильный экран | [S01](steps/S01-startup.md) |
| [P02](pages/02-login.md) | Вход | /login | /login | [S02](steps/S02-login.md) |
| [P03](pages/03-registration.md) | Регистрация и ожидание активации | /register | /register | [S03](steps/S03-registration.md) |
| [P04](pages/04-change-password.md) | Смена пароля | /settings/password | /change-password | [S04](steps/S04-change-password.md) |
| [P05](pages/05-today.md) | Сегодня | /today | / | [S05](steps/S05-today.md) |
| [P06](pages/06-attention.md) | Мои действия | /attention | /attention | [S06](steps/S06-attention.md) |
| [P07](pages/07-notifications.md) | Уведомления | /notifications | /notifications | [S07](steps/S07-notifications.md) |
| [P08](pages/08-work-hub.md) | Работа — каталог разделов | /work | Группы бокового меню сайта | [S08](steps/S08-work-hub.md) |
| [P09](pages/09-more.md) | Ещё | /more | Профиль, система и справка сайта | [S09](steps/S09-more.md) |
| [P10](pages/10-profile.md) | Мой профиль | /profile | /profile | [S10](steps/S10-profile.md) |
| [P11](pages/11-settings.md) | Настройки приложения | /settings | Мобильные настройки, тема сайта | [S11](steps/S11-settings.md) |
| [P12](pages/12-calendar.md) | Мой календарь | /calendar | /my-calendar | [S12](steps/S12-calendar.md) |
| [P13](pages/13-documents.md) | Документы — список | /work/documents | /service-docs; /letters; /advances; /leaves; /trips; /hr | [S13](steps/S13-documents.md) |
| [P14](pages/14-document-create.md) | Выбор типа документа | /work/documents/new | /documents/new | [S14](steps/S14-document-create.md) |
| [P15](pages/15-letter-form.md) | Служебное письмо — форма | /work/documents/new/letter | /documents/new?type=LETTER | [S15](steps/S15-letter-form.md) |
| [P16](pages/16-advance-request.md) | Заявка на аванс | /work/documents/new/advance | Документ ADVANCE | [S16](steps/S16-advance-request.md) |
| [P17](pages/17-leave-request.md) | Кадровое заявление: отпуск и увольнение | /work/documents/new/leave | Документ LEAVE | [S17](steps/S17-leave-request.md) |
| [P18](pages/18-trip-request.md) | Командировка — форма | /work/documents/new/trip | Документ TRIP | [S18](steps/S18-trip-request.md) |
| [P19](pages/19-hr-order.md) | Кадровые приказы и оформление приёма | /work/hr/orders/:id/edit | /hr; создание приказа из заявления | [S19](steps/S19-hr-order.md) |
| [P20](pages/20-document-detail.md) | Документ и согласование | /work/documents/:id | Карточка документа | [S20](steps/S20-document-detail.md) |
| [P21](pages/21-signing.md) | Мобильная ЭЦП | /work/documents/:id/sign | Текущая подпись через NCALayer/ezSigner | [S21](steps/S21-signing.md) |
| [P22](pages/22-tasks.md) | Задачи — список | /work/tasks | /tasks | [S22](steps/S22-tasks.md) |
| [P23](pages/23-task-detail.md) | Карточка и редактор задачи | /work/tasks/:id; /work/tasks/new | GlobalTaskModal | [S23](steps/S23-task-detail.md) |
| [P24](pages/24-chats.md) | Переписки — список | /chats | /community | [S24](steps/S24-chats.md) |
| [P25](pages/25-chat.md) | Переписка | /chats/:id | /community — открытый чат | [S25](steps/S25-chat.md) |
| [P26](pages/26-chat-info.md) | Информация о переписке | /chats/:id/info | Информация чата | [S26](steps/S26-chat-info.md) |
| [P27](pages/27-new-chat.md) | Создание личного чата и группы | /chats/new | Создать чат в Community | [S27](steps/S27-new-chat.md) |
| [P28](pages/28-news.md) | Новостной канал | /chats/news | /community — isNews канал | [S28](steps/S28-news.md) |
| [P29](pages/29-news-detail.md) | Публикация и комментарии | /chats/news/:messageId | Комментарии Community | [S29](steps/S29-news-detail.md) |
| [P30](pages/30-news-editor.md) | Редактор публикации | /chats/news/new | Публикация Community | [S30](steps/S30-news-editor.md) |
| [P31](pages/31-calls.md) | Аудио- и видеозвонок | /calls/:id | CommunityCalls | [S31](steps/S31-calls.md) |
| [P32](pages/32-team-events.md) | События команды и приветствие | /team-events | Community: дни рождения/новые коллеги/welcome | [S32](steps/S32-team-events.md) |
| [P33](pages/33-my-advances.md) | Мои авансы | /work/my-advances | /my-advance-reports | [S33](steps/S33-my-advances.md) |
| [P34](pages/34-expense-report.md) | Авансовый отчёт — обзор | /work/advances/:id/report | Расходы в AdvanceLedger/ExpenseReport | [S34](steps/S34-expense-report.md) |
| [P35](pages/35-expense-editor.md) | Расход и чек | /work/advances/:id/expenses/new | ExpenseReport | [S35](steps/S35-expense-editor.md) |
| [P36](pages/36-finance.md) | Финансовый обзор | /work/finance | /finance | [S36](steps/S36-finance.md) |
| [P37](pages/37-advance-ledger.md) | Учёт авансов: выдача и возврат | /work/finance/ledger | /advance-ledger | [S37](steps/S37-advance-ledger.md) |
| [P38](pages/38-timesheet.md) | Табель — месяц | /work/time | /timesheet | [S38](steps/S38-timesheet.md) |
| [P39](pages/39-timesheet-day.md) | День сотрудника и проходы | /work/time/people/:id/days/:date | TimesheetRecordModal/TimesheetSkudModal | [S39](steps/S39-timesheet-day.md) |
| [P40](pages/40-attendance-review.md) | Проверка отклонений | /work/time/reviews | /attendance-review | [S40](steps/S40-attendance-review.md) |
| [P41](pages/41-schedules.md) | Графики сотрудников | /work/time/schedules | /work-schedules | [S41](steps/S41-schedules.md) |
| [P42](pages/42-timesheet-settings.md) | Правила табеля | /work/time/settings | /timesheet-settings | [S42](steps/S42-timesheet-settings.md) |
| [P43](pages/43-vacations.md) | График отпусков | /work/vacations | /vacations | [S43](steps/S43-vacations.md) |
| [P44](pages/44-trip-calendar.md) | График командировок | /work/trip-calendar | /trip-calendar | [S44](steps/S44-trip-calendar.md) |
| [P45](pages/45-people.md) | Сотрудники — список | /work/people | /people | [S45](steps/S45-people.md) |
| [P46](pages/46-person-detail.md) | Карточка сотрудника и рабочее досье | /work/people/:id | EmployeeCard/EmployeeWorkProfile | [S46](steps/S46-person-detail.md) |
| [P47](pages/47-person-editor.md) | Создание и изменение сотрудника | /work/people/new; /work/people/:id/edit | Изменить сотрудника | [S47](steps/S47-person-editor.md) |
| [P48](pages/48-meetings.md) | Протоколы собраний | /work/meetings | /meetings | [S48](steps/S48-meetings.md) |
| [P49](pages/49-meeting-editor.md) | Протокол: просмотр и создание | /work/meetings/new; /work/meetings/:id | MeetingModal | [S49](steps/S49-meeting-editor.md) |
| [P50](pages/50-spending.md) | Аналитика расходов | /work/reports/spending | /spending | [S50](steps/S50-spending.md) |
| [P51](pages/51-attendance-report.md) | Отчёт посещаемости | /work/reports/attendance | /reports | [S51](steps/S51-attendance-report.md) |
| [P52](pages/52-approval-metrics.md) | Сроки согласования | /work/reports/approvals | /approval-metrics | [S52](steps/S52-approval-metrics.md) |
| [P53](pages/53-approval-routes.md) | Маршруты согласования | /work/management/routes | /approval-routes | [S53](steps/S53-approval-routes.md) |
| [P54](pages/54-delegations.md) | Замещение согласующих | /work/management/delegations | ApprovalDelegations | [S54](steps/S54-delegations.md) |
| [P55](pages/55-organizations.md) | Организации | /work/directories/organizations | /organizations | [S55](steps/S55-organizations.md) |
| [P56](pages/56-departments.md) | Подразделения | /work/directories/departments | /departments | [S56](steps/S56-departments.md) |
| [P57](pages/57-catalog.md) | Номенклатура | /work/directories/catalog | /catalog | [S57](steps/S57-catalog.md) |
| [P58](pages/58-audit.md) | Журнал действий | /work/management/audit | /audit | [S58](steps/S58-audit.md) |
| [P59](pages/59-integrations.md) | Интеграции и СКУД | /work/management/integrations | /integrations | [S59](steps/S59-integrations.md) |
| [P60](pages/60-about.md) | О приложении и помощь | /about | /about | [S60](steps/S60-about.md) |
| [P61](pages/61-attachment-viewer.md) | Просмотр и передача файлов | /files/:attachmentId | Вложения документов/чатов/чеков | [S61](steps/S61-attachment-viewer.md) |
| [P62](pages/62-user-access.md) | Учётные записи и роли | /work/management/users | /users → /people | [S62](steps/S62-user-access.md) |
