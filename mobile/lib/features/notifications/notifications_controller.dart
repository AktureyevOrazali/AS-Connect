import 'dart:async';
import 'package:flutter/foundation.dart';
import '../../app/route_policy.dart';
import '../../core/formatting/portal_time.dart';
import '../../core/network/api_client.dart';
import '../../core/session/auth_repository.dart';
import '../../core/session/session_controller.dart';
import 'notifications_model.dart';

class NotificationsRepository {
  NotificationsRepository(this.session);
  final SessionController session;
  Future<List<NotificationItem>> load() async => NotificationItem.parseList(
    await session.request(
      'GET',
      '/operations/notifications',
      revalidateOnForbidden: false,
    ),
  );
  Future<void> markRead(String id) async {
    final actor = session.user!.id;
    final result = await session.request(
      'POST',
      '/operations/notifications/${Uri.encodeComponent(id)}/read',
      revalidateOnForbidden: false,
    );
    if (result is! Map ||
        result['userId'] != actor ||
        result['eventId'] != id ||
        result['readAt'] is! String ||
        PortalTime.parseInstant(result['readAt'] as String) == null) {
      throw const ApiFailure(ApiErrorKind.invalidResponse);
    }
  }
}

class NotificationsController extends ChangeNotifier {
  NotificationsController(this.session)
    : repository = NotificationsRepository(session) {
    session.addListener(_changed);
    _changed();
  }
  final SessionController session;
  final NotificationsRepository repository;
  List<NotificationItem>? items;
  ApiFailure? failure;
  String? notice;
  DateTime? checkedAt;
  bool unreadOnly = true, loading = false, reading = false, opening = false;
  bool _disposed = false, _active = false;
  int _epoch = 0;
  String? _scope;
  SessionUser? _bound;
  final uncertain = <String>{};
  double scrollOffset = 0;
  bool get ready =>
      session.authorized &&
      !session.user!.mustChangePassword &&
      routeFor('/notifications')!.allows(session.user!);
  bool get busy => loading || reading || opening;
  int? get unreadCount => items?.where((i) => !i.read).length;
  List<NotificationItem> get visible =>
      items?.where((i) => !unreadOnly || !i.read).toList() ?? const [];
  bool canRead(NotificationItem item) =>
      ready &&
      !busy &&
      failure == null &&
      !item.read &&
      !uncertain.contains(item.id) &&
      items?.contains(item) == true;
  void _changed() {
    if (_disposed) return;
    final user = session.user;
    if (user == null || _bound == null || !_bound!.sameAccess(user)) {
      _bound = user;
      uncertain.clear();
      unreadOnly = true;
      scrollOffset = 0;
      _scope = null;
      items = null;
      checkedAt = null;
      notice = null;
      _epoch++;
      loading = reading = opening = false;
    }
    if (!ready) {
      _epoch++;
      items = null;
      checkedAt = null;
      failure = null;
      loading = reading = opening = false;
      _scope = null;
    } else if (_active && _scope != session.cacheScope) {
      unawaited(load());
    }
    notifyListeners();
  }

  void activate() {
    _active = true;
    if (ready) unawaited(load());
  }

  void deactivate() {
    _active = false;
  }

  void setUnreadOnly(bool value) {
    if (!ready || busy) return;
    unreadOnly = value;
    scrollOffset = 0;
    notifyListeners();
  }

  bool _current(int epoch, String? scope) =>
      !_disposed && ready && epoch == _epoch && scope == session.cacheScope;
  Future<void> load() async {
    if (_disposed || !ready || busy) return;
    final epoch = ++_epoch, scope = session.cacheScope;
    _scope = scope;
    loading = true;
    failure = null;
    notifyListeners();
    try {
      final result = await repository.load();
      if (!_current(epoch, scope)) return;
      items = result;
      checkedAt = DateTime.now();
      // An unread result cannot prove that an interrupted POST never committed.
      uncertain.removeWhere((id) => !result.any((i) => i.id == id && !i.read));
    } on ApiFailure catch (e) {
      if (!_current(epoch, scope)) return;
      failure = e;
      if (e.kind == ApiErrorKind.forbidden || e.kind == ApiErrorKind.notFound) {
        items = null;
        checkedAt = null;
      }
    }
    loading = false;
    notifyListeners();
  }

  Future<bool> markRead(NotificationItem item) => _read([item]);
  Future<bool> readAll() => _read(
    List.of(
      items?.where((i) => !i.read && !uncertain.contains(i.id)) ??
          const <NotificationItem>[],
    ),
  );
  Future<bool> _read(List<NotificationItem> batch) async {
    if (_disposed ||
        !ready ||
        busy ||
        failure != null ||
        batch.isEmpty ||
        batch.any((i) => !canRead(i))) {
      return false;
    }
    final epoch = ++_epoch, scope = session.cacheScope;
    reading = true;
    notice = null;
    var success = true, saved = 0;
    notifyListeners();
    for (final item in batch) {
      uncertain.add(
        item.id,
      ); // before dispatch; survives background interruption for this actor
      try {
        await repository.markRead(item.id);
        if (!_current(epoch, scope)) return false;
        uncertain.remove(item.id);
        items = List.unmodifiable(
          items!.map((i) => i.id == item.id ? i.asRead() : i),
        );
        saved++;
        notifyListeners();
      } on ApiFailure catch (e) {
        if (!_current(epoch, scope)) return false;
        success = false;
        final unknown = {
          ApiErrorKind.network,
          ApiErrorKind.timeout,
          ApiErrorKind.server,
          ApiErrorKind.invalidResponse,
          ApiErrorKind.stale,
        }.contains(e.kind);
        if (!unknown) uncertain.remove(item.id);
        notice =
            '${saved > 0 ? 'Подтверждено: $saved. ' : ''}${e.kind == ApiErrorKind.notFound ? 'Уведомление или объект недоступен либо удалён.' : e.message}${unknown ? ' Исход неизвестен. Проверьте список; повторная отправка заблокирована до подтверждения чтения.' : ''} Остальные не отмечены автоматически.';
        break;
      }
    }
    if (!_current(epoch, scope)) return false;
    reading = false;
    if (success) notice = 'Чтение подтверждено: $saved.';
    notifyListeners();
    await load(); // reconcile counters with the server, including partial failure/deletion
    return success && ready && scope == session.cacheScope && failure == null;
  }

  Future<void> open(
    NotificationItem item,
    Future<Object?> Function(String) navigate,
  ) async {
    if (_disposed ||
        !ready ||
        busy ||
        failure != null ||
        items?.contains(item) != true) {
      return;
    }
    final path = item.target(session.user!);
    if (path == null) return;
    final actorScope = session.cacheScope;
    if (!item.read && !await markRead(item)) return;
    if (_disposed || !ready || actorScope != session.cacheScope) return;
    final epoch = _epoch, scope = session.cacheScope;
    opening = true;
    notifyListeners();
    try {
      await navigate(path);
    } on ApiFailure catch (e) {
      if (_current(epoch, scope)) notice = e.message;
    } finally {
      if (_current(epoch, scope)) {
        opening = false;
        await load();
      }
    }
  }

  @override
  void dispose() {
    if (_disposed) return;
    _disposed = true;
    _epoch++;
    items = null;
    uncertain.clear();
    session.removeListener(_changed);
    super.dispose();
  }
}
