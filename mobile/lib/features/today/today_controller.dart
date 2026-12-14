import 'dart:async';
import 'package:flutter/foundation.dart';
import '../../app/route_policy.dart';
import '../../core/formatting/portal_time.dart';
import '../../core/network/api_client.dart';
import '../../core/session/auth_repository.dart';
import '../../core/session/session_controller.dart';
import '../attention/attention_controller.dart';
import '../attention/attention_model.dart';
import '../calendar/calendar_controller.dart';
import '../calendar/calendar_model.dart';
import '../tasks/tasks_controller.dart';
import '../tasks/tasks_model.dart';

class TodaySection<T> {
  T? value;
  ApiFailure? failure;
  bool loading = false;
  int epoch = 0;
  Future<void>? running;
  void clear() {
    epoch++;
    value = null;
    failure = null;
    loading = false;
    running = null;
  }
}

class TodayController extends ChangeNotifier {
  TodayController(this.session, {DateTime Function()? now})
    : now = now ?? DateTime.now,
      attentionRepository = AttentionRepository(session),
      tasksRepository = TasksRepository(session),
      calendarRepository = CalendarRepository(session) {
    session.addListener(_changed);
    _changed();
  }
  final SessionController session;
  final DateTime Function() now;
  final AttentionRepository attentionRepository;
  final TasksRepository tasksRepository;
  final CalendarRepository calendarRepository;
  final attention = TodaySection<AttentionSnapshot>(),
      tasks = TodaySection<List<MineTask>>(),
      calendar = TodaySection<CalendarSnapshot>();
  SessionUser? _bound;
  String? _scope;
  bool _disposed = false, _activated = false, opening = false;
  int _openEpoch = 0;
  double scrollOffset = 0;
  bool get allowed =>
      session.user?.permissions.contains('dashboard:personal') == true;
  bool get ready =>
      session.authorized &&
      !session.user!.mustChangePassword &&
      allowed &&
      routeFor('/today')!.allows(session.user!);
  bool get hasPerson => session.user?.personId != null;
  bool get busy => attention.loading || tasks.loading || calendar.loading;
  String get today => PortalTime.dateKey(now());
  String get name => session.user?.name?.trim().isNotEmpty == true
      ? session.user!.name!.trim()
      : 'Пользователь';
  bool get canReadDocuments =>
      session.user?.permissions.any(
        {
          'documents:self',
          'documents:department',
          'documents:company',
        }.contains,
      ) ==
      true;
  int? get documentActions => attention.value?.items
      .where((i) => i.kind == 'signature' || i.kind == 'returned')
      .length;
  int? get taskActions =>
      attention.value?.items.where((i) => i.kind == 'task').length;
  int get completed => tasks.value?.where((t) => t.done).length ?? 0;
  List<MineTask> get previewTasks {
    final rows = (tasks.value ?? const <MineTask>[])
        .where((t) => !t.done)
        .toList();
    rows.sort((a, b) => (a.dueDay ?? '9999').compareTo(b.dueDay ?? '9999'));
    return rows.take(3).toList(growable: false);
  }

  CalendarDay? get day => calendar.value?.days[today];
  void _clear() {
    attention.clear();
    tasks.clear();
    calendar.clear();
  }

  void _changed() {
    if (_disposed) return;
    final user = session.user;
    if (user == null || _bound == null || !_bound!.sameAccess(user)) {
      _bound = user;
      scrollOffset = 0;
      opening = false;
      _openEpoch++;
      _scope = null;
      _clear();
    }
    if (!ready) {
      _scope = null;
      _clear();
    } else if (_scope != session.cacheScope) {
      _clear();
      _scope = session.cacheScope;
      if (_activated && !opening) unawaited(refresh());
    }
    notifyListeners();
  }

  void activate() {
    if (_disposed) return;
    _activated = true;
    if (ready && !opening) unawaited(refresh());
  }

  void deactivate() {
    _activated = false;
  }

  Future<void> refresh() async {
    if (_disposed || !ready || opening) return;
    await Future.wait([
      loadAttention(),
      loadTasks(),
      if (hasPerson) loadCalendar(),
    ]);
  }

  Future<void> _load<T>(TodaySection<T> section, Future<T> Function() request) {
    if (_disposed || !ready) return Future.value();
    if (section.running != null) return section.running!;
    final epoch = ++section.epoch, scope = session.cacheScope;
    section.value = null;
    section.failure = null;
    section.loading = true;
    notifyListeners();
    final running = () async {
      try {
        final result = await request();
        if (_disposed ||
            !ready ||
            section.epoch != epoch ||
            scope != session.cacheScope) {
          return;
        }
        section.value = result;
      } on ApiFailure catch (error) {
        if (_disposed ||
            !ready ||
            section.epoch != epoch ||
            scope != session.cacheScope) {
          return;
        }
        section.failure = error;
      }
      if (!_disposed && section.epoch == epoch) {
        section.running = null;
        section.loading = false;
        notifyListeners();
      }
    }();
    section.running = running;
    return running;
  }

  Future<void> loadAttention() => _load(attention, attentionRepository.load);
  Future<void> loadTasks() => _load(tasks, tasksRepository.load);
  Future<void> loadCalendar() {
    if (!hasPerson || !ready) return Future.value();
    final month = CalendarMonth(today.substring(0, 7)),
        person = session.user!.personId!;
    return _load(calendar, () => calendarRepository.load(month, person));
  }

  void invalidate() {
    if (_disposed) return;
    _clear();
    if (_activated && ready && !opening) {
      unawaited(refresh());
    } else {
      notifyListeners();
    }
  }

  Future<void> open(
    String path,
    Future<Object?> Function(String) navigate,
  ) async {
    if (_disposed ||
        !ready ||
        opening ||
        !const {
          '/attention',
          '/work/tasks',
          '/calendar',
          '/profile',
          '/work/documents/new',
        }.contains(path) ||
        routeFor(path)?.allows(session.user!) != true) {
      return;
    }
    final epoch = ++_openEpoch;
    opening = true;
    notifyListeners();
    try {
      await navigate(path);
    } finally {
      if (!_disposed && epoch == _openEpoch) {
        opening = false;
        if (ready) await refresh();
        if (!_disposed) notifyListeners();
      }
    }
  }

  @override
  void dispose() {
    _disposed = true;
    _openEpoch++;
    _clear();
    session.removeListener(_changed);
    super.dispose();
  }
}
