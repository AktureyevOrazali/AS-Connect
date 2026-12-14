import 'health_service.dart';

abstract interface class HealthRepository {
  Future<bool> check();
}

class ServerHealthRepository implements HealthRepository {
  ServerHealthRepository(this._service);
  final HealthService _service;
  @override
  Future<bool> check() => _service.check();
}
