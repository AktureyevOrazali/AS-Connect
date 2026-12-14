import '../document_creation/document_form_controller.dart';
import 'letter_model.dart';
export '../document_creation/document_form_controller.dart'
    show DocumentFormLocalStore, VaultDocumentFormStore;

typedef LetterLocalStore = DocumentFormLocalStore;
typedef VaultLetterStore = VaultDocumentFormStore;

class LetterController extends DocumentFormController<LetterData> {
  LetterController(
    super.session, {
    super.initial,
    super.serverId,
    super.local,
    super.onSaved,
  }) : super(
         type: 'LETTER',
         payloadKey: 'letter',
         empty: LetterData.new,
         fromLocal: LetterData.local,
         fromServer: LetterData.server,
         returnedNotice:
             'Письмо возвращено на исправление. Проверьте данные перед повторным согласованием.',
       );
}
