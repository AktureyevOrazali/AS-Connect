import 'dart:async';
import 'package:flutter/foundation.dart';
import '../../app/route_policy.dart';
import '../../core/network/api_client.dart';
import '../../core/session/auth_repository.dart';
import '../../core/session/session_controller.dart';
import 'attention_model.dart';

class AttentionRepository {
  AttentionRepository(this.session);
  final SessionController session;
  Future<AttentionSnapshot> load() async => AttentionSnapshot.parse(
    await session.request(
      'GET',
      '/operations/attention',
      revalidateOnForbidden: false,
    ),
  );
}

class AttentionController extends ChangeNotifier {
  AttentionController(this.session)
    : repository = AttentionRepository(session) {
    session.addListener(_changed);
    _changed();
  }
  final SessionController session;
  final AttentionRepository repository;
  AttentionSnapshot? snapshot;
  ApiFailure? failure;
  AttentionFilter filter = const AttentionFilter();
  String? notice;
  bool loading = false, opening = false, _disposed = false, _activated = false;
  int _epoch = 0, _openEpoch = 0;
  String? _scope;
  SessionUser? _bound;
  double scrollOffset = 0;
  bool get ready =>
      session.authorized &&
      !session.user!.mustChangePassword &&
      routeFor('/attention')!.allows(session.user!);
  List<AttentionItem> get visible =>
      snapshot?.items.where(filter.matches).toList(growable: false) ?? const [];
  void _changed() {
    if (_disposed) return;
    final user = session.user;
    if (user == null || _bound == null || !_bound!.sameAccess(user)) {
      _bound = user;
      filter = const AttentionFilter();
      scrollOffset = 0;
      notice = null;
      opening = false;
      _openEpoch++;
      _scope = null;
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
    if (ready && !opening) {
      unawaited(load());
    } else {
      _changed();
    }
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

  void setFilter(AttentionFilter value) {
    if (_disposed || !ready || opening) return;
    filter = value;
    scrollOffset = 0;
    notifyListeners();
  }

  Future<void> load() async {
    if (_disposed || !ready || loading) return;
    final epoch = ++_epoch;
    final scope = session.cacheScope;
    _scope = scope;
    loading = true;
    failure = null;
    snapshot = null; // no persistent/no-store profile or financial cache
    notifyListeners();
    try {
      final result = await repository.load();
      if (!_current(epoch, scope)) return;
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
  Future<void> open(
    AttentionItem item,
    Future<Object?> Function(String) navigate,
  ) async {
    if (_disposed ||
        !ready ||
        loading ||
        opening ||
        snapshot?.items.contains(item) != true) {
      return;
    }
    final path = item.target(session.user!);
    if (path == null) return;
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
