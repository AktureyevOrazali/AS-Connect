# Полный рекомендуемый порядок: один ID — один чат

Ни один шаг не пропущен; зависимости проверены автоматически. Это рекомендуемая последовательность, а не запрет независимой работы. Если внешняя G-задача BLOCKED, не запускать зависимое и выбрать готовую независимую строку. Повторный чат продолжения того же большого шага явно пометить в handoff.

| № | ID и задание | Обязательные зависимости |
|---:|---|---|
| 1 | [A00](steps/A00-environment.md) | Нет |
| 2 | [A01](steps/A01-auth-contract.md) | A00 |
| 3 | [A02](steps/A02-documents-contract.md) | A00 |
| 4 | [A03](steps/A03-modules-contract.md) | A00 |
| 5 | [A04](steps/A04-flutter-foundation.md) | A00, A01 |
| 6 | [A05](steps/A05-design-foundation.md) | A04 |
| 7 | [A06](steps/A06-session-navigation.md) | A01, A04, A05 |
| 8 | [A07](steps/A07-drafts-media.md) | A04, A06 |
| 9 | [A08](steps/A08-visual-contract.md) | A05, A06 |
| 10 | [S01](steps/S01-startup.md) | A03, A06, A08 |
| 11 | [S02](steps/S02-login.md) | A03, A06, A08 |
| 12 | [S03](steps/S03-registration.md) | A03, A06, A08 |
| 13 | [S04](steps/S04-change-password.md) | A03, A06, A08, S02 |
| 14 | [S08](steps/S08-work-hub.md) | A03, A06, A08 |
| 15 | [S09](steps/S09-more.md) | A03, A06, A08 |
| 16 | [S10](steps/S10-profile.md) | A03, A06, A08 |
| 17 | [S11](steps/S11-settings.md) | A03, A06, A08 |
| 18 | [S06](steps/S06-attention.md) | A03, A06, A08 |
| 19 | [S12](steps/S12-calendar.md) | A03, A06, A08 |
| 20 | [S22](steps/S22-tasks.md) | A03, A06, A08 |
| 21 | [S05](steps/S05-today.md) | A03, A06, A08, S06, S12, S22 |
| 22 | [S07](steps/S07-notifications.md) | A03, A06, A08 |
| 23 | [S13](steps/S13-documents.md) | A02, A06, A08 |
| 24 | [S14](steps/S14-document-create.md) | A02, A06, A08 |
| 25 | [S15](steps/S15-letter-form.md) | A02, A06, A07, A08, S14 |
| 26 | [S16](steps/S16-advance-request.md) | A02, A06, A07, A08, S14 |
| 27 | [S17](steps/S17-leave-request.md) | A02, A06, A07, A08, S14 |
| 28 | [S18](steps/S18-trip-request.md) | A02, A06, A07, A08, S14 |
| 29 | [S20](steps/S20-document-detail.md) | A02, A06, A08, S13 |
| 30 | [S19](steps/S19-hr-order.md) | A02, A06, A07, A08, S20 |
| 31 | [G03](steps/G03-mobile-signing.md) | A02, A06 |
| 32 | [S21](steps/S21-signing.md) | A02, A06, A08, G03, S20 |
| 33 | [S23](steps/S23-task-detail.md) | A03, A06, A08, S22 |
| 34 | [S24](steps/S24-chats.md) | A03, A06, A07, A08 |
| 35 | [S25](steps/S25-chat.md) | A03, A06, A07, A08, S24 |
| 36 | [S26](steps/S26-chat-info.md) | A03, A06, A07, A08, S25 |
| 37 | [S27](steps/S27-new-chat.md) | A03, A06, A07, A08, S24 |
| 38 | [S28](steps/S28-news.md) | A03, A06, A08, S24 |
| 39 | [S29](steps/S29-news-detail.md) | A03, A06, A08, S28 |
| 40 | [S30](steps/S30-news-editor.md) | A03, A06, A07, A08, S28 |
| 41 | [S32](steps/S32-team-events.md) | A03, A06, A08 |
| 42 | [G00](steps/G00-sessions.md) | A01, A04 |
| 43 | [G01](steps/G01-push.md) | A06, G00 |
| 44 | [G02](steps/G02-chat-read.md) | A03, A06 |
| 45 | [G05](steps/G05-idempotency.md) | A02, A03 |
| 46 | [S31](steps/S31-calls.md) | A03, A06, A08, S25 |
| 47 | [G04](steps/G04-background-calls.md) | A03, A06, G01 |
| 48 | [S33](steps/S33-my-advances.md) | A03, A06, A08 |
| 49 | [S34](steps/S34-expense-report.md) | A03, A06, A08, S33 |
| 50 | [S35](steps/S35-expense-editor.md) | A03, A06, A07, A08, G05, S34 |
| 51 | [G06](steps/G06-report-aggregate.md) | A03, G05 |
| 52 | [S36](steps/S36-finance.md) | A03, A06, A08 |
| 53 | [S37](steps/S37-advance-ledger.md) | A03, A06, A08, S36 |
| 54 | [S38](steps/S38-timesheet.md) | A03, A06, A08 |
| 55 | [S39](steps/S39-timesheet-day.md) | A03, A06, A08, S38 |
| 56 | [S40](steps/S40-attendance-review.md) | A03, A06, A08, S39 |
| 57 | [S41](steps/S41-schedules.md) | A03, A06, A08 |
| 58 | [S42](steps/S42-timesheet-settings.md) | A03, A06, A08 |
| 59 | [S43](steps/S43-vacations.md) | A03, A06, A08 |
| 60 | [S44](steps/S44-trip-calendar.md) | A03, A06, A08 |
| 61 | [S45](steps/S45-people.md) | A03, A06, A08 |
| 62 | [S46](steps/S46-person-detail.md) | A03, A06, A08, S45 |
| 63 | [S47](steps/S47-person-editor.md) | A03, A06, A07, A08, S46 |
| 64 | [S62](steps/S62-user-access.md) | A03, A06, A08, S47 |
| 65 | [S48](steps/S48-meetings.md) | A03, A06, A08 |
| 66 | [S49](steps/S49-meeting-editor.md) | A03, A06, A07, A08, S48 |
| 67 | [S50](steps/S50-spending.md) | A03, A06, A08 |
| 68 | [S51](steps/S51-attendance-report.md) | A03, A06, A08 |
| 69 | [S52](steps/S52-approval-metrics.md) | A03, A06, A08 |
| 70 | [S53](steps/S53-approval-routes.md) | A03, A06, A08 |
| 71 | [S54](steps/S54-delegations.md) | A03, A06, A08 |
| 72 | [S55](steps/S55-organizations.md) | A03, A06, A08 |
| 73 | [S56](steps/S56-departments.md) | A03, A06, A08 |
| 74 | [S57](steps/S57-catalog.md) | A03, A06, A08 |
| 75 | [S58](steps/S58-audit.md) | A03, A06, A08 |
| 76 | [S59](steps/S59-integrations.md) | A03, A06, A08 |
| 77 | [S60](steps/S60-about.md) | A03, A06, A08 |
| 78 | [G07](steps/G07-exports-files.md) | A02, A03, A07 |
| 79 | [S61](steps/S61-attachment-viewer.md) | A03, A06, A07, A08 |
| 80 | [Q01](steps/Q01-end-to-end.md) | S01, S02, S03, S04, S05, S06, S07, S08, S09, S10, S11, S12, S13, S14, S15, S16, S17, S18, S19, S20, S21, S22, S23, S24, S25, S26, S27, S28, S29, S30, S31, S32, S33, S34, S35, S36, S37, S38, S39, S40, S41, S42, S43, S44, S45, S46, S47, S48, S49, S50, S51, S52, S53, S54, S55, S56, S57, S58, S59, S60, S61, S62, G00, G01, G02, G03, G04, G05, G06, G07 |
| 81 | [Q02](steps/Q02-access-and-reliability.md) | Q01 |
| 82 | [Q03](steps/Q03-devices-and-design.md) | Q01 |
| 83 | [Q04](steps/Q04-release.md) | Q02, Q03 |
