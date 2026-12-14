import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';
import 'package:as_connect_mobile/core/local_data/encrypted_vault.dart';
import 'package:as_connect_mobile/core/local_data/local_models.dart';
import 'package:as_connect_mobile/core/local_data/media_repository.dart';
import 'package:as_connect_mobile/core/local_data/native_local_storage.dart';
import 'package:flutter_test/flutter_test.dart';

class TestLocalGate implements LocalSessionGate {
  String user = 'A';
  int revision = 0;
  bool active = true;
  void switchTo(String value) {
    user = value;
    revision++;
  }

  @override
  LocalLease capture() {
    if (!active) throw const LocalFailure(LocalError.locked);
    return LocalLease(user, revision);
  }

  @override
  bool isCurrent(LocalLease lease) =>
      active && lease.userId == user && lease.identity == revision;
}

class MemoryKeys implements VaultKeyStore {
  final values = <String, String>{};
  bool failRead = false, failWrite = false;
  Completer<void>? readGate;
  @override
  Future<String?> read(String key) async {
    if (readGate != null) await readGate!.future;
    if (failRead) throw StateError('PRIVATE');
    return values[key];
  }

  @override
  Future<void> write(String key, String value) async {
    if (failWrite) throw StateError('PRIVATE');
    values[key] = value;
  }
}

class VaultFixture {
  VaultFixture(this.root);
  final Directory root;
  final gate = TestLocalGate();
  final keys = MemoryKeys();
  DateTime clock = DateTime.utc(2026, 11, 26);
  EncryptedVault open({int maxBytes = 200 * 1024 * 1024}) => EncryptedVault(
    root: () async => root,
    keys: keys,
    gate: gate,
    environment: 'test',
    now: () => clock,
    maxBytes: maxBytes,
  );
  DraftRecord draft({String? entityId, String? baseVersion}) =>
      DraftRecord.create(
        userId: gate.user,
        scope: 'document',
        payload: {'private': 'PRIVATE_IIN_SALARY'},
        entityId: entityId,
        baseVersion: baseVersion,
      );
}

Future<VaultFixture> localFixture() async {
  final root = await Directory.systemTemp.createTemp('a07_test_');
  addTearDown(() => root.delete(recursive: true));
  return VaultFixture(root);
}

Matcher localError(LocalError code) =>
    isA<LocalFailure>().having((e) => e.code, 'code', code);
Uint8List get pdf =>
    Uint8List.fromList(utf8.encode('%PDF-1.7 PRIVATE_RECEIPT'));
PreparedMedia media({UploadPurpose purpose = UploadPurpose.receipt}) =>
    PreparedMedia(
      id: newLocalId(),
      name: 'receipt.pdf',
      mimeType: 'application/pdf',
      purpose: purpose,
      updatedAt: DateTime.utc(2026, 11, 26),
      bytes: pdf,
    );
DraftRecord replace(DraftRecord draft, Map<String, Object?> payload) =>
    DraftRecord.fromJson({...draft.toJson(), 'payload': payload});

class TestFile implements PickedLocalFile {
  @override
  String name = 'receipt.pdf';
  int? reportedLength;
  int reads = 0, discarded = 0;
  @override
  Future<int> length() async => reportedLength ?? pdf.length;
  @override
  Future<Uint8List> read() async {
    reads++;
    return pdf;
  }

  @override
  Future<void> discardOwnedCache() async {
    discarded++;
  }
}

class TestPicker implements MediaPicker {
  PickedLocalFile? file = TestFile();
  LocalFailure? error;
  Completer<PickedLocalFile?>? pending;
  int calls = 0;
  @override
  Future<PickedLocalFile?> pick(MediaSource source) async {
    calls++;
    if (error != null) throw error!;
    return pending == null ? file : pending!.future;
  }

  @override
  Future<void> discardLostData() async {}
}
