import 'dart:async';
import 'package:flutter/foundation.dart';
import '../../app/route_policy.dart';
import '../../core/formatting/portal_time.dart';
import '../../core/network/api_client.dart';
import '../../core/session/auth_repository.dart';
import '../../core/session/session_controller.dart';
import 'tasks_model.dart';

class TasksRepository {
  TasksRepository(this.session);
  final SessionController session;
  Future<List<MineTask>> load() async {
    final user = session.user!;
    return MineTask.parseList(
      await session.request(
        'GET',
        '/global-tasks?scope=mine',
        revalidateOnForbidden: false,
      ),
      user,
    );
  }

  Future<MineTask> setStatus(MineTask task, String desired) async {
    if (!taskUuid(task.id) || task.nextStatus != desired) {
      throw const ApiFailure(ApiErrorKind.validation);
    }
    final user = session.user!;
    final raw = await session.request(
      'PATCH',
      '/global-tasks/${task.id}/status',
      body: {'status': desired},
      revalidateOnForbidden: false,
    );
    try {
      final updated = MineTask.parse(raw, user);
      if (updated == null ||
          updated.id != task.id ||
          updated.status != desired) {
        throw const FormatException();
      }
      return updated;
    } catch (_) {
      throw const ApiFailure(ApiErrorKind.invalidResponse);
    }
  }
}

class TasksController extends ChangeNotifier {
  TasksController(this.session, {DateTime Function()? now, this.onDataChanged})
    : now = now ?? DateTime.now,
      repository = TasksRepository(session) {
    session.addListener(_changed);
    _changed();
  }
  final SessionController session;
  final TasksRepository repository;
  final DateTime Function() now;
  final VoidCallback? onDataChanged;
  List<MineTask>? tasks;
  ApiFailure? failure;
  String? notice, mutationId, _scope;
  final uncertain = <String, String>{}, rowErrors = <String, String>{};
  SessionUser? _bound;
  TaskPeriod period = TaskPeriod.all;
  bool loading = false, opening = false, _activated = false, _disposed = false;
  int _epoch = 0, _mutationEpoch = 0, _openEpoch = 0;
  double scrollOffset = 0;
  bool get ready =>
      session.authorized &&
      !session.user!.mustChangePassword &&
      routeFor('/work/tasks')!.allows(session.user!);
  String get today => PortalTime.dateKey(now());
  bool get busy => mutationId != null;
  List<MineTask> get visible {
    final rows = (tasks ?? const <MineTask>[])
        .where((t) => t.inPeriod(period, today))
        .toList();
    rows.sort((a, b) {
      final group = a.group(today).index.compareTo(b.group(today).index);
      return group != 0
          ? group
          : (a.dueDay ?? '9999').compareTo(b.dueDay ?? '9999');
    });
    return rows;
  }

  int get completed => visible.where((t) => t.done).length;
  void _changed() {
    if (_disposed) return;
    final user = session.user;
    if (user == null || _bound == null || !_bound!.sameAccess(user)) {
      if (user?.id != _bound?.id || user?.personId != _bound?.personId) {
        uncertain.clear();
      }
      _bound = user;
      period = TaskPeriod.all;
      scrollOffset = 0;
      notice = null;
      rowErrors.clear();
      _scope = null;
      opening = false;
      _openEpoch++;
    }
    if (!ready) {
      _epoch++;
      _mutationEpoch++;
      mutationId = null;
      tasks = null;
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
    if (ready && !opening && !busy) unawaited(load());
  }

  void deactivate() {
    _activated = false;
  }

  void setPeriod(TaskPeriod value) {
    if (_disposed || !ready || busy || opening) return;
    period = value;
    scrollOffset = 0;
    notifyListeners();
  }

  Future<void> load() async {
    if (_disposed || !ready || loading || busy) return;
    final epoch = ++_epoch, scope = session.cacheScope;
    _scope = scope;
    loading = true;
    failure = null;
    tasks = null;
    notifyListeners();
    try {
      final result = await repository.load();
      if (!_current(epoch, scope)) return;
      tasks = result;
      var reconciled = false;
      for (final task in result) {
        if (uncertain[task.id] == task.status) {
          uncertain.remove(task.id);
          rowErrors.remove(task.id);
          reconciled = true;
        }
      }
      if (reconciled) {
        notice = 'Текущий статус проверен на сервере.';
        onDataChanged?.call();
      }
    } on ApiFailure catch (error) {
      if (!_current(epoch, scope)) return;
      failure = error;
    }
    loading = false;
    notifyListeners();
  }

  bool _current(int epoch, String? scope) =>
      !_disposed && ready && epoch == _epoch && scope == session.cacheScope;
  Future<void> changeStatus(MineTask task) async {
    if (_disposed ||
        !ready ||
        loading ||
        opening ||
        busy ||
        uncertain.containsKey(task.id) ||
        tasks?.contains(task) != true ||
        task.nextStatus == null) {
      return;
    }
    final desired = task.nextStatus!,
        scope = session.cacheScope,
        epoch = ++_mutationEpoch;
    mutationId = task.id;
    uncertain[task.id] = desired;
    rowErrors.remove(task.id);
    notice = null;
    _epoch++;
    notifyListeners();
    try {
      final updated = await repository.setStatus(task, desired);
      if (_disposed ||
          epoch != _mutationEpoch ||
          !ready ||
          scope != session.cacheScope) {
        return;
      }
      tasks = List.unmodifiable(
        tasks!.map((t) => t.id == task.id ? updated : t),
      );
      uncertain.remove(task.id);
      notice = 'Статус подтверждён сервером.';
    } on ApiFailure catch (error) {
      if (_disposed ||
          epoch != _mutationEpoch ||
          !ready ||
          scope != session.cacheScope) {
        return;
      }
      if ({
        ApiErrorKind.validation,
        ApiErrorKind.forbidden,
        ApiErrorKind.notFound,
        ApiErrorKind.conflict,
        ApiErrorKind.rateLimited,
      }.contains(error.kind)) {
        uncertain.remove(task.id);
      }
      rowErrors[task.id] = 'Не удалось изменить статус. ${error.message}';
      notice = rowErrors[task.id];
    } finally {
      if (!_disposed &&
          epoch == _mutationEpoch &&
          ready &&
          scope == session.cacheScope) {
        mutationId = null;
        onDataChanged?.call();
        // A safe GET reconciles uncertain PATCH; it never replays the mutation.
        await load();
        if (!_disposed) notifyListeners();
      }
    }
  }

  Future<void> open(
    MineTask task,
    Future<Object?> Function(String) navigate,
  ) async {
    if (_disposed ||
        !ready ||
        loading ||
        busy ||
        opening ||
        tasks?.contains(task) != true) {
      return;
    }
    final path = task.target(session.user!);
    if (path == null) return;
    final epoch = ++_openEpoch;
    opening = true;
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
    _mutationEpoch++;
    _openEpoch++;
    tasks = null;
    uncertain.clear();
    session.removeListener(_changed);
    super.dispose();
  }
}
