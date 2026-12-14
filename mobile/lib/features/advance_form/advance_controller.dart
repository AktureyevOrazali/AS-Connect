import '../document_creation/document_form_controller.dart';
import 'advance_model.dart';

class AdvanceController extends DocumentFormController<AdvanceData> {
  AdvanceController(
    super.session, {
    super.initial,
    super.serverId,
    super.local,
    super.onSaved,
  }) : super(
         type: 'ADVANCE',
         payloadKey: 'advance',
         empty: AdvanceData.new,
         fromLocal: AdvanceData.local,
         fromServer: AdvanceData.server,
       );
}
