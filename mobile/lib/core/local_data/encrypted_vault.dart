import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:cryptography/cryptography.dart';
import 'local_models.dart';
import 'native_local_storage.dart';
import 'media_policy.dart';

/// One owner per verified lease. No APIs accept an arbitrary owner for reads.
class EncryptedVault {
  EncryptedVault({
    required this.root,
    required this.keys,
    required this.gate,
    required this.environment,
    DateTime Function()? now,
    this.maxBytes = 200 * 1024 * 1024,
  }) : now = now ?? DateTime.now;
  final Future<Directory> Function() root;
  final VaultKeyStore keys;
  final LocalSessionGate gate;
  final String environment;
  final DateTime Function() now;
  final int maxBytes;
  static const lifetime = Duration(days: 30), maxDraftBytes = 256 * 1024;
  final _cipher = AesGcm.with256bits();
  Future<void> _tail = Future.value();

  void _check(LocalLease lease) {
    if (!gate.isCurrent(lease)) throw const LocalFailure(LocalError.stale);
  }

  Future<T> _serial<T>(Future<T> Function(LocalLease) action) {
    final lease = gate.capture();
    final result = _tail.then((_) async {
      _check(lease);
      try {
        return await action(lease);
      } on LocalFailure {
        rethrow;
      } catch (_) {
        throw const LocalFailure(LocalError.storage);
      }
    });
    _tail = result.then<void>((_) {}, onError: (Object _) {});
    return result;
  }

  Future<String> _hash(String value) async => (await Sha256().hash(
    utf8.encode(value),
  )).bytes.map((b) => b.toRadixString(16).padLeft(2, '0')).join();
  Future<Directory> _directory(LocalLease lease) async {
    final base = await root();
    final directory = Directory(
      '${base.path}/${await _hash('$environment:${lease.userId}')}',
    );
    if (await FileSystemEntity.type(directory.path, followLinks: false) ==
        FileSystemEntityType.link) {
      throw const LocalFailure(LocalError.corrupt);
    }
    await directory.create(recursive: true);
    _check(lease);
    return directory;
  }

  Future<SecretKey> _key(LocalLease lease, Directory directory) async {
    final keyName =
        'as_connect.a07.${await _hash('$environment:${lease.userId}')}.key';
    String? stored;
    try {
      stored = await keys.read(keyName);
    } catch (_) {
      throw const LocalFailure(LocalError.storage);
    }
    _check(lease);
    if (stored == null) {
      if (await directory
          .list(followLinks: false)
          .any((e) => e.path.endsWith('.vault'))) {
        throw const LocalFailure(LocalError.storage);
      }
      final key = await _cipher.newSecretKey();
      stored = base64Encode(await key.extractBytes());
      try {
        await keys.write(keyName, stored);
      } catch (_) {
        throw const LocalFailure(LocalError.storage);
      }
    }
    _check(lease);
    try {
      final bytes = base64Decode(stored);
      if (bytes.length != 32) throw const FormatException();
      return SecretKey(bytes);
    } catch (_) {
      throw const LocalFailure(LocalError.corrupt);
    }
  }

  File _file(Directory dir, String kind, String id) {
    if (!validLocalId(id) || !{'draft', 'media'}.contains(kind)) {
      throw const LocalFailure(LocalError.corrupt);
    }
    return File('${dir.path}/${kind}_$id.vault');
  }

  List<int> _aad(LocalLease lease, String kind, String id) =>
      utf8.encode('a07:v1:$environment:${lease.userId}:$kind:$id');
  Future<Map<String, dynamic>?> _read(
    LocalLease lease,
    String kind,
    String id,
  ) async {
    final dir = await _directory(lease),
        file = _file(await _directory(lease), kind, id);
    if (!await file.exists()) return null;
    if (await FileSystemEntity.type(file.path, followLinks: false) !=
            FileSystemEntityType.file ||
        await file.length() > 100 * 1024 * 1024) {
      throw const LocalFailure(LocalError.corrupt);
    }
    final key = await _key(lease, dir);
    try {
      final box = jsonDecode(await file.readAsString()) as Map<String, dynamic>;
      if (box['format'] != 1) throw const LocalFailure(LocalError.schema);
      final bytes = await _cipher.decrypt(
        SecretBox(
          base64Decode(box['cipherText'] as String),
          nonce: base64Decode(box['nonce'] as String),
          mac: Mac(base64Decode(box['mac'] as String)),
        ),
        secretKey: key,
        aad: _aad(lease, kind, id),
      );
      _check(lease);
      return jsonDecode(utf8.decode(bytes)) as Map<String, dynamic>;
    } on LocalFailure {
      rethrow;
    } catch (_) {
      throw const LocalFailure(LocalError.corrupt);
    }
  }

  Future<void> _write(
    LocalLease lease,
    String kind,
    String id,
    Map<String, Object?> json,
  ) async {
    final dir = await _directory(lease),
        file = _file(await _directory(lease), kind, id);
    final key = await _key(lease, dir);
    final box = await _cipher.encrypt(
      utf8.encode(jsonEncode(json)),
      secretKey: key,
      aad: _aad(lease, kind, id),
    );
    final content = utf8.encode(
      jsonEncode({
        'format': 1,
        'nonce': base64Encode(box.nonce),
        'cipherText': base64Encode(box.cipherText),
        'mac': base64Encode(box.mac.bytes),
      }),
    );
    var used = 0;
    await for (final entry in dir.list(followLinks: false)) {
      if (entry is File) used += await entry.length();
    }
    final replaced = await file.exists() ? await file.length() : 0;
    if (used - replaced + content.length > maxBytes) {
      throw const LocalFailure(LocalError.quota);
    }
    final temporary = File('${dir.path}/.${newLocalId()}.pending');
    try {
      _check(lease);
      await temporary.writeAsBytes(content, flush: true);
      _check(lease);
      await temporary.rename(file.path);
    } finally {
      if (await temporary.exists()) await temporary.delete();
    }
  }

  bool _expired(DateTime updated) =>
      now().toUtc().difference(updated) > lifetime ||
      updated.isAfter(now().toUtc().add(const Duration(minutes: 5)));

  Future<DraftRecord> saveDraft(
    DraftRecord record, {
    required String? expectedRevision,
  }) {
    // Snapshot payload before the first await; never retain mutable form data.
    final snapshot = DraftRecord.fromJson(
      jsonDecode(jsonEncode(record.toJson())) as Map<String, dynamic>,
    );
    return _serial((lease) async {
      if (snapshot.userId != lease.userId) {
        throw const LocalFailure(LocalError.locked);
      }
      if (utf8.encode(jsonEncode(snapshot.toJson())).length > maxDraftBytes) {
        throw const LocalFailure(LocalError.tooLarge);
      }
      final current = await _read(lease, 'draft', snapshot.id);
      if (current != null &&
          _expired(DraftRecord.fromJson(current).updatedAt)) {
        throw const LocalFailure(LocalError.expired);
      }
      if (current?['revision'] != expectedRevision) {
        throw const LocalFailure(LocalError.conflict);
      }
      if (current != null &&
          (current['clientDraftKey'] != snapshot.clientDraftKey ||
              current['scope'] != snapshot.scope)) {
        throw const LocalFailure(LocalError.conflict);
      }
      for (final id in snapshot.mediaIds) {
        final attached = await _read(lease, 'media', id);
        if (attached == null ||
            _expired(PreparedMedia.fromJson(attached).updatedAt)) {
          throw const LocalFailure(LocalError.expired);
        }
      }
      final saved = DraftRecord.fromJson({
        ...snapshot.toJson(),
        'revision': newLocalId(),
        'updatedAt': now().toUtc().toIso8601String(),
      });
      await _write(lease, 'draft', saved.id, saved.toJson());
      _check(lease);
      return saved;
    });
  }

  Future<DraftRecord?> readDraft(String id) => _serial((lease) async {
    final json = await _read(lease, 'draft', id);
    if (json == null) return null;
    final record = DraftRecord.fromJson(json);
    if (record.userId != lease.userId || record.id != id) {
      throw const LocalFailure(LocalError.corrupt);
    }
    if (_expired(record.updatedAt)) {
      throw const LocalFailure(LocalError.expired);
    }
    return record;
  });
  Future<List<DraftRecord>> drafts() => _serial((lease) async {
    final result = <DraftRecord>[];
    await for (final entity in (await _directory(
      lease,
    )).list(followLinks: false)) {
      final name = entity.uri.pathSegments.last;
      if (!name.startsWith('draft_') || !name.endsWith('.vault')) continue;
      final json = await _read(
        lease,
        'draft',
        name.substring(6, name.length - 6),
      );
      final record = DraftRecord.fromJson(json!);
      if (record.userId != lease.userId) {
        throw const LocalFailure(LocalError.corrupt);
      }
      if (!_expired(record.updatedAt)) result.add(record);
    }
    _check(lease);
    return List.unmodifiable(result);
  });
  Future<void> removeDraft(String id, {required String expectedRevision}) =>
      _serial((lease) async {
        final record = await _read(lease, 'draft', id);
        if (record == null) return;
        if (record['revision'] != expectedRevision) {
          throw const LocalFailure(LocalError.conflict);
        }
        _check(lease);
        await _file(await _directory(lease), 'draft', id).delete();
      });
  Future<void> saveMedia(PreparedMedia media) {
    final mime = MediaPolicy.validate(media.name, media.bytes, media.purpose);
    final snapshot = PreparedMedia.fromJson({
      ...(jsonDecode(jsonEncode(media.toJson())) as Map<String, dynamic>),
      'mimeType': mime,
      'name': MediaPolicy.safeName(media.name),
      'updatedAt': now().toUtc().toIso8601String(),
    });
    return _serial((lease) async {
      final file = _file(await _directory(lease), 'media', snapshot.id);
      if (await file.exists()) throw const LocalFailure(LocalError.conflict);
      await _write(lease, 'media', snapshot.id, snapshot.toJson());
    });
  }

  Future<PreparedMedia?> readMedia(String id) => _serial((lease) async {
    final json = await _read(lease, 'media', id);
    if (json == null) return null;
    final media = PreparedMedia.fromJson(json);
    if (media.id != id) throw const LocalFailure(LocalError.corrupt);
    if (_expired(media.updatedAt)) throw const LocalFailure(LocalError.expired);
    return media;
  });
  Future<void> removeMedia(String id) => _serial((lease) async {
    final file = _file(await _directory(lease), 'media', id);
    _check(lease);
    if (await file.exists()) await file.delete();
  });

  /// Expired ciphertext and interrupted atomic writes only, inside this owner.
  Future<int> cleanup() => _serial((lease) async {
    var removed = 0;
    await for (final entity in (await _directory(
      lease,
    )).list(followLinks: false)) {
      if (entity is! File) continue;
      final name = entity.uri.pathSegments.last;
      if (name.endsWith('.pending')) {
        _check(lease);
        await entity.delete();
        removed++;
        continue;
      }
      final match = RegExp(r'^(draft|media)_(.+)\.vault$').firstMatch(name);
      if (match == null) continue;
      final json = await _read(lease, match[1]!, match[2]!);
      final updated = match[1] == 'draft'
          ? DraftRecord.fromJson(json!).updatedAt
          : PreparedMedia.fromJson(json!).updatedAt;
      if (_expired(updated)) {
        _check(lease);
        await entity.delete();
        removed++;
      }
    }
    return removed;
  });
  Future<bool> hasData() => _serial((lease) async {
    final exists = await (await _directory(lease))
        .list(followLinks: false)
        .any((e) => e is File && e.path.endsWith('.vault'));
    _check(lease);
    return exists;
  });
}
