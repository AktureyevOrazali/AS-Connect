import 'package:flutter/foundation.dart';
import '../../app/route_policy.dart';
import '../../core/session/auth_repository.dart';
import '../../core/session/session_controller.dart';

class WorkEntry {
  const WorkEntry(this.path, this.title, this.description);
  final String path, title, description;
}

class WorkGroup {
  const WorkGroup(this.title, this.entries);
  final String title;
  final List<WorkEntry> entries;
}

const workPrimary = [
  WorkEntry('/work/documents', 'Документы', 'Создание и согласование'),
  WorkEntry('/work/tasks', 'Задачи', 'Личные и командные'),
];
const workGroups = [
  WorkGroup('Планирование', [
    WorkEntry('/calendar', 'Мой календарь', 'График, отсутствия и сроки'),
    WorkEntry(
      '/work/trip-calendar',
      'График командировок',
      'Поездки сотрудников',
    ),
    WorkEntry('/work/meetings', 'Протоколы собраний', 'Участники и решения'),
  ]),
  WorkGroup('Рабочее время', [
    WorkEntry('/work/time', 'Табель', 'Рабочие часы и проходы'),
    WorkEntry(
      '/work/time/reviews',
      'Проверка отклонений',
      'Опоздания и неполные проходы',
    ),
    WorkEntry(
      '/work/time/schedules',
      'Графики сотрудников',
      'Рабочие дни и смены',
    ),
    WorkEntry(
      '/work/time/settings',
      'Правила табеля',
      'Нормы и праздничные дни',
    ),
  ]),
  WorkGroup('Авансы и финансы', [
    WorkEntry('/work/my-advances', 'Мои авансы', 'Авансы, расходы и чеки'),
    WorkEntry(
      '/work/finance',
      'Финансовый обзор',
      'Выдачи, расходы и возвраты',
    ),
    WorkEntry('/work/finance/ledger', 'Учёт авансов', 'Операции и остатки'),
  ]),
  WorkGroup('Сотрудники', [
    WorkEntry(
      '/work/people',
      'Сотрудники и профили',
      'Карточки и рабочее досье',
    ),
    WorkEntry(
      '/work/vacations',
      'График отпусков',
      'Планируемые и фактические отпуска',
    ),
  ]),
  WorkGroup('Аналитика', [
    WorkEntry(
      '/work/reports/spending',
      'Аналитика расходов',
      'Заявки и направления расходов',
    ),
    WorkEntry(
      '/work/reports/attendance',
      'Отчёт посещаемости',
      'Опоздания и полнота проходов',
    ),
    WorkEntry(
      '/work/reports/approvals',
      'Сроки согласования',
      'Просрочки и нагрузка',
    ),
  ]),
];

List<WorkEntry> workEntriesFor(SessionUser user) =>
    [...workPrimary, for (final group in workGroups) ...group.entries]
        .where((entry) => routeFor(entry.path)?.allows(user) == true)
        .toList(growable: false);

/// Only navigation preferences, scoped to the current account and access set.
/// Owned above branch pages so /boot can check me without losing scroll/history.
class WorkHubController extends ChangeNotifier {
  WorkHubController(this.session) {
    session.addListener(_changed);
    _changed();
  }
  final SessionController session;
  SessionUser? _bound;
  final _recent = <String>[];
  bool _disposed = false, _opening = false;
  double scrollOffset = 0;
  bool get opening => _opening;
  List<WorkEntry> get entries =>
      session.authorized && !session.user!.mustChangePassword
      ? workEntriesFor(session.user!)
      : const [];
  List<WorkEntry> get primary => entries
      .where((entry) => workPrimary.any((p) => p.path == entry.path))
      .toList(growable: false);
  List<WorkGroup> get groups {
    final allowed = entries.map((entry) => entry.path).toSet();
    return [
      for (final group in workGroups)
        if (group.entries.any((entry) => allowed.contains(entry.path)))
          WorkGroup(
            group.title,
            group.entries
                .where((entry) => allowed.contains(entry.path))
                .toList(growable: false),
          ),
    ];
  }

  List<WorkEntry> get recent => [
    for (final path in _recent) ...entries.where((entry) => entry.path == path),
  ];

  void _changed() {
    final user = session.user;
    if (user == null || _bound == null || !_bound!.sameAccess(user)) {
      _recent.clear();
      scrollOffset = 0;
      _bound = user;
    }
    if (!_disposed) notifyListeners();
  }

  Future<void> open(String path, Future<void> Function(String) navigate) async {
    if (_disposed || _opening || !entries.any((entry) => entry.path == path)) {
      return;
    }
    _opening = true;
    _recent.remove(path);
    _recent.insert(0, path);
    if (_recent.length > 3) _recent.removeLast();
    notifyListeners();
    try {
      await navigate(path);
    } finally {
      _opening = false;
      if (!_disposed) notifyListeners();
    }
  }

  @override
  void dispose() {
    _disposed = true;
    session.removeListener(_changed);
    super.dispose();
  }
}
