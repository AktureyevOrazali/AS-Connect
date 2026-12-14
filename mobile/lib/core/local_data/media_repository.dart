import 'dart:io';
import 'package:file_selector/file_selector.dart' as files;
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:path_provider/path_provider.dart';
import 'encrypted_vault.dart';
import 'local_models.dart';
import 'media_policy.dart';

enum MediaSource { camera, photos, file }

abstract interface class PickedLocalFile {
  String get name;
  Future<int> length();
  Future<Uint8List> read();
  Future<void> discardOwnedCache();
}

abstract interface class MediaPicker {
  Future<PickedLocalFile?> pick(MediaSource source);
  Future<void> discardLostData();
}

class NativeMediaPicker implements MediaPicker {
  final _picker = ImagePicker();
  @override
  Future<PickedLocalFile?> pick(MediaSource source) async {
    try {
      final file = source == MediaSource.file
          ? await files.openFile()
          : await _picker.pickImage(
              source: source == MediaSource.camera
                  ? ImageSource.camera
                  : ImageSource.gallery,
              requestFullMetadata: false,
            );
      return file == null ? null : _NativePickedFile(file);
    } on PlatformException catch (error) {
      if (const {
        'camera_access_denied',
        'camera_access_restricted',
        'photo_access_denied',
        'photo_access_restricted',
        'file_access_denied',
      }.contains(error.code)) {
        throw const LocalFailure(LocalError.permission);
      }
      throw const LocalFailure(LocalError.unavailable);
    } catch (_) {
      throw const LocalFailure(LocalError.unavailable);
    }
  }

  @override
  Future<void> discardLostData() async {
    try {
      if (Platform.isAndroid) {
        final lost = await _picker.retrieveLostData();
        for (final file in lost.files ?? <XFile>[]) {
          await _NativePickedFile(file).discardOwnedCache();
        }
      }
      // Lost selections are never auto-attached: owner/intent may have changed.
      await clearOwnedTemporaryDirectory(await getTemporaryDirectory());
    } on PlatformException {
      throw const LocalFailure(LocalError.unavailable);
    } catch (_) {
      throw const LocalFailure(LocalError.storage);
    }
  }
}

/// Startup-only policy: the app temp directory contains no durable records.
/// Purge abandoned picker/export copies; encrypted drafts live in app support.
Future<void> clearOwnedTemporaryDirectory(Directory cache) async {
  final root = await cache.resolveSymbolicLinks();
  if (root == cache.parent.absolute.path ||
      root == Directory(root).parent.path) {
    throw const LocalFailure(LocalError.storage);
  }
  await for (final entry in Directory(root).list(followLinks: false)) {
    // Delete direct children only; a symlink is unlinked rather than followed.
    if (entry.parent.absolute.path != Directory(root).absolute.path) {
      throw const LocalFailure(LocalError.storage);
    }
    if (entry is Directory) {
      await entry.delete(recursive: true);
    } else {
      await entry.delete();
    }
  }
}

class _NativePickedFile implements PickedLocalFile {
  _NativePickedFile(this.file);
  final XFile file;
  @override
  String get name => file.name;
  @override
  Future<int> length() => file.length();
  @override
  Future<Uint8List> read() => file.readAsBytes();
  @override
  Future<void> discardOwnedCache() async {
    final cache = await getTemporaryDirectory();
    final path = File(file.path).absolute.path;
    // Never delete original user/provider files outside this app's cache.
    if (!path.startsWith('${cache.absolute.path}${Platform.pathSeparator}')) {
      return;
    }
    final item = File(path);
    if (await FileSystemEntity.type(item.path, followLinks: false) !=
        FileSystemEntityType.file) {
      return;
    }
    final real = await item.resolveSymbolicLinks();
    final realCache = await cache.resolveSymbolicLinks();
    if (!real.startsWith('$realCache${Platform.pathSeparator}')) return;
    await item.delete();
  }
}

class MediaRepository {
  MediaRepository({
    required this.vault,
    required this.gate,
    required this.picker,
    required this.awaitVerified,
    this.beforePick,
  });
  final EncryptedVault vault;
  final LocalSessionGate gate;
  final MediaPicker picker;
  final Future<void> Function(LocalLease) awaitVerified;
  final Future<void> Function()? beforePick;
  bool _picking = false;
  Future<PreparedMedia?> pick(MediaSource source, UploadPurpose purpose) async {
    if (_picking) throw const LocalFailure(LocalError.unavailable);
    final lease = gate.capture();
    _picking = true;
    PickedLocalFile? file;
    try {
      await beforePick?.call();
      if (!gate.isCurrent(lease)) throw const LocalFailure(LocalError.stale);
      file = await picker.pick(source);
      if (file == null) return null;
      if (await file.length() > MediaPolicy.limit(purpose)) {
        throw const LocalFailure(LocalError.tooLarge);
      }
      final bytes = await file.read();
      final name = MediaPolicy.safeName(file.name);
      final mime = MediaPolicy.validate(name, bytes, purpose);
      await awaitVerified(lease);
      if (!gate.isCurrent(lease)) throw const LocalFailure(LocalError.stale);
      final media = PreparedMedia(
        id: newLocalId(),
        name: name,
        mimeType: mime,
        purpose: purpose,
        updatedAt: vault.now().toUtc(),
        bytes: bytes,
      );
      await vault.saveMedia(media);
      if (!gate.isCurrent(lease)) throw const LocalFailure(LocalError.stale);
      return media;
    } on LocalFailure {
      rethrow;
    } catch (_) {
      throw const LocalFailure(LocalError.storage);
    } finally {
      _picking = false;
      if (file != null) {
        try {
          await file.discardOwnedCache();
        } catch (_) {
          throw const LocalFailure(LocalError.storage);
        }
      }
    }
  }
}
