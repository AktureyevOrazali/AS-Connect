import 'dart:async';
import '../core/config/app_config.dart';
import '../core/local_data/encrypted_vault.dart';
import '../core/local_data/local_models.dart';
import '../core/local_data/media_repository.dart';
import '../core/local_data/native_local_storage.dart';
import '../core/local_data/session_local_gate.dart';
import '../core/session/session_controller.dart';

class AppLocalData {
  AppLocalData(this.session, AppConfig config) {
    gate = SessionLocalGate(session);
    vault = EncryptedVault(
      root: nativeLocalRoot,
      keys: NativeVaultKeys(),
      gate: gate,
      environment: '${config.environment.name}:${config.apiBaseUrl}',
    );
    media = MediaRepository(
      vault: vault,
      gate: gate,
      picker: picker,
      awaitVerified: gate.awaitVerified,
      beforePick: () async {
        await start();
        if (_pickerFailure != null) throw _pickerFailure!;
      },
    );
    session.addListener(_changed);
  }
  final SessionController session;
  final picker = NativeMediaPicker();
  late final SessionLocalGate gate;
  late final EncryptedVault vault;
  late final MediaRepository media;
  LocalFailure? startupFailure;
  String? _cleanedFor;
  bool _disposed = false;
  Future<void>? _starting;
  LocalFailure? _pickerFailure;
  Future<void> start() => _starting ??= _start();
  Future<void> _start() async {
    try {
      await picker.discardLostData();
    } on LocalFailure catch (error) {
      startupFailure = error;
      _pickerFailure = error;
    }
    _changed();
  }

  void _changed() {
    if (_disposed) return;
    if (!session.authorized || session.user!.mustChangePassword) return;
    final scope = '${session.user!.id}:${session.navigationRevision}';
    if (_cleanedFor == scope) return;
    _cleanedFor = scope;
    unawaited(
      vault.cleanup().then<void>(
        (_) {},
        onError: (Object _) {
          startupFailure = const LocalFailure(LocalError.storage);
        },
      ),
    );
  }

  Future<String?> logoutWarning() async {
    if (!session.authorized || session.user!.mustChangePassword) return null;
    try {
      if (!await vault.hasData()) return null;
    } catch (_) {
      return 'Не удалось проверить локальные черновики. Они останутся зашифрованными на устройстве и будут доступны только тому же аккаунту после входа.';
    }
    return 'Черновики и подготовленные файлы останутся зашифрованными на этом устройстве до 30 дней. Другой аккаунт их не увидит. Для продолжения войдите снова в тот же аккаунт.';
  }

  void dispose() {
    _disposed = true;
    gate.close();
    session.removeListener(_changed);
  }
}
