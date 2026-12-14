import '../document_creation/document_form_controller.dart';
import 'trip_model.dart';

class TripController extends DocumentFormController<TripData> {
  TripController(
    super.session, {
    super.initial,
    super.serverId,
    super.local,
    super.onSaved,
  }) : super(
         type: 'TRIP',
         payloadKey: 'trip',
         empty: TripData.new,
         fromLocal: TripData.local,
         fromServer: TripData.server,
       );
  bool _closed = false;
  void _sync() {
    if (!_closed && ready && loaded) {
      data.availableIds = people.map((p) => p['id']!).toSet();
      notifyListeners();
    }
  }

  @override
  Future<void> load() async {
    await super.load();
    _sync();
  }

  @override
  Future<void> refreshPeople() async {
    await super.refreshPeople();
    _sync();
  }

  @override
  Future<void> reloadServer() async {
    await super.reloadServer();
    _sync();
  }

  @override
  Future<bool> save({bool continueToPreview = false}) async {
    _sync();
    return super.save(continueToPreview: continueToPreview);
  }

  @override
  void dispose() {
    _closed = true;
    super.dispose();
  }
}
