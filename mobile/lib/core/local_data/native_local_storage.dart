import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:path_provider/path_provider.dart';
import 'local_models.dart';

abstract interface class VaultKeyStore {
  Future<String?> read(String key);
  Future<void> write(String key, String value);
}

class NativeVaultKeys implements VaultKeyStore {
  static const _storage = FlutterSecureStorage(
    aOptions: AndroidOptions(resetOnError: false),
    iOptions: IOSOptions(
      accessibility: KeychainAccessibility.unlocked_this_device,
      synchronizable: false,
    ),
  );
  void _native() {
    if (kIsWeb ||
        !{
          TargetPlatform.android,
          TargetPlatform.iOS,
        }.contains(defaultTargetPlatform)) {
      throw const LocalFailure(LocalError.storage);
    }
  }

  @override
  Future<String?> read(String key) async {
    _native();
    return _storage.read(key: key);
  }

  @override
  Future<void> write(String key, String value) async {
    _native();
    await _storage.write(key: key, value: value);
  }
}

Future<Directory> nativeLocalRoot() async {
  if (!Platform.isAndroid && !Platform.isIOS) {
    throw const LocalFailure(LocalError.storage);
  }
  final support = await getApplicationSupportDirectory();
  final root = Directory('${support.path}/a07-v1');
  await root.create(recursive: true);
  if (Platform.isIOS) {
    // Fail closed if the platform cannot exclude sensitive files from backups.
    await const MethodChannel(
      'as_connect/local_storage',
    ).invokeMethod<void>('excludeFromBackup', {'path': root.path});
  }
  return root;
}
