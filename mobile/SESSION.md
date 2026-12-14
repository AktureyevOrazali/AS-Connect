# A06: сеанс, сеть и навигация

Реализация готова, внешняя приёмка PARTIAL: iOS storage и успешные реальные
login/me ещё не проверены. Android write/read/replace/delete и перезапуск процесса подтверждены; см. outputs/mobile/A06/native-storage.md от корня репозитория. Контракт — ../docs/mobile-app-plan/contracts/auth-current.md;
права/пути — SECURITY.md, NAVIGATION.md, PAGE_INDEX.md. SDK/пакеты не менялись.

## Интерфейсы

- core/session/token_store.dart: TokenStore.read/write/delete, SecureTokenStore.
  Ключ разделён по среде и полному API base URL. iOS unlocked_this_device,
  synchronizable=false; Android AES-GCM/Keystore, resetOnError=false.
  Web/desktop отклоняются, нет plaintext/localStorage/preferences fallback.
- core/network/api_client.dart: ApiClient.send(method,path,{token,body,abortTrigger}).
  Путь относительно /api, Bearer только при передаче токена, redirects отключены,
  timeout30s на отправку/ответ, AbortableRequest. Нет автоматических повторов GET/POST.
  ApiFailure содержит enum и локальное сообщение без тела ответа/URL/заголовков.
  Исходные исключения и содержимое запросов не выводятся/не логируются.
- core/session/auth_repository.dart: AuthRepository.login(login,password), me(token),
  опциональный abortTrigger. POST /auth/login {email,password}, GET /auth/me.
  Login обрезается, пароль сохраняется без trim только в памяти запроса.
  SessionUser: id/role/permissions/mustChangePassword, nullable personId/departmentId;
  неизвестные поля разрешены, неизвестная роль блокируется навигацией.
  Неактивный/demo ответ не публикует сеанс. Refresh/logout endpoint не придуманы.
- core/session/session_controller.dart: restore/revalidate/login/logout/setActive,
  request(method,path,{body}), phase/user/failure/authorized/generation/cacheScope.
  UI публикует login только после успешной защищённой записи. Поле пароля очищается
  перед отправкой. Ошибка записи/удаления закрывает доступ без fallback.

## Изоляция

Запуск/возврат из фона проверяет me. Сеть/timeout/5xx/невалидный ответ сохраняет токен,
но закрывает защищённый UI/request до успешной проверки. 401 актуального поколения
вызывает локальный выход; 401 login остаётся ошибкой формы. 403 бизнес-запроса вызывает
одну проверку me без replay мутации. mustChangePassword блокирует бизнес-API и ведёт
только к заглушке S04. Смена пароля — отдельный S04, отзыв/refresh — G00.

Смена поколения отменяет транспорт и отбрасывает поздние успехи/ошибки, даже если
транспорт не поддержал отмену. Фон скрывает UI; polling/calls/media пока отсутствуют.
Записи storage последовательны: logout delete выполняется после незавершённого
login write. Ошибка удаления требует повторного удаления до нового входа.
Локальный выход не отзывает токен на сервере.

A07/следующие repositories используют SessionController.request, проверяют generation
перед публикацией, включают userId/область в ключи и очищают данные по сбросу сеанса.
cacheScope — эфемерный ключ проверенного поколения, не политика хранения черновиков.
Персистентные списки/кэш/черновики ещё отсутствуют.

## Навигация

app/route_policy.dart: appRoutes покрывает PAGE_INDEX, routeFor, AppRoute.allows,
mobileTargetForServerHref. Permissions из me ограничивают меню и прямые пути.
Объектный доступ и действия обязательно проверяет сервер соответствующей S-страницы.
DIRECTOR-only: маршруты согласования и пользователи. Замещение доступно семи
approvalRoles; чужое замещение и область проверяет сервер (approval-access.ts:5–13,
approval-delegations.service.ts:22–44). ADMIN не получает общего обхода.

app/session_navigation.dart: StatefulShellRoute.indexedStack, четыре Navigator:
/today, /work, /chats, /more. Детали скрывают нижнюю панель; Back возвращает источник,
внешнее открытие — корень своей вкладки. Смена аккаунта/прав пересоздаёт router
и очищает стеки. Цель прошлого аккаунта после logout новому не переносится.
NavigationIntent хранит только путь/id в памяти; после login проверяет право цели.
Неизвестные пути/query/fragment/encoded IDs получают объяснение без web fallback.
S01–S62 явно обозначены как незавершённые; login — техническая форма проверки A06.

Whitelist актуальных href из backend/src/operations/operations.service.ts:164–450:

| Server href | Мобильная цель |
|---|---|
| /service-docs?scope=all или mine&document=ID | /work/documents/ID |
| /tasks?task=ID | /work/tasks/ID |
| /advance-ledger?document=ID; /my-advance-reports?document=ID | /work/advances/ID/report |
| /attendance-review?month=YYYY-MM&person=ID&date=YYYY-MM-DD | /work/time/people/ID/days/YYYY-MM-DD |

Результат whitelist передаётся как NavigationIntent/initialLocation, затем проверяется
guard и сервером. Абсолютные URL, дубли/неизвестные параметры, percent encoding,
fragment отклоняются. Новые href добавляются только с подтверждённым источником.

## QA

Из mobile/: flutter analyze; flutter test. Экспорт: test
--dart-define=CAPTURE_A06=true --update-goldens. Полные команды/логи в handoffs/A06.md.
work/mobile/A06/main_fixture.dart — отдельный MockClient/Memory fixture с баннером;
не входит в продукт. serve.cjs: 5217 fixture, 5218 обычная сборка. Последняя в браузере
закрывает доступ из-за отсутствия native storage. Fixture не подтверждает API/storage.


Android debug/API>=37: MainActivity использует RenderMode.texture (D018) после воспроизводимого чёрного SurfaceView. Release/API<37 сохраняют штатный режим. Два видимых native запуска подтверждены в outputs/mobile/A06/black-screen-fix.md от корня.
