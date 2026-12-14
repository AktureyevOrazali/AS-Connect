import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';
import 'package:as_connect_mobile/core/local_data/draft_recovery.dart';
import 'package:as_connect_mobile/core/local_data/encrypted_vault.dart';
import 'package:as_connect_mobile/core/local_data/local_models.dart';
import 'package:as_connect_mobile/core/local_data/media_policy.dart';
import 'package:as_connect_mobile/core/local_data/media_repository.dart';
import 'package:as_connect_mobile/core/local_data/session_local_gate.dart';
import 'package:as_connect_mobile/core/network/api_client.dart';
import 'package:flutter_test/flutter_test.dart';
import 'support/session_fixtures.dart' as f;

import 'support/local_data_fixtures.dart';

void main() {
  test(
    'picker waits for startup cleanup and rejects an account switch during it',
    () async {
      final f = await localFixture();
      final picker = TestPicker();
      final cleanup = Completer<void>();
      final repository = MediaRepository(
        vault: f.open(),
        gate: f.gate,
        picker: picker,
        awaitVerified: (_) async {},
        beforePick: () => cleanup.future,
      );
      final pending = repository.pick(
        MediaSource.camera,
        UploadPurpose.receipt,
      );
      final check = expectLater(pending, throwsA(localError(LocalError.stale)));
      expect(picker.calls, 0);
      f.gate.switchTo('B');
      cleanup.complete();
      await check;
      expect(picker.calls, 0);
    },
  );
  test(
    'closing local gate rejects pending picker and future storage access',
    () async {
      final session = f.sessionFor(
        f.MemoryTokens('token-A'),
        (_) async => f.meResponse('A'),
      );
      await session.restore();
      final gate = SessionLocalGate(session);
      final lease = gate.capture();
      session.setActive(false);
      final pending = gate.awaitVerified(lease);
      final checked = expectLater(
        pending,
        throwsA(localError(LocalError.stale)),
      );
      gate.close();
      await checked;
      expect(() => gate.capture(), throwsA(localError(LocalError.locked)));
    },
  );
  test('new intent rotates requestId while retries preserve it', () async {
    final f = await localFixture();
    final vault = f.open();
    final original = await vault.saveDraft(f.draft(), expectedRevision: null);
    final edited = original.edit({'private': 'new intent'});
    expect(edited.requestId, isNot(original.requestId));
    expect(edited.clientDraftKey, original.clientDraftKey);
    final saved = await vault.saveDraft(
      edited,
      expectedRevision: original.revision,
    );
    final retried = await vault.saveDraft(
      saved,
      expectedRevision: saved.revision,
    );
    expect(retried.requestId, saved.requestId);
  });
  test(
    'startup temp cleanup removes abandoned copies but preserves files outside cache',
    () async {
      final f = await localFixture();
      final cache = Directory('${f.root.path}/cache');
      await cache.create();
      await File('${cache.path}/abandoned.jpg').writeAsString('PRIVATE');
      final nested = Directory('${cache.path}/picker');
      await nested.create();
      await File('${nested.path}/receipt.pdf').writeAsString('PRIVATE');
      final original = File('${f.root.path}/user-original.pdf');
      await original.writeAsString('KEEP');
      await clearOwnedTemporaryDirectory(cache);
      expect(await cache.list().toList(), isEmpty);
      expect(await original.readAsString(), 'KEEP');
    },
  );
  test(
    'encrypted draft and receipt survive reopening; stable client/request IDs and CAS',
    () async {
      final f = await localFixture();
      final vault = f.open();
      final attachment = media();
      await vault.saveMedia(attachment);
      final initial = DraftRecord.fromJson({
        ...f.draft().toJson(),
        'mediaIds': [attachment.id],
      });
      final saved = await vault.saveDraft(initial, expectedRevision: null);
      final reopened = f.open();
      final restored = (await reopened.readDraft(saved.id))!;
      expect(restored.payload['private'], 'PRIVATE_IIN_SALARY');
      expect(restored.clientDraftKey, initial.clientDraftKey);
      expect(restored.requestId, initial.requestId);
      expect((await reopened.readMedia(attachment.id))!.bytes, pdf);
      final updated = await reopened.saveDraft(
        replace(restored, {'private': 'changed'}),
        expectedRevision: restored.revision,
      );
      expect(updated.revision, isNot(restored.revision));
      expect(updated.requestId, initial.requestId);
      await expectLater(
        reopened.saveDraft(restored, expectedRevision: restored.revision),
        throwsA(localError(LocalError.conflict)),
      );
      await expectLater(
        reopened.removeDraft(saved.id, expectedRevision: restored.revision),
        throwsA(localError(LocalError.conflict)),
      );
      final files = await f.root
          .list(recursive: true)
          .where((e) => e is File)
          .cast<File>()
          .toList();
      expect(files, isNotEmpty);
      for (final file in files) {
        final text = await file.readAsString();
        expect(text, isNot(contains('PRIVATE')));
        expect(text, isNot(contains('receipt.pdf')));
        expect(file.path, isNot(contains('PRIVATE')));
      }
    },
  );
  test(
    'B cannot list/read/change A; copied ciphertext fails owner authentication',
    () async {
      final f = await localFixture();
      final vault = f.open();
      final saved = await vault.saveDraft(f.draft(), expectedRevision: null);
      final original =
          (await f.root
                      .list(recursive: true)
                      .where((e) => e.path.endsWith('.vault'))
                      .toList())
                  .single
              as File;
      f.gate.switchTo('B');
      expect(await vault.drafts(), isEmpty);
      expect(await vault.readDraft(saved.id), null);
      await expectLater(
        vault.saveDraft(saved, expectedRevision: null),
        throwsA(localError(LocalError.locked)),
      );
      final b = await vault.saveDraft(f.draft(), expectedRevision: null);
      final bFile =
          (await f.root
                      .list(recursive: true)
                      .where((e) => e.path.endsWith('draft_${b.id}.vault'))
                      .toList())
                  .single
              as File;
      await original.copy('${bFile.parent.path}/draft_${saved.id}.vault');
      await expectLater(
        vault.readDraft(saved.id),
        throwsA(localError(LocalError.corrupt)),
      );
      f.gate.switchTo('A');
      expect((await vault.readDraft(saved.id))!.payload, saved.payload);
    },
  );
  test(
    'tampered and renamed ciphertext never decrypts or overwrites silently',
    () async {
      final f = await localFixture();
      final vault = f.open();
      final saved = await vault.saveDraft(f.draft(), expectedRevision: null);
      final file =
          (await f.root
                      .list(recursive: true)
                      .where((e) => e.path.endsWith('.vault'))
                      .toList())
                  .single
              as File;
      final other = newLocalId();
      await file.copy('${file.parent.path}/draft_$other.vault');
      await expectLater(
        vault.readDraft(other),
        throwsA(localError(LocalError.corrupt)),
      );
      final json =
          jsonDecode(await file.readAsString()) as Map<String, dynamic>;
      final cipher = base64Decode(json['cipherText'] as String);
      cipher[0] ^= 1;
      await file.writeAsString(
        jsonEncode({...json, 'cipherText': base64Encode(cipher)}),
      );
      await expectLater(
        vault.readDraft(saved.id),
        throwsA(localError(LocalError.corrupt)),
      );
      await expectLater(
        vault.saveDraft(saved, expectedRevision: saved.revision),
        throwsA(localError(LocalError.corrupt)),
      );
    },
  );
  test('fresh nonce for updates; unknown schema is explicit', () async {
    final f = await localFixture();
    final vault = f.open();
    final saved = await vault.saveDraft(f.draft(), expectedRevision: null);
    final file =
        (await f.root
                    .list(recursive: true)
                    .where((e) => e.path.endsWith('.vault'))
                    .toList())
                .single
            as File;
    final before = jsonDecode(await file.readAsString()) as Map;
    await vault.saveDraft(saved, expectedRevision: saved.revision);
    final after = jsonDecode(await file.readAsString()) as Map;
    expect(before['nonce'], isNot(after['nonce']));
    expect(
      () => DraftRecord.fromJson({...saved.toJson(), 'schemaVersion': 2}),
      throwsA(localError(LocalError.schema)),
    );
    await file.writeAsString(jsonEncode({...after, 'format': 2}));
    await expectLater(
      vault.readDraft(saved.id),
      throwsA(localError(LocalError.schema)),
    );
  });
  test(
    'missing key with existing data is not regenerated; failures contain no secrets',
    () async {
      final f = await localFixture();
      final vault = f.open();
      final saved = await vault.saveDraft(f.draft(), expectedRevision: null);
      f.keys.values.clear();
      await expectLater(
        vault.readDraft(saved.id),
        throwsA(localError(LocalError.storage)),
      );
      expect(f.keys.values, isEmpty);
      f.keys.failRead = true;
      try {
        await vault.readDraft(saved.id);
        fail('must fail');
      } on LocalFailure catch (e) {
        expect('$e ${e.message}', isNot(contains('PRIVATE')));
      }
    },
  );
  test(
    'secure key write failure creates no plaintext or committed draft',
    () async {
      final f = await localFixture();
      f.keys.failWrite = true;
      await expectLater(
        f.open().saveDraft(f.draft(), expectedRevision: null),
        throwsA(localError(LocalError.storage)),
      );
      expect(
        await f.root.list(recursive: true).where((e) => e is File).toList(),
        isEmpty,
      );
    },
  );
  test('changing account during key access discards old queued save', () async {
    final f = await localFixture();
    final gate = Completer<void>();
    f.keys.readGate = gate;
    final future = f.open().saveDraft(f.draft(), expectedRevision: null);
    final check = expectLater(future, throwsA(localError(LocalError.stale)));
    await Future<void>.delayed(Duration.zero);
    f.gate.switchTo('B');
    gate.complete();
    await check;
    expect(
      await f.root.list(recursive: true).where((e) => e is File).toList(),
      isEmpty,
    );
  });
  test(
    'locked gate, quota and size limits fail closed with no pending files',
    () async {
      final f = await localFixture();
      final draft = f.draft();
      f.gate.active = false;
      expect(
        () => f.open().readDraft(draft.id),
        throwsA(localError(LocalError.locked)),
      );
      f.gate.active = true;
      await expectLater(
        f.open(maxBytes: 100).saveDraft(draft, expectedRevision: null),
        throwsA(localError(LocalError.quota)),
      );
      await expectLater(
        f.open().saveDraft(
          replace(draft, {'huge': 'x' * (EncryptedVault.maxDraftBytes + 1)}),
          expectedRevision: null,
        ),
        throwsA(localError(LocalError.tooLarge)),
      );
      expect(
        await f.root.list(recursive: true).where((e) => e is File).toList(),
        isEmpty,
      );
    },
  );
  test(
    'TTL cleanup removes own expired records and interrupted writes only',
    () async {
      final f = await localFixture();
      final vault = f.open();
      final attachment = media();
      final a = await vault.saveDraft(f.draft(), expectedRevision: null);
      await vault.saveMedia(attachment);
      final aDir =
          (await f.root.list().where((e) => e is Directory).toList()).single
              as Directory;
      await File(
        '${aDir.path}/.orphan.pending',
      ).writeAsString('ciphertext-only');
      f.gate.switchTo('B');
      f.clock = f.clock.add(const Duration(days: 29));
      final b = await vault.saveDraft(f.draft(), expectedRevision: null);
      f.gate.switchTo('A');
      f.clock = f.clock.add(const Duration(days: 2));
      await expectLater(
        vault.readDraft(a.id),
        throwsA(localError(LocalError.expired)),
      );
      await expectLater(
        vault.readMedia(attachment.id),
        throwsA(localError(LocalError.expired)),
      );
      expect(await vault.cleanup(), 3);
      expect(await vault.readDraft(a.id), null);
      f.gate.switchTo('B');
      expect((await vault.readDraft(b.id))!.id, b.id);
    },
  );
  test(
    'path traversal is rejected; attached media must exist for owner',
    () async {
      final f = await localFixture();
      final vault = f.open();
      await expectLater(
        vault.readDraft('../outside'),
        throwsA(localError(LocalError.corrupt)),
      );
      final draft = DraftRecord.fromJson({
        ...f.draft().toJson(),
        'mediaIds': [newLocalId()],
      });
      await expectLater(
        vault.saveDraft(draft, expectedRevision: null),
        throwsA(localError(LocalError.expired)),
      );
    },
  );
  test('upload policies keep general/chat/receipt contracts separate', () {
    expect(MediaPolicy.limit(UploadPurpose.general), 20 * 1024 * 1024);
    expect(MediaPolicy.limit(UploadPurpose.chat), 50 * 1024 * 1024);
    expect(MediaPolicy.limit(UploadPurpose.receipt), 20 * 1024 * 1024);
    expect(MediaPolicy.endpoint(UploadPurpose.receipt), '/upload');
    expect(MediaPolicy.endpoint(UploadPurpose.chat), '/community/upload');
    expect(
      MediaPolicy.validate('receipt.pdf', pdf, UploadPurpose.receipt),
      'application/pdf',
    );
    expect(
      () => MediaPolicy.validate('fake.jpg', pdf, UploadPurpose.receipt),
      throwsA(localError(LocalError.unsupportedType)),
    );
    expect(
      () => MediaPolicy.validate(
        'payload.exe',
        Uint8List.fromList([77, 90, 0]),
        UploadPurpose.chat,
      ),
      throwsA(localError(LocalError.unsupportedType)),
    );
    expect(
      MediaPolicy.validate(
        'payload.bin',
        Uint8List.fromList([0, 1]),
        UploadPurpose.general,
      ),
      'application/octet-stream',
    );
    expect(MediaPolicy.safeName('../folder/receipt.pdf'), 'receipt.pdf');
  });
  test(
    'selection cancellation and denial never create records; picker cache cleaned',
    () async {
      final f = await localFixture();
      final vault = f.open();
      final picker = TestPicker();
      final repository = MediaRepository(
        vault: vault,
        gate: f.gate,
        picker: picker,
        awaitVerified: (_) async {},
      );
      picker.file = null;
      expect(
        await repository.pick(MediaSource.file, UploadPurpose.receipt),
        null,
      );
      picker.error = const LocalFailure(LocalError.permission);
      await expectLater(
        repository.pick(MediaSource.camera, UploadPurpose.receipt),
        throwsA(localError(LocalError.permission)),
      );
      expect(await vault.hasData(), false);
      picker.error = null;
      final file = TestFile();
      picker.file = file;
      final prepared = (await repository.pick(
        MediaSource.file,
        UploadPurpose.receipt,
      ))!;
      expect(file.discarded, 1);
      expect((await vault.readMedia(prepared.id))!.bytes, pdf);
    },
  );
  test(
    'oversize is rejected before reading bytes and still cleans temporary copy',
    () async {
      final f = await localFixture();
      final picker = TestPicker();
      final file = TestFile()..reportedLength = 20 * 1024 * 1024 + 1;
      picker.file = file;
      final repository = MediaRepository(
        vault: f.open(),
        gate: f.gate,
        picker: picker,
        awaitVerified: (_) async {},
      );
      await expectLater(
        repository.pick(MediaSource.file, UploadPurpose.receipt),
        throwsA(localError(LocalError.tooLarge)),
      );
      expect(file.reads, 0);
      expect(file.discarded, 1);
    },
  );
  test(
    'late picker for A cannot be attached to B; concurrent pick is blocked',
    () async {
      final f = await localFixture();
      final picker = TestPicker()..pending = Completer<PickedLocalFile?>();
      final repository = MediaRepository(
        vault: f.open(),
        gate: f.gate,
        picker: picker,
        awaitVerified: (_) async {},
      );
      final first = repository.pick(MediaSource.camera, UploadPurpose.receipt);
      final check = expectLater(first, throwsA(localError(LocalError.stale)));
      await expectLater(
        repository.pick(MediaSource.file, UploadPurpose.receipt),
        throwsA(localError(LocalError.unavailable)),
      );
      f.gate.switchTo('B');
      final file = TestFile();
      picker.pending!.complete(file);
      await check;
      expect(file.discarded, 1);
      expect(await f.open().hasData(), false);
    },
  );
  test(
    'draft recovery only reads and refuses changed/server-owned/submitted content',
    () async {
      final f = await localFixture();
      final draft = f.draft(
        entityId: 'document1',
        baseVersion: '2026-11-26T00:00:00Z',
      );
      final paths = <String>[];
      Object? server = {
        'id': 'document1',
        'authorId': 'A',
        'status': 'Черновик',
        'updatedAt': '2026-11-26T05:00:00+05:00',
      };
      final recovery = DraftRecovery((path) async {
        paths.add(path);
        return server;
      });
      expect(await recovery.check(draft, 'A'), RecoveryState.allowed);
      server = {
        'id': 'document1',
        'authorId': 'A',
        'status': 'Подписан',
        'updatedAt': draft.baseVersion,
      };
      expect(await recovery.check(draft, 'A'), RecoveryState.conflict);
      server = {
        'id': 'document1',
        'authorId': 'A',
        'status': 'Черновик',
        'updatedAt': '2026-11-27T00:00:00Z',
      };
      expect(await recovery.check(draft, 'A'), RecoveryState.conflict);
      expect(await recovery.check(draft, 'B'), RecoveryState.inaccessible);
      expect(paths.length, 3);
      expect(paths.toSet(), {'/documents/document1'});
      final offline = DraftRecovery(
        (_) async => throw const ApiFailure(ApiErrorKind.network),
      );
      expect(await offline.check(draft, 'A'), RecoveryState.needsConnection);
      final missing = DraftRecovery(
        (_) async => throw const ApiFailure(ApiErrorKind.notFound),
      );
      expect(await missing.check(draft, 'A'), RecoveryState.inaccessible);
    },
  );
  test(
    'new draft uses client key; response-loss collision requires reconciliation',
    () async {
      final f = await localFixture();
      final draft = f.draft();
      var calls = 0;
      final recovery = DraftRecovery((path) async {
        expect(path, '/documents/draft-key/${draft.clientDraftKey}');
        if (calls++ == 0) return null;
        return {
          'id': 'created',
          'authorId': 'A',
          'status': 'Черновик',
          'updatedAt': '2026-11-26T00:00:00Z',
        };
      });
      expect(await recovery.check(draft, 'A'), RecoveryState.allowed);
      expect(await recovery.check(draft, 'A'), RecoveryState.conflict);
    },
  );
  test(
    'session gate waits for me after native picker background and rejects logout',
    () async {
      final session = f.sessionFor(
        f.MemoryTokens('token-A'),
        (_) async => f.meResponse('A'),
      );
      await session.restore();
      final gate = SessionLocalGate(session);
      final lease = gate.capture();
      session.setActive(false);
      final waiting = gate.awaitVerified(lease);
      session.setActive(true);
      await waiting;
      expect(gate.isCurrent(lease), true);
      session.setActive(false);
      final cancelled = gate.awaitVerified(lease);
      final check = expectLater(
        cancelled,
        throwsA(localError(LocalError.stale)),
      );
      await session.logout();
      await check;
    },
  );
}
