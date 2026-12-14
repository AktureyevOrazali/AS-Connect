import 'dart:async';
import 'dart:convert';
import 'package:as_connect_mobile/core/config/app_config.dart';
import 'package:as_connect_mobile/core/network/api_client.dart';
import 'package:as_connect_mobile/core/session/auth_repository.dart';
import 'package:as_connect_mobile/core/session/session_controller.dart';
import 'package:as_connect_mobile/core/session/token_store.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

final testConfig = AppConfig.parse(
  environment: 'dev',
  apiUrl: 'http://localhost:3001/api',
);
Map<String, Object?> userJson(
  String id, {
  String role = 'NONE',
  List<String> permissions = const [
    'dashboard:personal',
    'news:read',
    'documents:self',
    'notifications:read',
  ],
  bool change = false,
}) => {
  'id': id,
  'email': 'fixture@example.invalid',
  'name': 'Fixture',
  'login': null,
  'role': role,
  'permissions': permissions,
  'personId': null,
  'departmentId': null,
  'mustChangePassword': change,
  'isActive': true,
  'isDemo': false,
};
http.Response meResponse(
  String id, {
  String role = 'NONE',
  List<String> permissions = const [
    'dashboard:personal',
    'news:read',
    'documents:self',
    'notifications:read',
  ],
  bool change = false,
}) => http.Response(
  jsonEncode(
    userJson(id, role: role, permissions: permissions, change: change),
  ),
  200,
);
http.Response loginResponse(String id) => http.Response(
  jsonEncode({'access_token': 'token-$id', 'user': userJson(id)}),
  201,
);

class MemoryTokens implements TokenStore {
  MemoryTokens([this.token]);
  String? token;
  bool failRead = false, failWrite = false, failDelete = false;
  Completer<void>? writeGate;
  int writes = 0, deletes = 0;
  @override
  Future<String?> read() async {
    if (failRead) throw StateError('sensitive');
    return token;
  }

  @override
  Future<void> write(String value) async {
    writes++;
    if (writeGate != null) await writeGate!.future;
    if (failWrite) throw StateError('sensitive');
    token = value;
  }

  @override
  Future<void> delete() async {
    deletes++;
    if (failDelete) throw StateError('sensitive');
    token = null;
  }
}

SessionController sessionFor(
  MemoryTokens store,
  Future<http.Response> Function(http.Request) handler,
) {
  final client = MockClient(handler);
  addTearDown(client.close);
  final session = SessionController(
    AuthRepository(ApiClient(client, testConfig)),
    store,
  );
  addTearDown(session.dispose);
  return session;
}
