# STATUS. Прогресс реализации

Актуализация 30.11.2026: реализована независимая часть S18 — «Командировка»: направление/период/цель, поиск нескольких участников, удалённый участник/refresh без потери полей, PERSON/ITEM и сохранение персональных бюджетов текущего сайта, точные суммы/vault/CAS/version/GET-сверка/preflight. Вход из S14 и редактирование своих TRIP/возвратов подключены, календарь инвалидируется после server save. 506 целевых тестов,69 новых/analyze/web+Android profile builds прошли; сохранены39 PNG. Ручная приёмка по запросу пользователя отложена до общей проверки приложения. S18 PARTIAL: ЭЦП/отправка disabled до G03, ограничения A06/A07/A08/S14 и live API/device/iOS приёмка остаются. Рекомендуемый следующий шаг по EXECUTION_ORDER — S20 по отдельному запросу (затем S19, которому нужен S20), с учётом A02 DONE и PARTIAL A06/A08/S13; следующие шаги здесь не выполнялись.

ID упорядочены по группам, а не по обязательному числовому исполнению. Перед выбором проверять Dependencies внутри шага. A00–A08 — основа; S — страницы; G — интеграции; Q — итоговая приёмка. A08 может подготовить только изолированный визуальный fixture, это не завершение страниц.

| ID | Шаг | Статус | Handoff/ограничение |
|---|---|---|---|
| A00 | [Проверить среду и исходное состояние](steps/A00-environment.md) | DONE | [Результат](handoffs/A00.md): Flutter/Dart работают; Android toolchain неполон, доступ с телефона и iOS не проверены |
| A01 | [Проверить контракт входа и доступ](steps/A01-auth-contract.md) | DONE | [Результат](handoffs/A01.md): контракт и карта прав; 44 теста и 5 HTTP-проверок, успешный реальный вход не проверен |
| A02 | [Проверить документы, маршруты и подпись](steps/A02-documents-contract.md) | DONE | [Результат](handoffs/A02.md): контракт пяти типов и кадровой пары; 127 тестов, 16 HTTP guard; реальная ЭЦП — G03 |
| A03 | [Проверить контракты остальных модулей](steps/A03-modules-contract.md) | DONE | [Результат](handoffs/A03.md): матрица модулей, 130 запросов ↔ 141 маршрут; 12 GET guard; gaps и границы S-проверок явны |
| A04 | [Создать основу Flutter](steps/A04-flutter-foundation.md) | DONE | [Результат](handoffs/A04.md): Flutter 3.41.7, 24 tests, analyze, web release smoke; Android/iOS build и native storage не проверены |
| A05 | [Тема, iPhone-шрифт и общие элементы](steps/A05-design-foundation.md) | DONE | [Результат](handoffs/A05.md): DS01 light/dark, Inter/OFL, общие элементы, 92 теста/38 PNG; native SF и устройства — Q03 |
| A06 | [Сеанс, сеть и оболочка навигации](steps/A06-session-navigation.md) | PARTIAL | [Результат](handoffs/A06.md), 27.11: real login/restore подтверждены пользователем; logout/аккаунт B/изоляция отложены пользователем до общей приёмки. 50 тестов/analyze/native fixtures прошли; iOS не принята |
| A07 | [Защищённые черновики и файлы](steps/A07-drafts-media.md) | PARTIAL | [Результат](handoffs/A07.md): 175 тестов/24 PNG, native draft/media restart/isolation; OS pickers/iOS и приёмка A06 остаются |
| A08 | [Зафиксировать визуальную реализацию до тиражирования](steps/A08-visual-contract.md) | PARTIAL | [Результат](handoffs/A08.md): визуальные fixtures готовы; 244 теста/финальные69, 92 PNG, web smoke/build; внешняя приёмка A06 и устройства остаются |
| G00 | [Мобильные сеансы и отзыв](steps/G00-sessions.md) | NOT_STARTED | — |
| G01 | [Push-уведомления](steps/G01-push.md) | NOT_STARTED | — |
| G02 | [Прочитанное и состояния сообщений](steps/G02-chat-read.md) | NOT_STARTED | — |
| G03 | [Выбрать и проверить мобильную ЭЦП](steps/G03-mobile-signing.md) | NOT_STARTED | — |
| G04 | [Фоновые звонки и сигналинг](steps/G04-background-calls.md) | NOT_STARTED | — |
| G05 | [Безопасный повтор мутаций](steps/G05-idempotency.md) | NOT_STARTED | — |
| G06 | [Отправка авансового отчёта целиком](steps/G06-report-aggregate.md) | NOT_STARTED | — |
| G07 | [Экспорты и доступ к файлам](steps/G07-exports-files.md) | NOT_STARTED | — |
| Q01 | [Сквозные бизнес-сценарии](steps/Q01-end-to-end.md) | NOT_STARTED | — |
| Q02 | [Права, гонки, сеть и локальные данные](steps/Q02-access-and-reliability.md) | NOT_STARTED | — |
| Q03 | [Устройства, iPhone-шрифт и доступность](steps/Q03-devices-and-design.md) | NOT_STARTED | — |
| Q04 | [Подготовить выпуск](steps/Q04-release.md) | NOT_STARTED | — |
| S01 | [Запуск и восстановление сеанса](steps/S01-startup.md) | PARTIAL | [Результат](handoffs/S01.md): /boot подключён к A06; 342 теста/analyze, 84 PNG, web/Android profile builds; A06/A08 и ручная/device/iOS приёмка отложены/не закрыты |
| S02 | [Вход](steps/S02-login.md) | PARTIAL | [Результат](handoffs/S02.md): рабочий /login и проверка me; 389 тестов/analyze, 36 PNG; A06/A08 и ручная/device/iOS приёмка остаются |
| S03 | [Регистрация и ожидание активации](steps/S03-registration.md) | PARTIAL | [Результат](handoffs/S03.md): /register, поиск подразделения и pending без сеанса; 451 тест/analyze/web build, 57 PNG; A06/A08 и ручная/device/iOS приёмка остаются |
| S04 | [Смена пароля](steps/S04-change-password.md) | PARTIAL | [Результат](handoffs/S04.md): /settings/password, secure rotation и me; 520 тестов/analyze/web build, 39 PNG; A06/A08/S02 и ручная/device/iOS приёмка остаются |
| S05 | [Сегодня](steps/S05-today.md) | PARTIAL | [Результат](handoffs/S05.md): /today, личные действия/mine задачи/мой день, независимые ошибки/retry/refresh и invalidation после setStatus; 1159 тестов, финальные82/analyze/web+Android build,36 PNG; S14/S35/S23 disabled, зависимости и ручная/API/device/iOS приёмка остаются |
| S06 | [Мои действия](steps/S06-attention.md) | PARTIAL | [Результат](handoffs/S06.md): /attention, группы/фильтры, href whitelist/guards, GET после возврата, IANA сроки; 900 тестов/analyze/web+Android build, 33 PNG; детали S20/S23/S34/S39, A06/A08 и ручная/API/device/iOS приёмка остаются |
| S07 | [Уведомления](steps/S07-notifications.md) | PARTIAL | [Результат](handoffs/S07.md): /notifications, unread/all/даты, encoded id/read и последовательный read all/частичный сбой/GET-сверка без replay;1252 теста,93 новых/analyze/web+Android build,34 PNG; карточки S20/S23/S34/S39, A06/A08 и ручная/API/device/iOS приёмка остаются |
| S08 | [Работа — каталог разделов](steps/S08-work-hub.md) | PARTIAL | [Результат](handoffs/S08.md): /work, группы по правам/recents/Back/скролл; 586 тестов/analyze/web build, 31 PNG; A06/A08 и ручная/device/iOS приёмка остаются |
| S09 | [Ещё](steps/S09-more.md) | PARTIAL | [Результат](handoffs/S09.md): /more, собственная должность/группы/выход с предупреждением; 661 тест/analyze/web build, 38 PNG; G01 push-unlink, A06/A08 и ручная/device/iOS приёмка остаются |
| S10 | [Мой профиль](steps/S10-profile.md) | PARTIAL | [Результат](handoffs/S10.md): /profile, me/собственная карточка, скрытая служебная почта/инициалы/native mailto; 737 тестов, финальные76/analyze/web+Android build,31 PNG; внешние photo URL, A06/A08 и ручная/device/iOS приёмка остаются |
| S11 | [Настройки приложения](steps/S11-settings.md) | PARTIAL | [Результат](handoffs/S11.md): /settings, темы/secure preferences по аккаунтам, biometric gate/me, permissions/version/drafts; 810 тестов/analyze/web+Android build, 29 PNG; G01, A06/A08 и ручная/native/device/iOS приёмка остаются |
| S12 | [Мой календарь](steps/S12-calendar.md) | PARTIAL | [Результат](handoffs/S12.md): /calendar, личные agenda/week/month, day events/task links, PortalTime/гонки/изоляция; 990 тестов, финальные90/analyze/web+Android build,48 PNG; week в пределах месяца, S23, A06/A08 и ручная/API/device/iOS приёмка остаются |
| S13 | [Документы — список](steps/S13-documents.md) | PARTIAL | [Результат](handoffs/S13.md): /work/documents, mine/queue/drafts, серверные type/status и локальный поиск, canAct/замещение/даты/точные суммы;1345 тестов,93 новых/analyze/web+Android build,35 PNG; S14/S20, A06/A08 и ручная/API/signature/device/iOS приёмка остаются |
| S14 | [Выбор типа документа](steps/S14-document-create.md) | PARTIAL | [Результат](handoffs/S14.md): /work/documents/new, типы/HR permission, local identity и owner/version recovery, общий createOnce/stable key/GET-сверка;1423 теста,78 новых/analyze/web+Android build,33 PNG; формы S15–S19, A06/A08/A07 ограничения и ручная/live save/API/device/iOS приёмка остаются |
| S15 | [Служебное письмо — форма](steps/S15-letter-form.md) | PARTIAL | [Результат](handoffs/S15.md): /work/documents/new/letter, 5 шаблонов, точные суммы, vault/CAS, файлы/отмена, createOnce/PATCH/version/GET-сверка, preflight/предпросмотр;299 целевых тестов,45 новых/analyze/web+Android build,39 PNG; G03 подпись/отправка disabled, зависимости и ручная/live API/device/iOS приёмка остаются |
| S16 | [Заявка на аванс](steps/S16-advance-request.md) | PARTIAL | [Результат](handoffs/S16.md): /work/documents/new/advance, суммы/реальный лимит 1 млрд, optional/future даты, статьи/файлы, vault/CAS и общая с S15 основа save/version/GET-сверки/preflight;364 целевых теста,65 новых/analyze/web+Android build,35 PNG; G03 подпись/отправка disabled, зависимости и ручная/live API/device/iOS приёмка остаются |
| S17 | [Кадровое заявление: отпуск и увольнение](steps/S17-leave-request.md) | PARTIAL | [Результат](handoffs/S17.md): /work/documents/new/leave, 3 вида/включительные дни/текст, legacy confirmation, vault/CAS/version/GET-сверка/preflight, возврат со свежей связью приказа;437 целевых тестов,73 новых/analyze/web+Android build,39 PNG; G03 подпись/отправка disabled, S20 недоступен, зависимости и ручная/live API/device/iOS приёмка остаются |
| S18 | [Командировка — форма](steps/S18-trip-request.md) | PARTIAL | [Результат](handoffs/S18.md): /work/documents/new/trip, поиск/состав/удалённые участники, период/цель/длинное направление, PERSON/ITEM и data.employees без скрытой миграции, vault/version/GET-сверка/preflight;506 целевых тестов,69 новых/analyze/web+Android build,39 PNG; G03 подпись/отправка disabled, зависимости и ручная/live API/device/iOS приёмка остаются |
| S19 | [Кадровые приказы и оформление приёма](steps/S19-hr-order.md) | NOT_STARTED | — |
| S20 | [Документ и согласование](steps/S20-document-detail.md) | NOT_STARTED | — |
| S21 | [Мобильная ЭЦП](steps/S21-signing.md) | NOT_STARTED | — |
| S22 | [Задачи — список](steps/S22-tasks.md) | PARTIAL | [Результат](handoffs/S22.md): /work/tasks, mine/личный статус/периоды/прогресс, подтверждённый PATCH и GET reconciliation, attention/calendar invalidation; 1077 тестов, финальные87/analyze/web+Android build,34 PNG; S23, pending в памяти и ручная/API/device/iOS/A06/A08 приёмка остаются |
| S23 | [Карточка и редактор задачи](steps/S23-task-detail.md) | NOT_STARTED | — |
| S24 | [Переписки — список](steps/S24-chats.md) | NOT_STARTED | — |
| S25 | [Переписка](steps/S25-chat.md) | NOT_STARTED | — |
| S26 | [Информация о переписке](steps/S26-chat-info.md) | NOT_STARTED | — |
| S27 | [Создание личного чата и группы](steps/S27-new-chat.md) | NOT_STARTED | — |
| S28 | [Новостной канал](steps/S28-news.md) | NOT_STARTED | — |
| S29 | [Публикация и комментарии](steps/S29-news-detail.md) | NOT_STARTED | — |
| S30 | [Редактор публикации](steps/S30-news-editor.md) | NOT_STARTED | — |
| S31 | [Аудио- и видеозвонок](steps/S31-calls.md) | NOT_STARTED | — |
| S32 | [События команды и приветствие](steps/S32-team-events.md) | NOT_STARTED | — |
| S33 | [Мои авансы](steps/S33-my-advances.md) | NOT_STARTED | — |
| S34 | [Авансовый отчёт — обзор](steps/S34-expense-report.md) | NOT_STARTED | — |
| S35 | [Расход и чек](steps/S35-expense-editor.md) | NOT_STARTED | — |
| S36 | [Финансовый обзор](steps/S36-finance.md) | NOT_STARTED | — |
| S37 | [Учёт авансов: выдача и возврат](steps/S37-advance-ledger.md) | NOT_STARTED | — |
| S38 | [Табель — месяц](steps/S38-timesheet.md) | NOT_STARTED | — |
| S39 | [День сотрудника и проходы](steps/S39-timesheet-day.md) | NOT_STARTED | — |
| S40 | [Проверка отклонений](steps/S40-attendance-review.md) | NOT_STARTED | — |
| S41 | [Графики сотрудников](steps/S41-schedules.md) | NOT_STARTED | — |
| S42 | [Правила табеля](steps/S42-timesheet-settings.md) | NOT_STARTED | — |
| S43 | [График отпусков](steps/S43-vacations.md) | NOT_STARTED | — |
| S44 | [График командировок](steps/S44-trip-calendar.md) | NOT_STARTED | — |
| S45 | [Сотрудники — список](steps/S45-people.md) | NOT_STARTED | — |
| S46 | [Карточка сотрудника и рабочее досье](steps/S46-person-detail.md) | NOT_STARTED | — |
| S47 | [Создание и изменение сотрудника](steps/S47-person-editor.md) | NOT_STARTED | — |
| S48 | [Протоколы собраний](steps/S48-meetings.md) | NOT_STARTED | — |
| S49 | [Протокол: просмотр и создание](steps/S49-meeting-editor.md) | NOT_STARTED | — |
| S50 | [Аналитика расходов](steps/S50-spending.md) | NOT_STARTED | — |
| S51 | [Отчёт посещаемости](steps/S51-attendance-report.md) | NOT_STARTED | — |
| S52 | [Сроки согласования](steps/S52-approval-metrics.md) | NOT_STARTED | — |
| S53 | [Маршруты согласования](steps/S53-approval-routes.md) | NOT_STARTED | — |
| S54 | [Замещение согласующих](steps/S54-delegations.md) | NOT_STARTED | — |
| S55 | [Организации](steps/S55-organizations.md) | NOT_STARTED | — |
| S56 | [Подразделения](steps/S56-departments.md) | NOT_STARTED | — |
| S57 | [Номенклатура](steps/S57-catalog.md) | NOT_STARTED | — |
| S58 | [Журнал действий](steps/S58-audit.md) | NOT_STARTED | — |
| S59 | [Интеграции и СКУД](steps/S59-integrations.md) | NOT_STARTED | — |
| S60 | [О приложении и помощь](steps/S60-about.md) | NOT_STARTED | — |
| S61 | [Просмотр и передача файлов](steps/S61-attachment-viewer.md) | NOT_STARTED | — |
| S62 | [Учётные записи и роли](steps/S62-user-access.md) | NOT_STARTED | — |





