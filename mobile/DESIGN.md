# DS01 — общие элементы Flutter (A05)

Обычное приложение использует `AppTheme.light()` / `dark()` с системным выбором
темы. Его health-экран остаётся временным. Каталог изолирован отдельной точкой
входа и не входит в router приложения:

```powershell
flutter run --release -d web-server --target=lib/main_catalog.dart --web-hostname 127.0.0.1 --web-port 5216
```

В текущей Windows-среде web debug ограничен ошибкой DDC пути SDK из A04;
release проверен. Каталог использует только локальные fixtures, ничего не
запрашивает/сохраняет. Его форма проверяет непустое название; кнопки «Повторить»
меняют только локальный счётчик. Есть разделы Обзор / Типографика / Состояния,
переключатели темы, 100/130/200%, Bold Text и reduced motion. Это инструменты QA,
не пользовательские настройки и не готовая страница S-шагов.

## Токены и интерфейсы

- `lib/core/theme/app_tokens.dart`: `AppColors.light/dark/of(context)`,
  `StatusColors`, `AppSpacing`. Цвета DS01 без новых оттенков по страницам;
  внешние отступы 16 при ширине <360, иначе 20; ритм 8/12/16/24,
  радиусы 14/10, кнопка minHeight 50, touch target 48. `motion(context)` —
  180 мс или 0 при disableAnimations.
- `lib/core/theme/app_typography.dart`: `AppTypography.of(context)` и типизированные
  pageTitle/sectionTitle/itemTitle/body/secondary/caption/status/button/amount/navLabel.
  Все размеры/веса/высоты — DS01. `clock` и `amount` используют tabular figures;
  нет общего отрицательного letterSpacing и ограничения text scaling.
- `lib/core/theme/app_theme.dart`: `AppTheme.light/dark({platform})` — Material
  темы, поля, кнопки, фокус и общие поверхности. Обычный Text по умолчанию body 17.
- `lib/shared/widgets/app_components.dart`: `BrandMark`, `StatusBadge(BadgeStatus)`,
  `AppCard(child, attention)`, `AppRow(title, subtitle, trailing, onTap)`,
  `AppButton(label, onPressed, loading, errorText)`,
  `AppTextField(label, controller, focusNode, enabled, helperText, errorText)`,
  `AppStatePanel(ContentState, onRetry)`.

`BadgeStatus` — только enum представления: signed/pending/draft/returned/rejected;
не копировать его как серверный DTO. Возврат и отказ имеют разные надписи.
`ContentState`: loading/empty/error/offline/permissionDenied/versionConflict.
Повтор появляется только при явно переданном onRetry для error/offline/conflict;
у permissionDenied кнопки нет. Callback не запускается автоматически. При конфликте
предлагается обновить данные, а не повторить мутацию.

`AppTextField` выносит постоянно видимую подпись над полем, чтобы она целиком
переносилась при 200%; Semantics сохраняет имя поля. Disabled не получает фокус.
Loading блокирует кнопку; при reduced motion индикатор статический. Карточки,
строки и кнопки растут по тексту. Группы строк — одна поверхность с разделителями.
Красная кнопка одна на примере формы; обычные повторы текстовые.

## Шрифты и фирменный знак

iOS/macOS: `CupertinoSystemText` при номинальном размере <20,
`CupertinoSystemDisplay` при >=20; fallback — локальный Inter. Файлы шрифтов Apple
не распространяются. Windows/web/Android: локальный **Inter Variable** из официального
тега **v4.1**, вместе с OFL 1.1; пути и происхождение — `assets/fonts/README.md`.
Не называть Android/web рендер идентичным iPhone. Нативный San Francisco и Dynamic
Type на устройстве предстоит проверить на macOS/iPhone в Q03.

Font cmap проверен: все 30 уникальных символов контрольной строки имеют glyph ID >0,
включая казахские буквы, Ё/ё, ₸ и №. Дополнительный fallback для Inter не нужен.
`assets/brand/as-connect-mark.svg` скопирован побайтно из сайта. Для SVG выбран
**flutter_svg 2.3.4**, совместимый с закреплённым Flutter 3.41.7 / Dart 3.11.5;
2.4+ требуют Flutter 3.44 / Dart 3.12. Новых native plugins/OS минимумов нет.

Источники: [Flutter font proxies](https://api.flutter.dev/flutter/painting/TextStyle/fontFamily.html),
[Inter v4.1](https://github.com/rsms/inter/tree/v4.1),
[flutter_svg 2.3.4](https://pub.dev/packages/flutter_svg/versions/2.3.4).

## Проверка

Из mobile:

```powershell
flutter analyze
flutter test
flutter test --dart-define=CAPTURE_A05=true --update-goldens
```

Из корня репозитория: `node work/mobile/A05/check-font.cjs`.

92 теста всего (24 A04 + 68 A05). Каталог проверяется на ширинах
320/360/390/430/768 × текст 100/130/200% × light/dark × Bold Text on/off;
в каждой комбинации три раздела. Есть проверки формы, фокуса/disabled,
семантики статусов, безопасного повтора, reduced motion и 26 контрастных пар.
38 реальных PNG экспортируются только по CAPTURE_A05 в outputs/mobile/A05;
это доказательства текущего рендера Inter, не автоматическое утверждение DS01/A08.
Обычные тесты не зависят от локальных PNG и не сравнивают платформенные шрифты.

Нативные Android/iOS и VoiceOver/TalkBack пока не запускались; ограничения среды
из A04 сохраняются. Backend/frontend и управление сеансом A06 не менялись.
