import 'dart:convert';
import '../../app/route_policy.dart';
import '../../core/formatting/portal_time.dart';
import '../../core/local_data/encrypted_vault.dart';
import '../../core/local_data/local_models.dart';
import '../../core/network/api_client.dart';
import '../../core/session/session_controller.dart';
import '../documents/documents_model.dart';

bool canCreateType(SessionController session, String type) =>
    session.authorized &&
    !session.user!.mustChangePassword &&
    routeFor('/work/documents/new')!.allows(session.user!) &&
    documentTypes.containsKey(type) &&
    (type != 'HR_CHANGE' || session.user!.permissions.contains('documents:hr'));
String documentDraftScope(String type) => 'document:create:$type';
String? documentDraftType(DraftRecord record) {
  final type = record.payload['type'];
  return type is String &&
          documentTypes.containsKey(type) &&
          record.scope == documentDraftScope(type)
      ? type
      : null;
}

abstract interface class DocumentDraftStore {
  Future<List<DraftRecord>> list();
}

class VaultDocumentDraftStore implements DocumentDraftStore {
  VaultDocumentDraftStore(this.vault);
  final EncryptedVault vault;
  @override
  Future<List<DraftRecord>> list() => vault.drafts();
}

/// Common first-save contract for S15–S19; no form invokes it in S14.
class DocumentDraftCoordinator {
  DocumentDraftCoordinator(this.session);
  final SessionController session;
  final _running = <String, Future<DraftRecord>>{};
  final _uncertain = <String>{};
  String? _actor;
  bool _disposed = false;
  String _check(DraftRecord draft) {
    if (_disposed) throw const ApiFailure(ApiErrorKind.stale);
    if (!session.authorized) throw const ApiFailure(ApiErrorKind.unauthorized);
    if (_actor != session.user!.id) {
      _running.clear();
      _uncertain.clear();
      _actor = session.user!.id;
    }
    final type = documentDraftType(draft);
    if (draft.userId != session.user!.id ||
        type == null ||
        !canCreateType(session, type)) {
      throw const ApiFailure(ApiErrorKind.forbidden);
    }
    if (!validLocalId(draft.clientDraftKey)) {
      throw const ApiFailure(ApiErrorKind.validation);
    }
    return '${draft.userId}:${draft.clientDraftKey}';
  }

  void _current(String? scope) {
    if (_disposed || !session.authorized || scope != session.cacheScope) {
      throw const ApiFailure(ApiErrorKind.stale);
    }
  }

  Future<Object?> _get(DraftRecord draft) => session.request(
    'GET',
    draft.entityId == null
        ? '/documents/draft-key/${draft.clientDraftKey}'
        : '/documents/${draft.entityId}',
    revalidateOnForbidden: false,
  );
  DraftRecord _bind(
    DraftRecord draft,
    Object? value, {
    required bool checkVersion,
  }) {
    if (value is! Map) throw const ApiFailure(ApiErrorKind.invalidResponse);
    if (value['authorId'] != draft.userId) {
      throw const ApiFailure(ApiErrorKind.forbidden);
    }
    final id = value['id'], updated = value['updatedAt'];
    if (id is! String ||
        !RegExp(
          r'^[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$',
        ).hasMatch(id) ||
        updated is! String ||
        PortalTime.parseInstant(updated) == null) {
      throw const ApiFailure(ApiErrorKind.invalidResponse);
    }
    if (value['type'] != documentDraftType(draft) ||
        !{'Создано', 'Черновик', 'Отклонено'}.contains(value['status']) ||
        (draft.entityId != null && draft.entityId != id) ||
        (checkVersion &&
            (draft.entityId == null ||
                draft.baseVersion == null ||
                PortalTime.parseInstant(draft.baseVersion!) !=
                    PortalTime.parseInstant(updated)))) {
      throw const ApiFailure(ApiErrorKind.conflict);
    }
    return DraftRecord.fromJson({
      ...draft.toJson(),
      'entityId': id,
      'baseVersion': updated,
    });
  }

  Future<DraftRecord> recover(DraftRecord draft) async {
    _check(draft);
    final scope = session.cacheScope;
    final result = await _get(draft);
    _current(scope);
    if (result == null) {
      if (draft.entityId != null) throw const ApiFailure(ApiErrorKind.notFound);
      return draft;
    }
    return _bind(draft, result, checkVersion: true);
  }

  Future<DraftRecord> createOnce(DraftRecord draft, Map<String, Object?> dto) {
    try {
      final key = _check(draft);
      if (_running.containsKey(key)) return _running[key]!;
      final body = Map<String, Object?>.from(
        jsonDecode(jsonEncode(dto)) as Map,
      );
      if ((body.containsKey('clientDraftKey') &&
              body['clientDraftKey'] != draft.clientDraftKey) ||
          (body.containsKey('type') &&
              body['type'] != documentDraftType(draft))) {
        throw const ApiFailure(ApiErrorKind.validation);
      }
      body['type'] = documentDraftType(draft);
      body['clientDraftKey'] = draft.clientDraftKey;
      final scope = session.cacheScope;
      final future = _create(draft, body, key, scope);
      _running[key] = future;
      return future.whenComplete(() {
        if (identical(_running[key], future)) _running.remove(key);
      });
    } on ApiFailure catch (e) {
      return Future.error(e);
    } catch (_) {
      return Future.error(const ApiFailure(ApiErrorKind.validation));
    }
  }

  Future<DraftRecord> _create(
    DraftRecord draft,
    Map<String, Object?> body,
    String key,
    String? scope,
  ) async {
    final found = await _get(draft);
    _current(scope);
    if (found != null) {
      final bound = _bind(draft, found, checkVersion: draft.entityId != null);
      _uncertain.remove(key);
      return bound;
    }
    if (draft.entityId != null) throw const ApiFailure(ApiErrorKind.notFound);
    if (_uncertain.contains(key)) throw const ApiFailure(ApiErrorKind.conflict);
    _uncertain.add(key);
    try {
      final saved = await session.request(
        'POST',
        '/documents',
        body: body,
        revalidateOnForbidden: false,
      );
      _current(scope);
      late final DraftRecord bound;
      try {
        bound = _bind(draft, saved, checkVersion: false);
      } on ApiFailure {
        throw const ApiFailure(ApiErrorKind.invalidResponse);
      }
      _uncertain.remove(key);
      return bound;
    } on ApiFailure catch (e) {
      if (!{
        ApiErrorKind.network,
        ApiErrorKind.timeout,
        ApiErrorKind.server,
        ApiErrorKind.invalidResponse,
        ApiErrorKind.stale,
      }.contains(e.kind)) {
        _uncertain.remove(key);
      }
      rethrow;
    }
  }

  void dispose() {
    _disposed = true;
    _running.clear();
    _uncertain.clear();
  }
}
