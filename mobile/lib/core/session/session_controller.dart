import 'dart:async';
import 'package:http/http.dart' as http;
import 'package:flutter/foundation.dart';
import '../network/api_client.dart';
import 'auth_repository.dart';
import 'token_store.dart';

enum SessionPhase {
  checking,
  signedOut,
  signingIn,
  ready,
  unavailable,
  storageError,
}

enum PasswordChangeState { idle, sending, succeeded, uncertain }

class SessionController extends ChangeNotifier {
  SessionController(this.auth, this.store);
  final AuthRepository auth;
  final TokenStore store;
  SessionPhase phase = SessionPhase.checking;
  SessionUser? user;
  ApiFailure? failure;
  PasswordChangeState passwordChangeState = PasswordChangeState.idle;
  ApiFailure? passwordFailure;
  String? _token;
  int _epoch = 0;
  Completer<void> _abort = Completer<void>();
  int _advanceEpoch() {
    _abort.complete();
    _abort = Completer<void>();
    return ++_epoch;
  }

  int navigationRevision = 0;
  bool _active = true, _disposed = false, _deletePending = false;
  Future<void> _storageTail = Future.value();
  bool get active => _active;
  bool _localBlocked = false;
  bool get localBlocked => _localBlocked;
  bool get remoteReady =>
      _active &&
      phase == SessionPhase.ready &&
      passwordChangeState != PasswordChangeState.sending &&
      passwordChangeState != PasswordChangeState.uncertain;
  void setLocalBlocked(bool value) {
    if (_localBlocked == value || _disposed) return;
    _localBlocked = value;
    if (value) _advanceEpoch();
    _emit();
  }

  bool get authorized =>
      !_localBlocked &&
      _active &&
      phase == SessionPhase.ready &&
      passwordChangeState != PasswordChangeState.sending &&
      passwordChangeState != PasswordChangeState.uncertain;
  int get generation => _epoch;
  // A07 caches/drafts must also use user ID and generation, never token text.
  String? get cacheScope => authorized ? '${user!.id}:$_epoch' : null;
  bool _current(int epoch) => !_disposed && epoch == _epoch;
  void _emit() {
    if (!_disposed) notifyListeners();
  }

  // Serialize native storage so a late login write cannot survive logout.
  Future<T> _storage<T>(Future<T> Function() action) {
    final next = _storageTail.then((_) => action());
    _storageTail = next.then<void>((_) {}, onError: (Object _) {});
    return next;
  }

  Future<void> restore() async {
    if (passwordChangeState == PasswordChangeState.sending ||
        passwordChangeState == PasswordChangeState.uncertain) {
      return;
    }
    if (_deletePending) {
      await logout();
      return;
    }
    final epoch = _advanceEpoch();
    phase = SessionPhase.checking;
    failure = null;
    _emit();
    try {
      final token = await _storage(store.read);
      if (!_current(epoch)) return;
      _token = token;
      if (token == null) {
        phase = SessionPhase.signedOut;
        _emit();
        return;
      }
      // A damaged native record must not become an invalid Authorization header
      // that looks like a recoverable network failure on every cold start.
      // JWT validity/expiry/account status are still checked by the server.
      if (token.isEmpty ||
          token.codeUnits.any((unit) => unit < 0x21 || unit > 0x7e)) {
        await logout();
        return;
      }
    } catch (_) {
      if (!_current(epoch)) return;
      phase = SessionPhase.storageError;
      failure = const ApiFailure(ApiErrorKind.storage);
      _emit();
      return;
    }
    await _verify(epoch);
  }

  Future<void> revalidate() async {
    if (passwordChangeState == PasswordChangeState.sending ||
        passwordChangeState == PasswordChangeState.uncertain) {
      return;
    }
    if (!_active || _token == null || phase == SessionPhase.signingIn) return;
    final epoch = _advanceEpoch();
    phase = SessionPhase.checking;
    failure = null;
    _emit();
    await _verify(epoch);
  }

  Future<void> _verify(int epoch) async {
    try {
      final fresh = await auth.me(_token!, abortTrigger: _abort.future);
      if (!_current(epoch) || !_active) return;
      if (passwordChangeState == PasswordChangeState.succeeded &&
          (fresh.id != user?.id || fresh.mustChangePassword)) {
        throw const ApiFailure(ApiErrorKind.invalidResponse);
      }
      if (user != null && !user!.sameAccess(fresh)) navigationRevision++;
      user = fresh;
      phase = SessionPhase.ready;
      failure = null;
    } on ApiFailure catch (error) {
      if (!_current(epoch) || !_active) return;
      if (error.kind == ApiErrorKind.unauthorized) {
        await logout();
        return;
      }
      phase = SessionPhase.unavailable;
      failure = error;
    }
    _emit();
  }

  Future<void> login(String login, String password) async {
    if (!_active || phase != SessionPhase.signedOut || _deletePending) return;
    final epoch = _advanceEpoch();
    _token = null;
    user = null;
    phase = SessionPhase.signingIn;
    failure = null;
    _emit();
    try {
      final result = await auth.login(
        login,
        password,
        abortTrigger: _abort.future,
      );
      if (!_current(epoch) || !_active) return;
      try {
        await _storage(() async {
          if (_current(epoch)) await store.write(result.token);
        });
      } catch (_) {
        throw const ApiFailure(ApiErrorKind.storage);
      }
      if (!_current(epoch) || !_active) return;
      _token = result.token;
      // Protected navigation opens only after the persisted token passes /me.
      await _verify(epoch);
      return; // _verify publishes the result once, preserving pending routes.
    } on ApiFailure catch (error) {
      if (!_current(epoch)) return;
      failure = error;
      if (error.kind == ApiErrorKind.storage) _deletePending = true;
      phase = error.kind == ApiErrorKind.storage
          ? SessionPhase.storageError
          : SessionPhase.signedOut;
    }
    _emit();
  }

  Future<void> logout() async {
    _advanceEpoch();
    passwordChangeState = PasswordChangeState.idle;
    passwordFailure = null;
    navigationRevision++;
    _token = null;
    user = null;
    failure = null;
    _deletePending = true;
    phase = SessionPhase.checking;
    _emit();
    final epoch = _epoch;
    try {
      await _storage(store.delete);
      if (!_current(epoch)) return;
      _deletePending = false;
      phase = SessionPhase.signedOut;
    } catch (_) {
      if (!_current(epoch)) return;
      phase = SessionPhase.storageError;
      failure = const ApiFailure(ApiErrorKind.storage);
    }
    _emit();
  }

  /// Dedicated auth operation: permitted even with a temporary password.
  /// Feature views never receive token text.
  Future<void> changePassword(
    String currentPassword,
    String newPassword,
  ) async {
    if (!authorized ||
        passwordChangeState != PasswordChangeState.idle ||
        _token == null ||
        _deletePending) {
      return;
    }
    final epoch = _advanceEpoch();
    final identity = user!.id;
    passwordChangeState = PasswordChangeState.sending;
    passwordFailure = null;
    _emit();
    try {
      final result = await auth.changePassword(
        _token!,
        currentPassword,
        newPassword,
        abortTrigger: _abort.future,
      );
      if (!_current(epoch) || !_active) return;
      if (result.user.id != identity || result.user.mustChangePassword) {
        throw const ApiFailure(ApiErrorKind.invalidResponse);
      }
      try {
        await _storage(() async {
          if (_current(epoch)) await store.write(result.token);
        });
      } catch (_) {
        throw const ApiFailure(ApiErrorKind.storage);
      }
      if (!_current(epoch) || !_active) return;
      _token = result.token;
      passwordChangeState = PasswordChangeState.succeeded;
      phase = SessionPhase.checking;
      // Invalidate old requests, local leases and all navigation stacks.
      navigationRevision++;
      _emit();
      await _verify(epoch);
    } on ApiFailure catch (error) {
      if (!_current(epoch)) return;
      passwordFailure = error;
      if (error.kind == ApiErrorKind.unauthorized) {
        await logout();
        return;
      }
      if (error.kind == ApiErrorKind.storage) {
        _token = null;
        _deletePending = true;
        passwordChangeState = PasswordChangeState.idle;
        phase = SessionPhase.storageError;
        failure = error;
      } else {
        passwordChangeState = switch (error.kind) {
          ApiErrorKind.network ||
          ApiErrorKind.timeout ||
          ApiErrorKind.server ||
          ApiErrorKind.invalidResponse ||
          ApiErrorKind.stale => PasswordChangeState.uncertain,
          _ => PasswordChangeState.idle,
        };
      }
      _emit();
    }
  }

  void acknowledgePasswordChange() {
    if (!authorized || passwordChangeState != PasswordChangeState.succeeded) {
      return;
    }
    passwordChangeState = PasswordChangeState.idle;
    passwordFailure = null;
    _emit();
  }

  Future<Object?> request(
    String method,
    String path, {
    Map<String, Object?>? body,
    bool revalidateOnForbidden = true,
    http.MultipartFile? upload,
    Future<void>? abortTrigger,
  }) async {
    if (!authorized || user!.mustChangePassword) {
      throw const ApiFailure(ApiErrorKind.forbidden);
    }
    final epoch = _epoch;
    try {
      final result = await auth.api.send(
        method,
        path,
        token: _token,
        body: body,
        abortTrigger: abortTrigger == null
            ? _abort.future
            : Future.any([_abort.future, abortTrigger]),
        upload: upload,
      );
      if (!_current(epoch) || !_active) {
        throw const ApiFailure(ApiErrorKind.stale);
      }
      return result;
    } on ApiFailure catch (error) {
      if (!_current(epoch) || !_active) {
        throw const ApiFailure(ApiErrorKind.stale);
      }
      if (error.kind == ApiErrorKind.unauthorized) await logout();
      if (error.kind == ApiErrorKind.forbidden && revalidateOnForbidden) {
        await revalidate();
      }
      rethrow;
    }
  }

  void setActive(bool active) {
    if (_active == active) return;
    _active = active;
    if (!active) {
      _advanceEpoch(); // Cancel transport and discard late reads/login responses.
      if (passwordChangeState == PasswordChangeState.sending) {
        passwordChangeState = PasswordChangeState.uncertain;
      }
      if (phase == SessionPhase.signingIn) phase = SessionPhase.signedOut;
      _emit();
    } else if (passwordChangeState == PasswordChangeState.uncertain) {
      _emit(); // No retry/revalidation can resolve an unknown password mutation.
    } else if (_token != null) {
      revalidate();
    } else {
      restore();
    }
  }

  @override
  void dispose() {
    _disposed = true;
    _advanceEpoch();
    super.dispose();
  }
}
