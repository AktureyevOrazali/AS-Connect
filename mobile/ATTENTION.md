# S06 — Мои действия

`/attention` подключён в `app/session_navigation.dart`. `AttentionController`
принадлежит оболочке, `AttentionView` активирует его при открытии. Обратный переход
возвращает прежний стек, при прямом входе — `/today`. Нижние корневые вкладки скрыты.

## Данные и представление

- `AttentionRepository.load()` выполняет только `GET /operations/attention` через
  `SessionController.request`, с актуальным Bearer и без query/клиентского scope.
  Сервер отвечает `{items,checkedAt}` целиком, отдельной пагинации API нет.
- `AttentionSnapshot` проверяет envelope/даты/типы/уникальность id. `AttentionItem`
  сохраняет id/kind/title/detail/href/priority/date и nullable dueAt/dueKind/actionLabel,
  optional overdue/dueToday. Неизвестные kind/dueKind допускаются без выдуманного статуса.
- Пять известных kind: signature/returned/task/advance/attendance. `signed` относится
  к notifications и не объявляется действием. Неизвестный тип виден, переход отключён
  с пояснением. Нераспознанная ссылка тоже остаётся видимой, но не открывается.
- «Срочно» — только серверный overdue, «Сегодня» — dueToday без overdue, остальные —
  «Остальные». Priority0 не означает автоматически «Срочно»; порядок внутри групп
  сохраняет серверную сортировку orderActions. Просрочка не пересчитывается часами устройства.
- Нижняя панель фильтров открывает modal sheet: kind/срок/поиск title+detail,
  применение/сброс/отмена. Фильтры локальны, не отправляются в API. Отмена сохраняет
  прежний выбор. Данные/поиск не персистируются.

## Даты

`dueKind=day` показывает первые10 символов календарной даты без перевода через UTC.
`instant` и checkedAt используют именованную IANA `Asia/Qyzylorda` через timezone0.11.2
и встроенную default database; это не timezone устройства и не фиксированный offset.
Неизвестный dueKind имеет явное пояснение. Невалидная дата известного формата/checkedAt
даёт invalidResponse, а не фиктивную дату. При обновлении IANA менять пакет осознанно.

## Переходы и обновление

Сначала общая A06 `mobileTargetForServerHref`, затем соответствие kind→detail page
и `AppRoute.allows` текущего пользователя. Допускаются только наблюдаемые:

- signature/returned: `/service-docs?scope=all&document=...` → S20 `/work/documents/:id`;
- task: `/tasks?task=...` → S23 `/work/tasks/:id`;
- advance: `/advance-ledger?document=...` или `/my-advance-reports?document=...`
  → S34 `/work/advances/:id/report`;
- attendance: `/attendance-review?month=...&person=...&date=...` → S39 день сотрудника,
  только по route guard и валидной календарной дате.

Произвольные URL/scheme/fragment/неизвестные или повторные query keys не открываются.
Literal new/create не принимается за detail ID. Объектный доступ проверит API дочерней
страницы; видимость строки/локальный whitelist этого не заменяют.

`AttentionController.open(item, Future<Object?> Function(String))` блокирует повтор,
ничего не отмечает выполненным и после возврата делает GET независимо от результата.
Дочерние страницы могут вернуть/выбросить общий `ApiFailure` (404/403/409): очередь
покажет пояснение и запросит актуальные данные. Только новый серверный ответ удаляет
строку. Существующие S20/S23/S34/S39 ещё не реализованы; переходы сейчас ведут в их
явные A06 placeholders. Это ограничение S06, не доказательство решения объекта.

## Состояния и жизненный цикл

Первый/повторный запрос — структурный skeleton. Пустая очередь и отсутствие совпадений
фильтра различаются. Ошибки сети/timeout/403/404/409/5xx/invalidResponse показывают
понятное состояние с явным GET retry. 401 использует общий logout; 403 очереди локален
(`revalidateOnForbidden:false`), без повторного цикла me. Мутаций и blind POST retry нет.

Персистентного кэша нет; при ошибке/фоне/local lock прежняя очередь удаляется, offline
имеет экран повтора. Поля фильтра/scroll живут только в памяти того же user/access set.
Account/rights change сбрасывает их; late response проверяет generation/epoch/dispose.
Сеанс/local gate S11 не обходятся. Filter sheet закрывается при потере доступа.

Обновление — открытие/явный refresh/возврат/проверенный resume; web polling15s не
переносится. Подписок/таймеров/push нет. После возврата/обновления восстанавливается
позиция списка. Автотесты отделены от API, ручная/device/iOS приёмка отложена.

Новый пакет только `timezone:0.11.2`, SDK и прежние зависимости не обновлялись.
Источник: [официальная документация timezone](https://pub.dev/packages/timezone/versions/0.11.2),
проверена27.11.2026. Backend/frontend и общая A06 href-таблица не менялись.
