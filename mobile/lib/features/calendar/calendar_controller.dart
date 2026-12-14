import 'dart:async';
import 'package:flutter/foundation.dart';
import '../../app/route_policy.dart';
import '../../core/formatting/portal_time.dart';
import '../../core/network/api_client.dart';
import '../../core/session/auth_repository.dart';
import '../../core/session/session_controller.dart';
import 'calendar_model.dart';

class CalendarRepository {
  CalendarRepository(this.session);
  final SessionController session;
  Future<CalendarSnapshot> load(CalendarMonth month, String personId) async =>
      CalendarSnapshot.parse(
        await session.request(
          'GET',
          '/operations/my-calendar?month=${month.key}',
          revalidateOnForbidden: false,
        ),
        month,
        personId,
      );
}

class CalendarController extends ChangeNotifier {
  CalendarController(this.session, {DateTime Function()? now})
    : now = now ?? DateTime.now,
      repository = CalendarRepository(session) {
    _reset();
    session.addListener(_changed);
    _changed();
  }
  final SessionController session;
  final CalendarRepository repository;
  final DateTime Function() now;
  late CalendarMonth month;
  late String selected;
  CalendarMode mode = CalendarMode.agenda;
  CalendarSnapshot? snapshot;
  ApiFailure? failure;
  String? notice, _scope;
  SessionUser? _bound;
  bool loading = false, opening = false, _activated = false, _disposed = false;
  int _epoch = 0, _openEpoch = 0;
  double scrollOffset = 0;
  bool get ready =>
      session.authorized &&
      !session.user!.mustChangePassword &&
      routeFor('/calendar')!.allows(session.user!);
  bool get hasPerson => session.user?.personId != null;
  String get today => PortalTime.dateKey(now());
  CalendarDay get selectedDay =>
      snapshot?.days[selected] ?? CalendarDay(selected);
  void _reset() {
    selected = today;
    month = CalendarMonth(selected.substring(0, 7));
    mode = CalendarMode.agenda;
    scrollOffset = 0;
  }

  void _changed() {
    if (_disposed) return;
    final user = session.user;
    if (user == null || _bound == null || !_bound!.sameAccess(user)) {
      _bound = user;
      _reset();
      _scope = null;
      _openEpoch++;
      opening = false;
      notice = null;
    }
    if (!ready) {
      _epoch++;
      snapshot = null;
      failure = null;
      loading = false;
      _scope = null;
    } else if (_activated && !opening && _scope != session.cacheScope) {
      unawaited(load());
    }
    notifyListeners();
  }

  void activate() {
    if (_disposed) return;
    _activated = true;
    if (ready && !opening) unawaited(load());
  }

  void deactivate() {
    _activated = false;
  }

  void invalidate() {
    if (_disposed) return;
    _epoch++;
    _scope = null;
    snapshot = null;
    loading = false;
    failure = null;
    if (_activated && ready && !opening) {
      unawaited(load());
    } else {
      notifyListeners();
    }
  }

  void setMode(CalendarMode value) {
    if (!ready || _disposed || opening) return;
    mode = value;
    scrollOffset = 0;
    notifyListeners();
  }

  void selectDay(String day) {
    if (!ready || _disposed || opening || !month.contains(day)) return;
    selected = day;
    notifyListeners();
  }

  Future<void> selectMonth(CalendarMonth value, {String? selectedDay}) async {
    if (_disposed || !ready || opening || value.key == month.key) return;
    final oldDay = int.parse(selected.substring(8));
    month = value;
    selected = selectedDay != null && value.contains(selectedDay)
        ? selectedDay
        : value.day(oldDay.clamp(1, value.length));
    scrollOffset = 0;
    notice = null;
    // A changed month supersedes a pending read; generation/epoch prevent races.
    loading = false;
    await load();
  }

  String? weekTarget(int direction) {
    final date = DateTime.utc(
      month.year,
      month.month,
      int.parse(selected.substring(8)),
    ).add(Duration(days: direction * 7));
    return date.year >= 1900 && date.year <= 2100
        ? date.toIso8601String().substring(0, 10)
        : null;
  }

  Future<void> moveWeek(int direction) async {
    if (_disposed || !ready || opening) return;
    final target = weekTarget(direction);
    if (target == null) return;
    if (month.contains(target)) {
      selectDay(target);
    } else {
      await selectMonth(
        CalendarMonth(target.substring(0, 7)),
        selectedDay: target,
      );
    }
  }

  Future<void> load() async {
    if (_disposed || !ready || loading) return;
    final epoch = ++_epoch, scope = session.cacheScope;
    _scope = scope;
    failure = null;
    snapshot = null;
    if (!hasPerson) {
      loading = false;
      notifyListeners();
      return;
    }
    loading = true;
    notifyListeners();
    final requestMonth = month;
    try {
      final result = await repository.load(
        requestMonth,
        session.user!.personId!,
      );
      if (!_current(epoch, scope) || requestMonth.key != month.key) return;
      snapshot = result;
    } on ApiFailure catch (error) {
      if (!_current(epoch, scope)) return;
      failure = error;
    }
    loading = false;
    notifyListeners();
  }

  bool _current(int epoch, String? scope) =>
      !_disposed && ready && epoch == _epoch && scope == session.cacheScope;
  Future<void> openTask(
    CalendarTask task,
    Future<Object?> Function(String) navigate,
  ) async {
    if (_disposed ||
        !ready ||
        loading ||
        opening ||
        snapshot?.days.values.any((day) => day.tasks.contains(task)) != true) {
      return;
    }
    final path = task.target(session.user!);
    if (path == null) return;
    await _open(path, navigate);
  }

  Future<void> openProfile(Future<Object?> Function(String) navigate) async {
    if (_disposed || !ready || opening) return;
    await _open('/profile', navigate);
  }

  Future<void> _open(
    String path,
    Future<Object?> Function(String) navigate,
  ) async {
    final epoch = ++_openEpoch;
    opening = true;
    notice = null;
    notifyListeners();
    Object? result;
    try {
      result = await navigate(path);
    } on ApiFailure catch (error) {
      result = error;
    } finally {
      if (!_disposed && epoch == _openEpoch) {
        opening = false;
        if (result is ApiFailure) notice = result.message;
        if (ready) await load();
        if (!_disposed) notifyListeners();
      }
    }
  }

  @override
  void dispose() {
    _disposed = true;
    _epoch++;
    _openEpoch++;
    snapshot = null;
    session.removeListener(_changed);
    super.dispose();
  }
}
