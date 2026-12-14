import '../network/api_client.dart';
import '../session/session_controller.dart';
import 'local_models.dart';

enum RecoveryState { allowed, conflict, inaccessible, needsConnection }

class DraftRecovery {
  DraftRecovery(this.read);
  factory DraftRecovery.forSession(SessionController session) =>
      DraftRecovery((path) => session.request('GET', path));
  final Future<Object?> Function(String path) read;
  Future<RecoveryState> check(DraftRecord draft, String verifiedUser) async {
    if (draft.userId != verifiedUser) return RecoveryState.inaccessible;
    try {
      final saved = await read(
        draft.entityId != null
            ? '/documents/${draft.entityId}'
            : '/documents/draft-key/${draft.clientDraftKey}',
      );
      if (saved == null) {
        return draft.entityId == null
            ? RecoveryState.allowed
            : RecoveryState.inaccessible;
      }
      final server = saved as Map<String, dynamic>;
      if (server['authorId'] != verifiedUser ||
          !{'Создано', 'Черновик', 'Отклонено'}.contains(server['status']) ||
          draft.entityId == null ||
          draft.baseVersion == null ||
          server['id'] != draft.entityId ||
          DateTime.tryParse(draft.baseVersion!) == null ||
          DateTime.tryParse(server['updatedAt'] as String) !=
              DateTime.parse(draft.baseVersion!)) {
        return RecoveryState.conflict;
      }
      return RecoveryState.allowed;
    } on ApiFailure catch (error) {
      return {
            ApiErrorKind.forbidden,
            ApiErrorKind.notFound,
            ApiErrorKind.unauthorized,
          }.contains(error.kind)
          ? RecoveryState.inaccessible
          : RecoveryState.needsConnection;
    } catch (_) {
      return RecoveryState.needsConnection;
    }
  }
}
