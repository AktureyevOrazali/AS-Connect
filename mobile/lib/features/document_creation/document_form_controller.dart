import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import '../../core/formatting/portal_time.dart';
import '../../core/local_data/encrypted_vault.dart';
import '../../core/local_data/local_models.dart';
import '../../core/local_data/media_repository.dart';
import '../../core/network/api_client.dart';
import '../../core/session/session_controller.dart';
import 'document_drafts.dart';
import 'document_form_data.dart';

abstract interface class DocumentFormLocalStore {
  Future<DraftRecord> save(DraftRecord record, String? revision);
  Future<PreparedMedia?> pick(MediaSource source);
}

class VaultDocumentFormStore implements DocumentFormLocalStore {
  VaultDocumentFormStore(this.vault, this.media);
  final EncryptedVault vault;
  final MediaRepository media;
  @override
  Future<DraftRecord> save(DraftRecord r, String? revision) =>
      vault.saveDraft(r, expectedRevision: revision);
  @override
  Future<PreparedMedia?> pick(MediaSource source) =>
      media.pick(source, UploadPurpose.general);
}

class DocumentFormController<T extends DocumentFormData>
    extends ChangeNotifier {
  DocumentFormController(
    this.session, {
    required this.type,
    required this.payloadKey,
    required this.empty,
    required this.fromLocal,
    required this.fromServer,
    this.returnedNotice =
        'Документ возвращён на исправление. Проверьте данные перед повторным согласованием.',
    DraftRecord? initial,
    this.serverId,
    this.local,
    this.onSaved,
    this.applyServerMetadata,
  }) : coordinator = DocumentDraftCoordinator(session) {
    data = empty();
    record =
        initial ??
        DraftRecord.create(
          userId: session.user?.id ?? 'unavailable',
          scope: documentDraftScope(type),
          payload: {'type': type},
        );
    _scope = session.cacheScope;
    if (initial?.payload.containsKey(payloadKey) == true) {
      _revision = initial!.revision;
    }
    session.addListener(_sessionChanged);
  }
  final String type, payloadKey, returnedNotice;
  final T Function() empty;
  final T Function(Map) fromLocal, fromServer;
  final void Function(T data, Map raw)? applyServerMetadata;
  final SessionController session;
  final DocumentDraftCoordinator coordinator;
  final DocumentFormLocalStore? local;
  final VoidCallback? onSaved;
  final String? serverId;
  late DraftRecord record;
  late T data;
  List<Map<String, String>> people = [];
  bool loading = true,
      loaded = false,
      busy = false,
      uploading = false,
      preview = false,
      blocked = false,
      dirty = false;
  bool _disposed = false, _accessLost = false, _uncertainPatch = false;
  String? _scope, _revision, notice;
  ApiFailure? failure;
  LocalFailure? localFailure;
  List<String> issues = [];
  List<String> route = [];
  Future<void> _tail = Future.value();
  Completer<void>? _uploadAbort;
  int _uploadEpoch = 0;
  String? _checkpoint;
  bool get ready =>
      !_accessLost &&
      canCreateType(session, type) &&
      documentDraftType(record) == type &&
      record.userId == session.user?.id;
  bool get editable =>
      ready && loaded && !loading && !busy && !uploading && !blocked;
  bool get _current => !_disposed && ready && _scope == session.cacheScope;
  void _emit() {
    if (!_disposed) notifyListeners();
  }

  void _sessionChanged() {
    if (!_current) {
      _accessLost = true;
      cancelUpload();
      people = [];
      data = empty();
      route = [];
      preview = false;
      record = DraftRecord.create(
        userId: 'unavailable',
        scope: documentDraftScope(type),
        payload: {'type': type},
      );
      _emit();
    }
  }

  Map _validate(Object? raw, {String? expectedId}) {
    if (raw is! Map || raw['authorId'] != session.user?.id) {
      throw const ApiFailure(ApiErrorKind.forbidden);
    }
    final id = raw['id'];
    if (id is! String ||
        !RegExp(
          r'^[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$',
        ).hasMatch(id) ||
        raw['updatedAt'] is! String ||
        PortalTime.parseInstant(raw['updatedAt'] as String) == null) {
      throw const ApiFailure(ApiErrorKind.invalidResponse);
    }
    if (raw['type'] != type ||
        !{'Создано', 'Черновик', 'Отклонено'}.contains(raw['status']) ||
        (expectedId != null && id != expectedId)) {
      throw const ApiFailure(ApiErrorKind.conflict);
    }
    return raw;
  }

  void _bind(Map raw) {
    record = DraftRecord.fromJson({
      ...record.toJson(),
      'entityId': raw['id'],
      'baseVersion': raw['updatedAt'],
    });
    applyServerMetadata?.call(data, raw);
  }

  Future<List<Map<String, String>>> _readPeople() async {
    // API itself scopes the directory; no role-derived department expansion.
    final raw = await session.request(
      'GET',
      '/people?compact=true',
      revalidateOnForbidden: false,
    );
    if (raw is! List) throw const ApiFailure(ApiErrorKind.invalidResponse);
    return raw
        .whereType<Map>()
        .where(
          (v) =>
              v['id'] is String &&
              v['name'] is String &&
              v['departmentId'] is String &&
              (session.user!.role != 'NONE' ||
                  v['id'] == session.user!.personId),
        )
        .map(
          (v) => {
            'id': v['id'] as String,
            'name': v['name'] as String,
            'departmentId': v['departmentId'] as String,
            'department':
                (v['department'] is Map
                    ? v['department']['name'] as String?
                    : null) ??
                'Подразделение',
            'organization':
                v['department'] is Map && v['department']['organization'] is Map
                ? v['department']['organization']['name'] as String? ?? ''
                : '',
          },
        )
        .toList();
  }

  Future<void> refreshPeople() async {
    if (!_current || busy || loading || blocked) return;
    busy = true;
    failure = null;
    _emit();
    try {
      final result = await _readPeople();
      if (!_current) return;
      people = result;
    } on ApiFailure catch (e) {
      if (_current) failure = e;
    } catch (_) {
      if (_current) failure = const ApiFailure(ApiErrorKind.invalidResponse);
    } finally {
      if (_current) {
        busy = false;
        _emit();
      }
    }
  }

  Future<void> load() async {
    if (!_current || busy) return;
    loading = true;
    failure = null;
    _emit();
    try {
      final directory = await _readPeople();
      if (!_current) return;
      people = directory;
      if (serverId != null ||
          (record.entityId != null &&
              !record.payload.containsKey(payloadKey))) {
        final targetId = serverId ?? record.entityId!;
        if (!RegExp(
          r'^[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$',
        ).hasMatch(targetId)) {
          throw const ApiFailure(ApiErrorKind.validation);
        }
        final v = _validate(
          await session.request(
            'GET',
            '/documents/$targetId',
            revalidateOnForbidden: false,
          ),
          expectedId: targetId,
        );
        if (!_current) return;
        data = fromServer(v);
        if (v['status'] == 'Отклонено') {
          notice = returnedNotice;
        }
        _bind(v);
        _checkpoint = _fingerprint();
      } else {
        record = await coordinator.recover(record);
        if (!_current) return;
        final restoredData = fromLocal(record.payload);
        if (applyServerMetadata != null && record.entityId != null) {
          final actual = _validate(
            await session.request(
              'GET',
              '/documents/${record.entityId}',
              revalidateOnForbidden: false,
            ),
            expectedId: record.entityId,
          );
          if (!_current) return;
          if (PortalTime.parseInstant(actual['updatedAt'] as String) !=
              PortalTime.parseInstant(record.baseVersion ?? '')) {
            throw const ApiFailure(ApiErrorKind.conflict);
          }
          data = restoredData;
          _bind(actual);
        } else {
          data = restoredData;
        }
      }
      if (data.personId.isEmpty) {
        final own = people
            .where((p) => p['id'] == session.user!.personId)
            .firstOrNull;
        if (own != null) {
          data.personId = own['id']!;
          data.departmentId = own['departmentId']!;
        }
      }
      blocked = false;
      dirty = false;
      loaded = true;
    } on ApiFailure catch (e) {
      if (_current) failure = e;
    } catch (_) {
      if (_current) failure = const ApiFailure(ApiErrorKind.invalidResponse);
    }
    if (!_current) return;
    loading = false;
    _emit();
  }

  String _fingerprint() => jsonEncode(data.local());
  void edit(void Function(T) change) {
    if (!editable) return;
    change(data);
    dirty = true;
    preview = false;
    route = [];
    issues = [];
    notice = null;
    failure = null;
    record = record.edit(data.local());
    unawaited(persist());
    _emit();
  }

  Future<void> persist() {
    if (!_current || !dirty) return _tail;
    final snapshot = record.edit(
      Map<String, Object?>.from(jsonDecode(jsonEncode(data.local())) as Map),
    );
    final future = _tail.then((_) async {
      if (!_current) return;
      if (local == null) {
        localFailure = const LocalFailure(LocalError.unavailable);
        _emit();
        return;
      }
      try {
        final saved = await local!.save(
          DraftRecord.fromJson({
            ...snapshot.toJson(),
            // A concurrent save may have established server identity in the meantime.
            'entityId': record.entityId, 'baseVersion': record.baseVersion,
          }),
          _revision,
        );
        if (!_current) return;
        _revision = saved.revision;
        record = DraftRecord.fromJson({
          ...record.toJson(),
          'revision': saved.revision,
        });
        localFailure = null;
      } on LocalFailure catch (e) {
        if (_current) localFailure = e;
      } catch (_) {
        if (_current) localFailure = const LocalFailure(LocalError.storage);
      }
      _emit();
    });
    _tail = future;
    return future;
  }

  Future<bool> save({bool continueToPreview = false}) async {
    if (!editable) return false;
    busy = true;
    failure = null;
    notice = null;
    preview = false;
    issues = [];
    _emit();
    try {
      if (!data.validForSave) {
        issues = data.saveIssues;
        throw const ApiFailure(ApiErrorKind.validation);
      }
      final changes = data.changes();
      dirty = true;
      await persist();
      if (!_current) return false;
      // Persist identity and unknown mutation state before any server write.
      if (localFailure != null || local == null) {
        throw localFailure ?? const LocalFailure(LocalError.unavailable);
      }
      if (record.entityId == null) {
        record = await coordinator.createOnce(record, {
          'personId': data.personId,
          'departmentId': data.departmentId,
          ...changes,
        });
        if (!_current) return false;
        final actual = _validate(
          await session.request(
            'GET',
            '/documents/${record.entityId}',
            revalidateOnForbidden: false,
          ),
          expectedId: record.entityId,
        );
        if (!_current) return false;
        if (!sameDocumentChanges(changes, fromServer(actual).changes())) {
          blocked = true;
          throw const ApiFailure(ApiErrorKind.conflict);
        }
        _bind(actual);
      } else if (_uncertainPatch) {
        final actual = _validate(
          await session.request(
            'GET',
            '/documents/${record.entityId}',
            revalidateOnForbidden: false,
          ),
          expectedId: record.entityId,
        );
        if (!_current) return false;
        if (!sameDocumentChanges(changes, fromServer(actual).changes())) {
          blocked = true;
          throw const ApiFailure(ApiErrorKind.conflict);
        }
        _bind(actual);
        _uncertainPatch = false;
      } else if (_checkpoint != _fingerprint()) {
        // Persist uncertainty before PATCH; after restart recovery checks version.
        _uncertainPatch = true;
        final actual = _validate(
          await session.request(
            'PATCH',
            '/documents/${record.entityId}',
            body: {...changes, 'expectedUpdatedAt': record.baseVersion},
            revalidateOnForbidden: false,
          ),
          expectedId: record.entityId,
        );
        if (!_current) return false;
        if (!sameDocumentChanges(changes, fromServer(actual).changes())) {
          throw const ApiFailure(ApiErrorKind.invalidResponse);
        }
        _bind(actual);
        _uncertainPatch = false;
      }
      if (!_current) return false;
      _checkpoint = _fingerprint();
      dirty = true;
      await persist();
      if (!_current) return false;
      onSaved?.call();
      notice = 'Черновик сохранён на сервере.';
      if (continueToPreview) {
        issues = data.issues;
        if (issues.isEmpty) {
          final check = await session.request(
            'POST',
            '/documents/${record.entityId}/preflight',
            body: {},
            revalidateOnForbidden: false,
          );
          if (!_current) return false;
          if (check is! Map ||
              check['ready'] is! bool ||
              check['issues'] is! List ||
              check['route'] is! List) {
            throw const ApiFailure(ApiErrorKind.invalidResponse);
          }
          if (DateTime.tryParse(check['documentUpdatedAt'] as String? ?? '') !=
              DateTime.tryParse(record.baseVersion ?? '')) {
            throw const ApiFailure(ApiErrorKind.conflict);
          }
          issues = (check['issues'] as List)
              .map((v) => v['message'] as String)
              .toList();
          route = (check['route'] as List)
              .map((v) => v['name'] as String)
              .toList();
          preview = check['ready'] == true && issues.isEmpty;
        }
      }
      dirty = false;
      return true;
    } on LocalFailure catch (e) {
      if (_current) localFailure = e;
    } on ApiFailure catch (e) {
      if (_current) {
        failure = e;
        if (e.kind == ApiErrorKind.conflict) blocked = true;
      }
    } catch (_) {
      if (_current) failure = const ApiFailure(ApiErrorKind.invalidResponse);
    } finally {
      if (_current) {
        busy = false;
        _emit();
      }
    }
    return false;
  }

  Future<void> reloadServer() async {
    if (!_current || busy || record.entityId == null) return;
    busy = true;
    failure = null;
    _emit();
    try {
      final actual = _validate(
        await session.request(
          'GET',
          '/documents/${record.entityId}',
          revalidateOnForbidden: false,
        ),
        expectedId: record.entityId,
      );
      if (!_current) return;
      data = fromServer(actual);
      _bind(actual);
      _checkpoint = _fingerprint();
      blocked = false;
      loaded = true;
      _uncertainPatch = false;
      preview = false;
      issues = [];
      dirty = true;
      await persist();
    } on ApiFailure catch (e) {
      if (_current) {
        failure = e;
        blocked = true;
      }
    } catch (_) {
      if (_current) failure = const ApiFailure(ApiErrorKind.invalidResponse);
    }
    if (_current) {
      busy = false;
      _emit();
    }
  }

  Future<void> attach(MediaSource source) async {
    if (!editable || local == null) return;
    uploading = true;
    failure = null;
    notice = null;
    final epoch = ++_uploadEpoch;
    _uploadAbort = Completer<void>();
    _emit();
    try {
      final media = await local!.pick(source);
      if (!_current || epoch != _uploadEpoch) return;
      if (media == null) {
        notice = 'Выбор файла отменён.';
        return;
      }
      final raw = await session.request(
        'POST',
        '/upload',
        upload: http.MultipartFile.fromBytes(
          'file',
          media.bytes,
          filename: media.name,
        ),
        abortTrigger: _uploadAbort!.future,
        revalidateOnForbidden: false,
      );
      if (!_current || epoch != _uploadEpoch) return;
      if (raw is! Map ||
          raw['originalName'] is! String ||
          raw['fileName'] is! String ||
          !RegExp(
            r'^/uploads/[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9]+)?$',
          ).hasMatch(raw['path'] as String? ?? '')) {
        throw const ApiFailure(ApiErrorKind.invalidResponse);
      }
      data.attachments.add(Map<String, Object?>.from(raw));
      dirty = true;
      preview = false;
      record = record.edit(data.local());
      await persist();
    } on ApiFailure catch (e) {
      if (_current && epoch == _uploadEpoch) failure = e;
    } on LocalFailure catch (e) {
      if (_current && epoch == _uploadEpoch) localFailure = e;
    } catch (_) {
      if (_current && epoch == _uploadEpoch) {
        failure = const ApiFailure(ApiErrorKind.invalidResponse);
      }
    } finally {
      if (_current && epoch == _uploadEpoch) {
        uploading = false;
        _uploadAbort = null;
        _emit();
      }
    }
  }

  void cancelUpload() {
    if (_uploadAbort?.isCompleted == false) _uploadAbort!.complete();
    _uploadEpoch++;
    uploading = false;
    _uploadAbort = null;
    notice = 'Загрузка отменена. Файл не прикреплён.';
    _emit();
  }

  @override
  void dispose() {
    _disposed = true;
    cancelUpload();
    coordinator.dispose();
    session.removeListener(_sessionChanged);
    super.dispose();
  }
}
