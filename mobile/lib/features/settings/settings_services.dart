import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:local_auth/local_auth.dart';

class LocalPreferences {
  const LocalPreferences({this.theme = ThemeMode.system, this.lock = false});
  final ThemeMode theme;
  final bool lock;
  String encode() => jsonEncode({'v': 1, 'theme': theme.name, 'lock': lock});
  factory LocalPreferences.decode(String? value) {
    if (value == null) return const LocalPreferences();
    final json = jsonDecode(value) as Map;
    if (json['v'] != 1 || json['lock'] is! bool) throw const FormatException();
    return LocalPreferences(
      theme: ThemeMode.values.byName(json['theme'] as String),
      lock: json['lock'] as bool,
    );
  }
}

abstract interface class PreferencesStore {
  Future<LocalPreferences> read(String userId);
  Future<void> write(String userId, LocalPreferences value);
}

class SecurePreferencesStore implements PreferencesStore {
  SecurePreferencesStore(this.environment);
  final String environment;
  static const storage = FlutterSecureStorage(
    aOptions: AndroidOptions(resetOnError: false),
    iOptions: IOSOptions(
      accessibility: KeychainAccessibility.unlocked_this_device,
      synchronizable: false,
    ),
  );
  String _key(String id) =>
      'as_connect.$environment.settings.v1.${base64Url.encode(utf8.encode(id))}';
  void _check() {
    if (!NativeSettingsDevice.supported) {
      throw UnsupportedError('Native storage required');
    }
  }

  @override
  Future<LocalPreferences> read(String userId) async {
    _check();
    return LocalPreferences.decode(await storage.read(key: _key(userId)));
  }

  @override
  Future<void> write(String userId, LocalPreferences value) async {
    _check();
    await storage.write(key: _key(userId), value: value.encode());
  }
}

enum BiometricsAvailability {
  available,
  noSensor,
  notEnrolled,
  unsupported,
  error,
}

class LocalAuthFailure implements Exception {
  const LocalAuthFailure(this.message);
  final String message;
}

abstract interface class SettingsDevice {
  Future<BiometricsAvailability> biometrics();
  Future<bool> authenticate({required bool biometricOnly});
  Future<void> cancel();
  Future<String?> version();
  Future<bool> openPermissions();
}

class NativeSettingsDevice implements SettingsDevice {
  final _auth = LocalAuthentication();
  static const channel = MethodChannel('as_connect/settings');
  static bool get supported =>
      !kIsWeb &&
      {
        TargetPlatform.android,
        TargetPlatform.iOS,
      }.contains(defaultTargetPlatform);
  @override
  Future<BiometricsAvailability> biometrics() async {
    if (!supported) return BiometricsAvailability.unsupported;
    try {
      if (!await _auth.canCheckBiometrics) {
        return BiometricsAvailability.noSensor;
      }
      return (await _auth.getAvailableBiometrics()).isEmpty
          ? BiometricsAvailability.notEnrolled
          : BiometricsAvailability.available;
    } catch (_) {
      return BiometricsAvailability.error;
    }
  }

  @override
  Future<bool> authenticate({required bool biometricOnly}) async {
    if (!supported) {
      throw const LocalAuthFailure(
        'Системная проверка недоступна на этой платформе.',
      );
    }
    try {
      return await _auth.authenticate(
        localizedReason: 'Подтвердите доступ к AS Connect',
        biometricOnly: biometricOnly,
        persistAcrossBackgrounding: false,
      );
    } on LocalAuthException catch (error) {
      throw LocalAuthFailure(switch (error.code) {
        LocalAuthExceptionCode.temporaryLockout ||
        LocalAuthExceptionCode.biometricLockout =>
          'Биометрия временно заблокирована. При разблокировке используйте код устройства или войдите заново.',
        _ =>
          'Системная проверка не завершена. Повторите её или войдите заново.',
      });
    } catch (_) {
      throw const LocalAuthFailure(
        'Системная проверка недоступна. Повторите её или войдите заново.',
      );
    }
  }

  @override
  Future<void> cancel() async {
    try {
      await _auth.stopAuthentication();
    } catch (_) {}
  }

  @override
  Future<String?> version() async {
    if (!supported) return null;
    try {
      return await channel.invokeMethod<String>('version');
    } catch (_) {
      return null;
    }
  }

  @override
  Future<bool> openPermissions() async {
    if (!supported) return false;
    try {
      return await channel.invokeMethod<bool>('permissions') == true;
    } catch (_) {
      return false;
    }
  }
}
