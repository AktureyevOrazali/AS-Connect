import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

abstract interface class TokenStore {
  Future<String?> read();
  Future<void> write(String token);
  Future<void> delete();
}

/// No browser/localStorage or plaintext fallback. Native verification is Q03.
class SecureTokenStore implements TokenStore {
  SecureTokenStore(String environment)
    : _key = 'as_connect.$environment.access_token';
  final String _key;
  static const _storage = FlutterSecureStorage(
    aOptions: AndroidOptions(resetOnError: false),
    iOptions: IOSOptions(
      accessibility: KeychainAccessibility.unlocked_this_device,
      synchronizable: false,
    ),
  );
  void _checkPlatform() {
    if (kIsWeb ||
        (defaultTargetPlatform != TargetPlatform.android &&
            defaultTargetPlatform != TargetPlatform.iOS)) {
      throw UnsupportedError('Native secure storage required');
    }
  }

  @override
  Future<String?> read() async {
    _checkPlatform();
    return _storage.read(key: _key);
  }

  @override
  Future<void> write(String token) async {
    _checkPlatform();
    await _storage.write(key: _key, value: token);
  }

  @override
  Future<void> delete() async {
    _checkPlatform();
    await _storage.delete(key: _key);
  }
}
