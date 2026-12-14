import 'package:flutter/foundation.dart';
import '../data/health_repository.dart';

enum ConnectionState { idle, checking, available, unavailable }

class FoundationViewModel extends ChangeNotifier {
  FoundationViewModel(this._repository);
  final HealthRepository _repository;
  ConnectionState _state = ConnectionState.idle;
  ConnectionState get state => _state;
  bool _active = true;
  int _generation = 0;

  Future<void> checkConnection() async {
    if (!_active || _state == ConnectionState.checking) return;
    final generation = ++_generation;
    _state = ConnectionState.checking;
    notifyListeners();
    var available = false;
    try {
      available = await _repository.check();
    } catch (_) {
      // Do not expose transport errors, URLs or response bodies in UI/logs.
    }
    if (!_active || generation != _generation) return;
    _state = available
        ? ConnectionState.available
        : ConnectionState.unavailable;
    notifyListeners();
  }

  void setActive(bool active) {
    _active = active;
    if (!active) {
      ++_generation;
      _state = ConnectionState.idle;
      notifyListeners();
    }
  }

  @override
  void dispose() {
    _active = false;
    ++_generation;
    super.dispose();
  }
}
