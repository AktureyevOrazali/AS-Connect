import '../document_creation/document_form_controller.dart';
import 'leave_model.dart';

class LeaveController extends DocumentFormController<LeaveData> {
  LeaveController(
    super.session, {
    super.initial,
    super.serverId,
    super.local,
    super.onSaved,
  }) : super(
         type: 'LEAVE',
         payloadKey: 'leave',
         empty: LeaveData.new,
         fromLocal: LeaveData.local,
         fromServer: LeaveData.server,
         applyServerMetadata: (data, raw) => data.readMetadata(raw),
       );
}
