import '../network/api_client.dart';

class SessionUser {
  SessionUser({
    required this.id,
    required this.role,
    required this.permissions,
    required this.mustChangePassword,
    this.personId,
    this.departmentId,
    this.name,
    this.login,
    this.email,
  });
  final String id, role;
  final String? personId, departmentId, name;
  final String? login, email;
  final Set<String> permissions;
  final bool mustChangePassword;

  factory SessionUser.parse(Object? value) {
    try {
      final json = value as Map<String, dynamic>;
      final id = json['id'] as String;
      if (id.isEmpty || json['isActive'] != true || json['isDemo'] != false) {
        throw const FormatException();
      }
      return SessionUser(
        id: id,
        role: json['role'] as String,
        permissions: Set.unmodifiable(
          (json['permissions'] as List).cast<String>(),
        ),
        mustChangePassword: json['mustChangePassword'] as bool,
        personId: json['personId'] as String?,
        departmentId: json['departmentId'] as String?,
        name: json['name'] as String?,
        login: json['login'] as String?,
        email: json['email'] as String?,
      );
    } catch (_) {
      throw const ApiFailure(ApiErrorKind.invalidResponse);
    }
  }

  bool sameAccess(SessionUser other) =>
      id == other.id &&
      role == other.role &&
      personId == other.personId &&
      departmentId == other.departmentId &&
      mustChangePassword == other.mustChangePassword &&
      permissions.length == other.permissions.length &&
      permissions.containsAll(other.permissions);
}

class AuthResult {
  AuthResult(this.token, this.user);
  final String token;
  final SessionUser user;

  factory AuthResult.parse(Object? value) {
    try {
      final json = value as Map<String, dynamic>;
      final token = json['access_token'] as String;
      if (token.isEmpty ||
          token.codeUnits.any((unit) => unit < 0x21 || unit > 0x7e)) {
        throw const FormatException();
      }
      return AuthResult(token, SessionUser.parse(json['user']));
    } catch (_) {
      throw const ApiFailure(ApiErrorKind.invalidResponse);
    }
  }
}

class AuthRepository {
  AuthRepository(this.api);
  final ApiClient api;
  Future<AuthResult> login(
    String login,
    String password, {
    Future<void>? abortTrigger,
  }) async {
    final value = await api.send(
      'POST',
      '/auth/login',
      abortTrigger: abortTrigger,
      body: {'email': login.trim(), 'password': password},
    );
    return AuthResult.parse(value);
  }

  Future<AuthResult> changePassword(
    String token,
    String currentPassword,
    String newPassword, {
    Future<void>? abortTrigger,
  }) async => AuthResult.parse(
    await api.send(
      'POST',
      '/auth/change-password',
      token: token,
      body: {'currentPassword': currentPassword, 'newPassword': newPassword},
      abortTrigger: abortTrigger,
    ),
  );

  Future<SessionUser> me(String token, {Future<void>? abortTrigger}) async =>
      SessionUser.parse(
        await api.send(
          'GET',
          '/auth/me',
          token: token,
          abortTrigger: abortTrigger,
        ),
      );
}
