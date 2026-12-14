import 'dart:async';
import 'package:flutter/foundation.dart';
import '../../core/network/api_client.dart';

class RegistrationDepartment {
  const RegistrationDepartment(this.id, this.name, this.organization);
  final String id, name, organization;
  String get label => '$name · $organization';

  static List<RegistrationDepartment> parse(Object? value) {
    try {
      final ids = <String>{};
      return List.unmodifiable(
        (value as List).map((item) {
          final row = item as Map<String, dynamic>;
          final org = row['organization'] as Map<String, dynamic>;
          final id = row['id'] as String;
          final name = row['name'] as String;
          final organization = org['name'] as String;
          if (id.isEmpty ||
              name.trim().isEmpty ||
              organization.trim().isEmpty ||
              (org['id'] as String).isEmpty ||
              !ids.add(id)) {
            throw const FormatException();
          }
          return RegistrationDepartment(id, name, organization);
        }),
      );
    } catch (_) {
      throw const ApiFailure(ApiErrorKind.invalidResponse);
    }
  }
}

class RegistrationRepository {
  RegistrationRepository(this.api);
  final ApiClient api;

  Future<List<RegistrationDepartment>> departments(Future<void> abort) async =>
      RegistrationDepartment.parse(
        await api.send(
          'GET',
          '/auth/registration-options',
          abortTrigger: abort,
        ),
      );

  Future<void> signup(Map<String, Object?> body, Future<void> abort) async {
    final response = await api.send(
      'POST',
      '/auth/signup',
      body: body,
      abortTrigger: abort,
    );
    if (response is! Map || response['status'] != 'pending') {
      throw const ApiFailure(ApiErrorKind.invalidResponse);
    }
  }
}

class RegistrationController extends ChangeNotifier {
  RegistrationController(this.repository);
  final RegistrationRepository repository;
  List<RegistrationDepartment> departments = const [];
  RegistrationDepartment? selected;
  ApiFailure? optionsFailure, submitFailure;
  bool loading = false, sending = false, pending = false, uncertain = false;
  bool _disposed = false, _active = true;
  int _generation = 0;
  Completer<void> _abort = Completer<void>();
  void _cancel() {
    _generation++;
    _abort.complete();
    _abort = Completer<void>();
  }

  void _emit() {
    if (!_disposed) notifyListeners();
  }

  bool _current(int generation) =>
      !_disposed && _active && generation == _generation;

  Future<void> load() async {
    if (_disposed || !_active || loading || sending || pending || uncertain) {
      return;
    }
    loading = true;
    optionsFailure = null;
    final generation = _generation;
    _emit();
    try {
      final fresh = await repository.departments(_abort.future);
      if (!_current(generation)) return;
      departments = fresh;
      selected = fresh.where((d) => d.id == selected?.id).firstOrNull;
    } on ApiFailure catch (error) {
      if (!_current(generation)) return;
      optionsFailure = error;
    }
    loading = false;
    _emit();
  }

  void select(RegistrationDepartment value) {
    if (sending || loading || pending || uncertain || !_active || _disposed) {
      return;
    }
    selected = departments.where((d) => d.id == value.id).firstOrNull;
    submitFailure = null;
    _emit();
  }

  Future<void> submit({
    required String name,
    required String email,
    required String password,
    required String position,
  }) async {
    if (_disposed ||
        !_active ||
        sending ||
        pending ||
        uncertain ||
        loading ||
        optionsFailure != null ||
        selected == null) {
      return;
    }
    sending = true;
    submitFailure = null;
    final generation = _generation;
    final body = <String, Object?>{
      'name': name.trim(),
      'email': email.trim(),
      'password': password,
      'departmentId': selected!.id,
      if (position.trim().isNotEmpty) 'position': position.trim(),
    };
    _emit();
    try {
      await repository.signup(body, _abort.future);
      if (!_current(generation)) return;
      pending = true;
    } on ApiFailure catch (error) {
      if (!_current(generation)) return;
      submitFailure = error;
      uncertain = switch (error.kind) {
        ApiErrorKind.network ||
        ApiErrorKind.timeout ||
        ApiErrorKind.stale ||
        ApiErrorKind.server ||
        ApiErrorKind.invalidResponse => true,
        _ => false,
      };
    }
    sending = false;
    _emit();
  }

  String? get message {
    if (uncertain) {
      return 'Результат отправки неизвестен. Заявка могла быть создана. '
          'Проверьте вход или уточните активацию у администратора перед новой отправкой.';
    }
    return switch (submitFailure?.kind) {
      ApiErrorKind.conflict =>
        'Этот email уже зарегистрирован. Перейдите ко входу или укажите другой email.',
      ApiErrorKind.validation =>
        'Проверьте поля и выберите актуальное подразделение: оно могло стать недоступно.',
      _ => submitFailure?.message,
    };
  }

  void returnToForm() {
    if (_disposed || !_active || sending) return;
    uncertain = false;
    submitFailure = null;
    _emit();
  }

  void setActive(bool active) {
    if (_disposed || active == _active) return;
    _active = active;
    if (!active) {
      if (sending) uncertain = true;
      sending = false;
      if (loading) optionsFailure = const ApiFailure(ApiErrorKind.network);
      loading = false;
      _cancel();
    }
    _emit();
  }

  @override
  void dispose() {
    _disposed = true;
    _cancel();
    super.dispose();
  }
}
