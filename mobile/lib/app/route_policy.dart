import '../core/session/auth_repository.dart';

const tabRoots = ['/today', '/work', '/chats', '/more'];

class AppRoute {
  const AppRoute(this.path, this.title, this.page);
  final String path, title;
  final int page;
  bool get public => page <= 3;
  int get tab {
    if (page >= 24 && page <= 31) return 2;
    if ([7, 9, 10, 11, 60, 61, 62].contains(page) ||
        (page >= 53 && page <= 59)) {
      return 3;
    }
    if (page >= 13 && page <= 23 ||
        page >= 33 && page <= 52 ||
        page == 8 ||
        page == 12) {
      return 1;
    }
    return 0;
  }

  bool allows(SessionUser user) {
    // Unknown roles fail closed until their contract is explicitly supported.
    if (!const {
      'NONE',
      'ADMIN',
      'MANAGER',
      'BRANCH_DIRECTOR',
      'HR',
      'ACCOUNTING',
      'DEPUTY',
      'DIRECTOR',
    }.contains(user.role)) {
      return false;
    }
    final required = switch (page) {
      7 => 'notifications:read',
      >= 24 && <= 31 => page == 30 ? 'news:manage' : 'news:read',
      36 || 37 => 'finance:read',
      38 || 39 => 'timesheet:read',
      40 => 'attendance:review',
      41 || 42 => 'timesheet:manage',
      45 || 46 => 'people:read',
      47 => 'people:manage',
      48 || 49 => 'meetings:manage',
      >= 50 && <= 52 => 'reports:read',
      >= 55 && <= 57 => 'directories:manage',
      58 => 'audit:read',
      59 => 'integrations:manage',
      _ => null,
    };
    if ([53, 62].contains(page)) return user.role == 'DIRECTOR';
    if (page == 54) return user.role != 'NONE';
    if (page == 14 || page == 15 || page == 16 || page == 17 || page == 18) {
      return const [
        'documents:self',
        'documents:department',
        'documents:company',
      ].any(user.permissions.contains);
    }
    // Directory visibility and direct entry share the same section permissions.
    if ([13, 33, 44].contains(page)) {
      return const [
        'documents:self',
        'documents:department',
        'documents:company',
      ].any(user.permissions.contains);
    }
    if (page == 43) {
      return const [
        'people:manage',
        'documents:department',
        'dashboard:company',
        'dashboard:area',
      ].any(user.permissions.contains);
    }
    // Object access (documents/tasks/files/etc.) remains a server decision.
    // No mutation rights are inferred from this navigation policy.
    return required == null || user.permissions.contains(required);
  }

  bool matches(String location) {
    final actual = Uri.tryParse(location);
    if (actual == null ||
        actual.hasScheme ||
        actual.hasAuthority ||
        actual.hasQuery ||
        actual.hasFragment ||
        location.contains('%') ||
        location.contains('\\')) {
      return false;
    }
    final parts = path.split('/');
    final values = actual.path.split('/');
    if (parts.length != values.length) return false;
    for (var i = 0; i < parts.length; i++) {
      if (parts[i].startsWith(':')) {
        if (!RegExp(r'^[a-zA-Z0-9_-]{1,128}$').hasMatch(values[i])) {
          return false;
        }
      } else if (parts[i] != values[i]) {
        return false;
      }
    }
    return true;
  }
}

// Prefer literals to parameters: /chats/news/new before /chats/:id/info.
List<AppRoute> get sortedRoutes => [...appRoutes]
  ..sort((a, b) {
    final aa = a.path.split('/'), bb = b.path.split('/');
    for (var i = 0; i < aa.length && i < bb.length; i++) {
      final order = (aa[i].startsWith(':') ? 1 : 0).compareTo(
        bb[i].startsWith(':') ? 1 : 0,
      );
      if (order != 0) return order;
    }
    return bb.length.compareTo(aa.length);
  });
AppRoute? routeFor(String path) {
  for (final route in sortedRoutes) {
    if (route.matches(path)) return route;
  }
  return null;
}

/// Only relative, observed server hrefs. Unknown keys/duplicate keys are rejected.
/// Never launch a web URL or accept an arbitrary redirect/returnTo parameter.
String? mobileTargetForServerHref(String href) {
  if (!href.startsWith('/') ||
      href.startsWith('//') ||
      href.contains('\\') ||
      href.contains('%') ||
      href.contains(RegExp(r'[\x00-\x20]'))) {
    return null;
  }
  final uri = Uri.tryParse(href);
  if (uri == null ||
      uri.hasScheme ||
      uri.hasAuthority ||
      uri.hasFragment ||
      uri.queryParametersAll.values.any((v) => v.length != 1)) {
    return null;
  }
  final q = uri.queryParameters;
  bool keys(Set<String> allowed) => q.keys.every(allowed.contains);
  String? id(String key) {
    final v = q[key];
    return v != null && RegExp(r'^[a-zA-Z0-9_-]{1,128}$').hasMatch(v)
        ? v
        : null;
  }

  switch (uri.path) {
    case '/service-docs':
      if (!keys({'scope', 'document'}) ||
          (q.containsKey('scope') && !{'all', 'mine'}.contains(q['scope']))) {
        return null;
      }
      return id('document') == null
          ? null
          : '/work/documents/${id('document')}';
    case '/tasks':
      return keys({'task'}) && id('task') != null
          ? '/work/tasks/${id('task')}'
          : null;
    case '/advance-ledger':
    case '/my-advance-reports':
      return keys({'document'}) && id('document') != null
          ? '/work/advances/${id('document')}/report'
          : null;
    case '/attendance-review':
      if (!keys({'month', 'person', 'date'}) ||
          id('person') == null ||
          !RegExp(r'^\d{4}-\d{2}$').hasMatch(q['month'] ?? '') ||
          !RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(q['date'] ?? '')) {
        return null;
      }
      // Preserve the identified day, never the whole server query/filter state.
      return '/work/time/people/${id('person')}/days/${q['date']}';
    default:
      return null;
  }
}

// Paths and page IDs from PAGE_INDEX.md; business screens remain S steps.
const appRoutes = <AppRoute>[
  AppRoute('/boot', 'Запуск и восстановление сеанса', 1),
  AppRoute('/login', 'Вход', 2),
  AppRoute('/register', 'Регистрация и ожидание активации', 3),
  AppRoute('/settings/password', 'Смена пароля', 4),
  AppRoute('/today', 'Сегодня', 5),
  AppRoute('/attention', 'Мои действия', 6),
  AppRoute('/notifications', 'Уведомления', 7),
  AppRoute('/work', 'Работа — каталог разделов', 8),
  AppRoute('/more', 'Ещё', 9),
  AppRoute('/profile', 'Мой профиль', 10),
  AppRoute('/settings', 'Настройки приложения', 11),
  AppRoute('/calendar', 'Мой календарь', 12),
  AppRoute('/work/documents', 'Документы — список', 13),
  AppRoute('/work/documents/new', 'Выбор типа документа', 14),
  AppRoute('/work/documents/new/letter', 'Служебное письмо — форма', 15),
  AppRoute('/work/documents/new/advance', 'Заявка на аванс', 16),
  AppRoute(
    '/work/documents/new/leave',
    'Кадровое заявление: отпуск и увольнение',
    17,
  ),
  AppRoute('/work/documents/new/trip', 'Командировка — форма', 18),
  AppRoute(
    '/work/hr/orders/:id/edit',
    'Кадровые приказы и оформление приёма',
    19,
  ),
  AppRoute('/work/documents/:id', 'Документ и согласование', 20),
  AppRoute('/work/documents/:id/sign', 'Мобильная ЭЦП', 21),
  AppRoute('/work/tasks', 'Задачи — список', 22),
  AppRoute('/work/tasks/:id', 'Карточка и редактор задачи', 23),
  AppRoute('/work/tasks/new', 'Карточка и редактор задачи', 23),
  AppRoute('/chats', 'Переписки — список', 24),
  AppRoute('/chats/:id', 'Переписка', 25),
  AppRoute('/chats/:id/info', 'Информация о переписке', 26),
  AppRoute('/chats/new', 'Создание личного чата и группы', 27),
  AppRoute('/chats/news', 'Новостной канал', 28),
  AppRoute('/chats/news/:messageId', 'Публикация и комментарии', 29),
  AppRoute('/chats/news/new', 'Редактор публикации', 30),
  AppRoute('/calls/:id', 'Аудио- и видеозвонок', 31),
  AppRoute('/team-events', 'События команды и приветствие', 32),
  AppRoute('/work/my-advances', 'Мои авансы', 33),
  AppRoute('/work/advances/:id/report', 'Авансовый отчёт — обзор', 34),
  AppRoute('/work/advances/:id/expenses/new', 'Расход и чек', 35),
  AppRoute('/work/finance', 'Финансовый обзор', 36),
  AppRoute('/work/finance/ledger', 'Учёт авансов: выдача и возврат', 37),
  AppRoute('/work/time', 'Табель — месяц', 38),
  AppRoute('/work/time/people/:id/days/:date', 'День сотрудника и проходы', 39),
  AppRoute('/work/time/reviews', 'Проверка отклонений', 40),
  AppRoute('/work/time/schedules', 'Графики сотрудников', 41),
  AppRoute('/work/time/settings', 'Правила табеля', 42),
  AppRoute('/work/vacations', 'График отпусков', 43),
  AppRoute('/work/trip-calendar', 'График командировок', 44),
  AppRoute('/work/people', 'Сотрудники — список', 45),
  AppRoute('/work/people/:id', 'Карточка сотрудника и рабочее досье', 46),
  AppRoute('/work/people/new', 'Создание и изменение сотрудника', 47),
  AppRoute('/work/people/:id/edit', 'Создание и изменение сотрудника', 47),
  AppRoute('/work/meetings', 'Протоколы собраний', 48),
  AppRoute('/work/meetings/new', 'Протокол: просмотр и создание', 49),
  AppRoute('/work/meetings/:id', 'Протокол: просмотр и создание', 49),
  AppRoute('/work/reports/spending', 'Аналитика расходов', 50),
  AppRoute('/work/reports/attendance', 'Отчёт посещаемости', 51),
  AppRoute('/work/reports/approvals', 'Сроки согласования', 52),
  AppRoute('/work/management/routes', 'Маршруты согласования', 53),
  AppRoute('/work/management/delegations', 'Замещение согласующих', 54),
  AppRoute('/work/directories/organizations', 'Организации', 55),
  AppRoute('/work/directories/departments', 'Подразделения', 56),
  AppRoute('/work/directories/catalog', 'Номенклатура', 57),
  AppRoute('/work/management/audit', 'Журнал действий', 58),
  AppRoute('/work/management/integrations', 'Интеграции и СКУД', 59),
  AppRoute('/about', 'О приложении и помощь', 60),
  AppRoute('/files/:attachmentId', 'Просмотр и передача файлов', 61),
  AppRoute('/work/management/users', 'Учётные записи и роли', 62),
];
