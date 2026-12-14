import 'dart:async';
import 'package:flutter/material.dart';
import '../../core/session/session_controller.dart';
import 'settings_services.dart';

class SettingsController extends ChangeNotifier {
  SettingsController(this.session, this.store, this.device, {this.readDrafts}) {
    session.setLocalBlocked(true);
    session.addListener(_changed);
    _changed();
  }
  final SessionController session;
  final PreferencesStore store;
  final SettingsDevice device;
  final Future<bool> Function()? readDrafts;
  LocalPreferences preferences = const LocalPreferences();
  ThemeMode get theme => preferences.theme;
  BiometricsAvailability availability = BiometricsAvailability.unsupported;
  String? error, draftError, version;
  bool loading = false,
      busy = false,
      authenticating = false,
      draftLoading = false;
  bool? hasDrafts;
  bool _disposed = false,
      _loaded = false,
      _promptInactive = false,
      _inBackground = false;
  bool get promptInactive => _promptInactive;
  String? _user;
  int _epoch = 0, _draftEpoch = 0;
  Future<void> _writes = Future.value();
  bool get ready => session.authorized && _loaded && !loading;
  bool get canChange => ready && !busy;

  void _changed() {
    if (_disposed) return;
    final id = session.user?.id;
    if (id != _user) {
      _epoch++;
      _draftEpoch++;
      _user = id;
      _loaded = false;
      loading = false;
      busy = false;
      authenticating = false;
      preferences = const LocalPreferences();
      error = null;
      hasDrafts = null;
      draftError = null;
      draftLoading = false;
      session.setLocalBlocked(true);
    }
    if (id != null &&
        session.remoteReady &&
        !_loaded &&
        !loading &&
        error == null) {
      unawaited(load());
    }
    notifyListeners();
  }

  Future<void> load() async {
    if (_disposed || _user == null || loading || busy || !session.remoteReady) {
      return;
    }
    final id = _user!;
    final epoch = ++_epoch;
    loading = true;
    error = null;
    notifyListeners();
    try {
      // Wait for older writes to this account before reading after a switch.
      await _writes;
      final value = await store.read(id);
      if (!_current(id, epoch)) return;
      preferences = value;
      _loaded = true;
      loading = false;
      session.setLocalBlocked(value.lock);
      unawaited(refreshDevice());
    } catch (_) {
      if (!_current(id, epoch)) return;
      error = 'Не удалось прочитать локальные настройки. Повторите загрузку.';
      loading = false;
      session.setLocalBlocked(true);
    }
    if (!_disposed) notifyListeners();
  }

  Future<void> refreshDevice() async {
    final id = _user;
    final epoch = _epoch;
    final result = await device.biometrics();
    final build = await device.version();
    if (!_current(id, epoch)) return;
    availability = result;
    version = build;
    notifyListeners();
  }

  bool _current(String? id, int epoch) =>
      !_disposed &&
      id != null &&
      _user == id &&
      session.user?.id == id &&
      _epoch == epoch;

  Future<void> changeTheme(ThemeMode value) =>
      _save(LocalPreferences(theme: value, lock: preferences.lock));
  Future<void> _save(LocalPreferences value) async {
    if (!canChange) return;
    final id = _user!;
    final epoch = _epoch;
    busy = true;
    error = null;
    notifyListeners();
    try {
      final write = _writes.then((_) => store.write(id, value));
      _writes = write.then<void>((_) {}, onError: (Object _) {});
      await write;
      if (!_current(id, epoch)) return;
      preferences = value;
    } catch (_) {
      if (!_current(id, epoch)) return;
      error = 'Изменение не сохранено. Повторите действие.';
    }
    if (!_current(id, epoch)) return;
    busy = false;
    notifyListeners();
  }

  Future<bool> _authenticate({required bool biometricOnly}) async {
    if (busy || _disposed || !session.remoteReady || !_loaded) return false;
    final id = _user;
    final epoch = _epoch;
    busy = true;
    authenticating = true;
    error = null;
    notifyListeners();
    var result = false;
    try {
      result = await device.authenticate(biometricOnly: biometricOnly);
      if (_current(id, epoch) && !result) {
        error = 'Проверка отменена. Настройки и блокировка не изменены.';
      }
    } on LocalAuthFailure catch (failure) {
      if (_current(id, epoch)) error = failure.message;
    } catch (_) {
      if (_current(id, epoch)) {
        error = 'Системная проверка не завершена. Повторите её.';
      }
    }
    if (!_current(id, epoch)) return false;
    authenticating = false;
    busy = false;
    _promptInactive = false;
    notifyListeners();
    return result && session.remoteReady;
  }

  Future<void> setLock(bool value) async {
    if (!canChange || value == preferences.lock) return;
    if (value && availability != BiometricsAvailability.available) return;
    final id = _user;
    final epoch = _epoch;
    if (!await _authenticate(biometricOnly: value) || !_current(id, epoch)) {
      return;
    }
    await _save(LocalPreferences(theme: preferences.theme, lock: value));
  }

  Future<void> unlock() async {
    final id = _user;
    final epoch = _epoch;
    if (!session.localBlocked || !preferences.lock || !_loaded) return;
    if (!await _authenticate(biometricOnly: false) || !_current(id, epoch)) {
      return;
    }
    // Local success never replaces server me. The gate stays closed on failures.
    busy = true;
    notifyListeners();
    await session.revalidate();
    if (!_current(id, epoch)) return;
    busy = false;
    if (session.remoteReady) session.setLocalBlocked(false);
    notifyListeners();
  }

  void lifecycle(AppLifecycleState state) {
    if (_disposed) return;
    if (authenticating && state == AppLifecycleState.inactive) {
      _promptInactive = true;
      notifyListeners();
      return;
    }
    if (state == AppLifecycleState.resumed) {
      _inBackground = false;
      _promptInactive = false;
      session.setActive(true);
      if (_loaded) unawaited(refreshDevice());
      notifyListeners();
      return;
    }
    if (_inBackground) return;
    _inBackground = true;
    _epoch++;
    _loaded = false;
    loading = false;
    busy = false;
    error = null;
    if (authenticating) unawaited(device.cancel());
    authenticating = false;
    session.setLocalBlocked(true);
    _draftEpoch++;
    hasDrafts = null;
    draftLoading = false;
    session.setActive(false);
  }

  Future<void> loadDrafts() async {
    if (!ready || draftLoading || readDrafts == null) return;
    final scope = session.cacheScope;
    final epoch = ++_draftEpoch;
    draftLoading = true;
    draftError = null;
    notifyListeners();
    try {
      final value = await readDrafts!();
      if (_disposed ||
          epoch != _draftEpoch ||
          !ready ||
          scope != session.cacheScope) {
        return;
      }
      hasDrafts = value;
    } catch (_) {
      if (_disposed ||
          epoch != _draftEpoch ||
          !ready ||
          scope != session.cacheScope) {
        return;
      }
      draftError = 'Не удалось проверить черновики. Повторите проверку.';
    }
    if (!_disposed && epoch == _draftEpoch) {
      draftLoading = false;
      notifyListeners();
    }
  }

  Future<void> openPermissions() async {
    if (!canChange) return;
    final id = _user;
    final epoch = _epoch;
    busy = true;
    error = null;
    notifyListeners();
    final opened = await device.openPermissions();
    if (!_current(id, epoch)) return;
    busy = false;
    if (!opened) error = 'Системные настройки недоступны. Откройте их вручную.';
    notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    _epoch++;
    _draftEpoch++;
    unawaited(device.cancel());
    session.removeListener(_changed);
    super.dispose();
  }
}
