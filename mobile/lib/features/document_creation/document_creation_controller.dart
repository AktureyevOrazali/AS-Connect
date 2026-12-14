import 'dart:async';
import 'package:flutter/foundation.dart';
import '../../app/route_policy.dart';
import '../../core/local_data/local_models.dart';
import '../../core/network/api_client.dart';
import '../../core/session/auth_repository.dart';
import '../../core/session/session_controller.dart';
import '../documents/documents_model.dart';
import 'document_drafts.dart';

class DocumentCreationController extends ChangeNotifier {
  DocumentCreationController(this.session, {this.store})
    : drafts = DocumentDraftCoordinator(session) {
    session.addListener(_changed);
    _changed();
  }
  final SessionController session;
  final DocumentDraftStore? store;
  final DocumentDraftCoordinator drafts;
  List<DraftRecord> saved = const [];
  DraftRecord? selected;
  ApiFailure? failure;
  LocalFailure? localFailure;
  String? notice;
  bool loading = false, restoring = false, _disposed = false, _active = false;
  int _epoch = 0;
  String? _scope;
  SessionUser? _bound;
  bool get ready =>
      session.authorized &&
      !session.user!.mustChangePassword &&
      routeFor('/work/documents/new')!.allows(session.user!);
  bool get busy => loading || restoring;
  List<String> get types => ready
      ? documentTypes.keys.where((t) => canCreateType(session, t)).toList()
      : const [];
  void _changed() {
    if (_disposed) return;
    final user = session.user;
    if (user == null || _bound == null || !_bound!.sameAccess(user)) {
      _bound = user;
      selected = null;
      notice = null;
      _scope = null;
    }
    if (!ready || _scope != session.cacheScope) {
      _epoch++;
      selected = null;
      saved = const [];
      failure = null;
      localFailure = null;
      loading = restoring = false;
      _scope = session.cacheScope;
      if (ready && _active) unawaited(load());
    }
    notifyListeners();
  }

  void activate() {
    if (_disposed) return;
    _active = true;
    if (ready) unawaited(load());
  }

  void deactivate() {
    _active = false;
    _epoch++;
    loading = restoring = false;
    selected = null;
  }

  Future<void> load() async {
    if (_disposed || !ready || busy) return;
    final epoch = ++_epoch, scope = session.cacheScope;
    loading = true;
    failure = null;
    localFailure = null;
    saved = const [];
    notifyListeners();
    try {
      final records = await store?.list() ?? const <DraftRecord>[];
      if (!_current(epoch, scope)) return;
      saved = List.unmodifiable(
        records.where(
          (d) =>
              d.userId == session.user!.id &&
              documentDraftType(d) != null &&
              canCreateType(session, documentDraftType(d)!),
        ),
      );
    } on LocalFailure catch (e) {
      if (!_current(epoch, scope)) return;
      localFailure = e;
    } catch (_) {
      if (!_current(epoch, scope)) return;
      localFailure = const LocalFailure(LocalError.storage);
    }
    loading = false;
    notifyListeners();
  }

  bool _current(int epoch, String? scope) =>
      !_disposed && ready && epoch == _epoch && scope == session.cacheScope;
  void select(String type) {
    if (_disposed || !ready || busy || !canCreateType(session, type)) return;
    if (selected?.payload['type'] != type) {
      selected = DraftRecord.create(
        userId: session.user!.id,
        scope: documentDraftScope(type),
        payload: {'type': type},
      );
    }
    failure = null;
    notice = {'LETTER', 'ADVANCE', 'LEAVE', 'TRIP'}.contains(type)
        ? 'Тип выбран. Можно открыть форму документа.'
        : 'Тип выбран. Форма станет доступна после её реализации.';
    notifyListeners();
  }

  void clearSelection() {
    if (_disposed || !ready || busy) return;
    selected = null;
    notice = null;
    failure = null;
    notifyListeners();
  }

  Future<void> restore(DraftRecord record) async {
    if (_disposed || !ready || busy || !saved.contains(record)) return;
    final epoch = ++_epoch, scope = session.cacheScope;
    restoring = true;
    selected = null;
    failure = null;
    notice = null;
    notifyListeners();
    try {
      final result = await drafts.recover(record);
      if (!_current(epoch, scope)) return;
      selected = result;
      notice =
          'Владелец и версия проверены. Доступную форму можно открыть для продолжения.';
    } on ApiFailure catch (e) {
      if (!_current(epoch, scope)) return;
      failure = e;
    }
    restoring = false;
    notifyListeners();
  }

  @override
  void dispose() {
    if (_disposed) return;
    _disposed = true;
    _epoch++;
    selected = null;
    saved = const [];
    drafts.dispose();
    session.removeListener(_changed);
    super.dispose();
  }
}
