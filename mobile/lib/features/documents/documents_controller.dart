import 'dart:async';
import 'package:flutter/foundation.dart';
import '../../app/route_policy.dart';
import '../../core/network/api_client.dart';
import '../../core/session/auth_repository.dart';
import '../../core/session/session_controller.dart';
import 'documents_model.dart';

class DocumentsRepository {
  DocumentsRepository(this.session);
  final SessionController session;
  Future<List<RegisterDocument>> load(DocumentFilter filter) async =>
      RegisterDocument.parseList(
        await session.request(
          'GET',
          '/documents${filter.query.isEmpty ? '' : '?${filter.query}'}',
          revalidateOnForbidden: false,
        ),
      );
}

class DocumentsController extends ChangeNotifier {
  DocumentsController(this.session)
    : repository = DocumentsRepository(session) {
    session.addListener(_changed);
    _changed();
  }
  final SessionController session;
  final DocumentsRepository repository;
  List<RegisterDocument>? items;
  ApiFailure? failure;
  String? notice;
  bool loading = false, opening = false, _disposed = false, _active = false;
  int _epoch = 0, _openEpoch = 0;
  String? _scope;
  SessionUser? _bound;
  DocumentFilter filter = const DocumentFilter();
  DocumentScope scope = DocumentScope.mine;
  String search = '';
  double scrollOffset = 0;
  bool get ready =>
      session.authorized &&
      !session.user!.mustChangePassword &&
      routeFor('/work/documents')!.allows(session.user!);
  bool get busy => loading || opening;
  List<RegisterDocument> get visible =>
      items
          ?.where(
            (d) =>
                d.inScope(scope, session.user!) &&
                '${d.title} ${d.number ?? ''} ${d.authorName}'
                    .toLowerCase()
                    .contains(search.toLowerCase()),
          )
          .toList() ??
      const [];
  void _changed() {
    if (_disposed) return;
    final user = session.user;
    if (user == null || _bound == null || !_bound!.sameAccess(user)) {
      _bound = user;
      filter = const DocumentFilter();
      scope = DocumentScope.mine;
      search = '';
      scrollOffset = 0;
      notice = null;
      items = null;
      _scope = null;
      loading = opening = false;
      _epoch++;
      _openEpoch++;
    }
    if (!ready) {
      _epoch++;
      _openEpoch++;
      items = null;
      failure = null;
      loading = opening = false;
      _scope = null;
    } else if (_active && !opening && _scope != session.cacheScope) {
      unawaited(load());
    }
    notifyListeners();
  }

  void activate() {
    if (_disposed) return;
    _active = true;
    if (ready && !opening) unawaited(load());
  }

  void deactivate() {
    _active = false;
  }

  void setScope(DocumentScope value) {
    if (_disposed || !ready || busy) return;
    scope = value;
    scrollOffset = 0;
    notifyListeners();
  }

  void setSearch(String value) {
    if (_disposed || !ready || busy) return;
    search = value.trim();
    scrollOffset = 0;
    notifyListeners();
  }

  Future<void> setFilter(DocumentFilter value) async {
    if (_disposed ||
        !ready ||
        opening ||
        (value.type.isNotEmpty && !documentTypes.containsKey(value.type))) {
      return;
    }
    filter = value;
    scrollOffset = 0;
    await load(replace: true);
  }

  Future<void> reset() async {
    search = '';
    scope = DocumentScope.mine;
    await setFilter(const DocumentFilter());
  }

  bool _current(int epoch, String? scope) =>
      !_disposed && ready && epoch == _epoch && scope == session.cacheScope;
  Future<void> load({bool replace = false}) async {
    if (_disposed || !ready || opening || (loading && !replace)) return;
    final epoch = ++_epoch, scope = session.cacheScope;
    _scope = scope;
    loading = true;
    failure = null;
    items = null;
    notifyListeners();
    try {
      final result = await repository.load(filter);
      if (!_current(epoch, scope)) return;
      items = result;
    } on ApiFailure catch (e) {
      if (!_current(epoch, scope)) return;
      failure = e;
    }
    loading = false;
    notifyListeners();
  }

  void invalidate() {
    if (_disposed) return;
    _epoch++;
    _scope = null;
    items = null;
    failure = null;
    loading = false;
    if (_active && ready && !opening) {
      unawaited(load());
    } else {
      notifyListeners();
    }
  }

  // Callback interface for S20. The current view keeps the unavailable card disabled.
  Future<void> open(
    RegisterDocument item,
    Future<Object?> Function(String) navigate,
  ) async {
    if (_disposed || !ready || busy || items?.contains(item) != true) return;
    final path = '/work/documents/${item.id}';
    if (routeFor(path)?.allows(session.user!) != true) return;
    final epoch = ++_openEpoch, scope = session.cacheScope;
    opening = true;
    notice = null;
    notifyListeners();
    try {
      await navigate(path);
    } on ApiFailure catch (e) {
      if (!_disposed && epoch == _openEpoch && scope == session.cacheScope) {
        notice = e.message;
      }
    } finally {
      if (!_disposed && epoch == _openEpoch && scope == session.cacheScope) {
        opening = false;
        if (ready) await load();
        if (!_disposed) notifyListeners();
      }
    }
  }

  @override
  void dispose() {
    if (_disposed) return;
    _disposed = true;
    _epoch++;
    _openEpoch++;
    items = null;
    session.removeListener(_changed);
    super.dispose();
  }
}
