import 'dart:async';
import 'package:flutter/foundation.dart';
import '../../app/route_policy.dart';
import '../../core/network/api_client.dart';
import '../../core/session/auth_repository.dart';
import '../../core/session/session_controller.dart';

class MoreEntry {
  const MoreEntry(this.path, this.title);
  final String path, title;
}

class MoreGroup {
  const MoreGroup(this.title, this.entries);
  final String title;
  final List<MoreEntry> entries;
}

const moreGroups = [
  MoreGroup('Личное', [
    MoreEntry('/notifications', 'Уведомления'),
    MoreEntry('/settings/password', 'Сменить пароль'),
  ]),
  MoreGroup('Управление', [
    MoreEntry('/work/management/users', 'Учётные записи и роли'),
    MoreEntry('/work/management/routes', 'Маршруты согласования'),
    MoreEntry('/work/management/delegations', 'Замещение согласующих'),
    MoreEntry('/work/directories/organizations', 'Организации'),
    MoreEntry('/work/directories/departments', 'Подразделения'),
    MoreEntry('/work/directories/catalog', 'Номенклатура'),
    MoreEntry('/work/management/audit', 'Журнал действий'),
    MoreEntry('/work/management/integrations', 'Интеграции и СКУД'),
  ]),
  MoreGroup('Приложение', [
    MoreEntry('/settings', 'Настройки приложения'),
    MoreEntry('/about', 'О приложении и помощь'),
  ]),
];
const roleLabels = {
  'NONE': 'Сотрудник',
  'ADMIN': 'Администратор',
  'HR': 'Кадровик',
  'ACCOUNTING': 'Бухгалтер',
  'MANAGER': 'Руководитель отдела',
  'BRANCH_DIRECTOR': 'Руководитель подразделения',
  'DEPUTY': 'Заместитель директора',
  'DIRECTOR': 'Генеральный директор',
};

/// Reads only the linked current employee, retains only position and no IIN.
class MoreProfileRepository {
  MoreProfileRepository(this.session);
  final SessionController session;
  Future<String?> position(String personId) async {
    if (!RegExp(r'^[a-zA-Z0-9_-]{1,128}$').hasMatch(personId)) {
      throw const ApiFailure(ApiErrorKind.invalidResponse);
    }
    final result = await session.request(
      'GET',
      '/people/$personId',
      revalidateOnForbidden: false,
    );
    if (result is! Map ||
        result['id'] != personId ||
        (result['position'] != null && result['position'] is! String)) {
      throw const ApiFailure(ApiErrorKind.invalidResponse);
    }
    final position = (result['position'] as String?)?.trim();
    return position == null || position.isEmpty ? null : position;
  }
}

class MoreController extends ChangeNotifier {
  MoreController(this.session) : repository = MoreProfileRepository(session) {
    session.addListener(_changed);
    _changed();
  }
  final SessionController session;
  final MoreProfileRepository repository;
  SessionUser? _bound;
  String? _loadedScope, position;
  ApiFailure? profileFailure;
  bool loading = false, _disposed = false, _opening = false, _activated = false;
  int _epoch = 0;
  double scrollOffset = 0;
  bool get ready =>
      session.authorized &&
      !session.user!.mustChangePassword &&
      roleLabels.containsKey(session.user!.role);
  bool get opening => _opening;
  String get name => session.user?.name?.trim().isNotEmpty == true
      ? session.user!.name!.trim()
      : 'Мой профиль';
  String get role => roleLabels[session.user?.role] ?? 'Роль не определена';
  List<MoreGroup> get groups => !ready
      ? const []
      : [
          for (final group in moreGroups)
            if (group.entries.any(
              (entry) => routeFor(entry.path)?.allows(session.user!) == true,
            ))
              MoreGroup(
                group.title,
                group.entries
                    .where(
                      (entry) =>
                          routeFor(entry.path)?.allows(session.user!) == true,
                    )
                    .toList(growable: false),
              ),
        ];

  void _changed() {
    if (_disposed) return;
    final user = session.user;
    if (user == null || _bound == null || !_bound!.sameAccess(user)) {
      scrollOffset = 0;
      _bound = user;
      _loadedScope = null;
      _epoch++;
      position = null;
      profileFailure = null;
      loading = false;
    }
    if (!ready) {
      _epoch++;
      position = null;
      profileFailure = null;
      loading = false;
      _loadedScope = null;
    } else if (_activated &&
        user!.personId != null &&
        _loadedScope != session.cacheScope) {
      unawaited(loadPosition());
    }
    notifyListeners();
  }

  void activate() {
    if (_disposed) return;
    _activated = true;
    _changed();
  }

  Future<void> loadPosition() async {
    if (_disposed || !ready || loading || session.user!.personId == null) {
      return;
    }
    final epoch = ++_epoch;
    final scope = session.cacheScope;
    _loadedScope = scope;
    loading = true;
    profileFailure = null;
    notifyListeners();
    try {
      final fresh = await repository.position(session.user!.personId!);
      if (_disposed ||
          epoch != _epoch ||
          !ready ||
          session.cacheScope != scope) {
        return;
      }
      position = fresh;
    } on ApiFailure catch (error) {
      if (_disposed ||
          epoch != _epoch ||
          !ready ||
          session.cacheScope != scope) {
        return;
      }
      profileFailure = error;
    }
    loading = false;
    notifyListeners();
  }

  Future<void> open(String path, Future<void> Function(String) navigate) async {
    if (_disposed || !ready || _opening) return;
    if (path != '/profile' &&
        !groups.any(
          (group) => group.entries.any((entry) => entry.path == path),
        )) {
      return;
    }
    if (routeFor(path)?.allows(session.user!) != true) return;
    _opening = true;
    notifyListeners();
    try {
      await navigate(path);
    } finally {
      _opening = false;
      if (!_disposed) notifyListeners();
    }
  }

  @override
  void dispose() {
    _disposed = true;
    _epoch++;
    position = null;
    session.removeListener(_changed);
    super.dispose();
  }
}
