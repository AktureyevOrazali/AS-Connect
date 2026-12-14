import 'dart:async';
import '../session/session_controller.dart';
import 'local_models.dart';

class SessionLocalGate implements LocalSessionGate {
  SessionLocalGate(this.session);
  final SessionController session;
  bool _closed = false;
  final _waiting = <Completer<void>>{};
  void close() {
    _closed = true;
    for (final done in _waiting) {
      if (!done.isCompleted) {
        done.completeError(const LocalFailure(LocalError.stale));
      }
    }
  }

  @override
  LocalLease capture() {
    if (_closed || !session.authorized || session.user!.mustChangePassword) {
      throw const LocalFailure(LocalError.locked);
    }
    return LocalLease(session.user!.id, session.navigationRevision);
  }

  @override
  bool isCurrent(LocalLease lease) =>
      !_closed &&
      session.authorized &&
      !session.user!.mustChangePassword &&
      session.user!.id == lease.userId &&
      session.navigationRevision == lease.identity;

  /// Native pickers legitimately background the app. Wait for A06 me on resume,
  /// but never attach a result to a different account/rights revision.
  Future<void> awaitVerified(LocalLease lease) async {
    if (_closed) throw const LocalFailure(LocalError.stale);
    if (isCurrent(lease)) return;
    final done = Completer<void>();
    _waiting.add(done);
    void changed() {
      if (done.isCompleted) return;
      if (session.navigationRevision != lease.identity ||
          session.user?.id != lease.userId ||
          {
            SessionPhase.signedOut,
            SessionPhase.storageError,
            SessionPhase.unavailable,
          }.contains(session.phase)) {
        done.completeError(const LocalFailure(LocalError.stale));
      } else if (isCurrent(lease)) {
        done.complete();
      }
    }

    session.addListener(changed);
    try {
      changed();
      await done.future.timeout(
        const Duration(seconds: 30),
        onTimeout: () => throw const LocalFailure(LocalError.locked),
      );
    } finally {
      session.removeListener(changed);
      _waiting.remove(done);
    }
  }
}
