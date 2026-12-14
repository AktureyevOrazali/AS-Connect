import 'dart:async';
import 'dart:convert';
import 'package:as_connect_mobile/core/network/api_client.dart';
import 'package:as_connect_mobile/core/session/auth_repository.dart';
import 'package:as_connect_mobile/core/session/session_controller.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'support/session_fixtures.dart';

void main() {
  test('logout completes the abort signal passed to the transport', () async {
    final arrived = Completer<void>();
    final store = MemoryTokens('token-A');
    final client = _AbortClient(arrived);
    addTearDown(client.close);
    final s = SessionController(
      AuthRepository(ApiClient(client, testConfig)),
      store,
    );
    addTearDown(s.dispose);
    await s.restore();
    final request = s.request('GET', '/private');
    final expectation = expectLater(
      request,
      throwsA(
        isA<ApiFailure>().having((e) => e.kind, 'kind', ApiErrorKind.stale),
      ),
    );
    await arrived.future;
    await s.logout();
    await expectation;
    expect(client.aborted, true);
    expect(store.token, null);
  });
  test(
    'real auth wire shape, nullable links, no demo, password unchanged, token only in secure adapter',
    () async {
      final store = MemoryTokens();
      var calls = 0;
      final s = sessionFor(store, (r) async {
        calls++;
        if (r.url.path.endsWith('/login')) {
          expect(r.headers.containsKey('authorization'), false);
          expect(jsonDecode(r.body), {
            'email': 'worker',
            'password': '  password  ',
          });
          return loginResponse('A');
        }
        expect(r.url.path, '/api/auth/me');
        expect(r.headers['authorization'], 'Bearer token-A');
        return meResponse('A');
      });
      await s.restore();
      await s.login(' worker ', '  password  ');
      expect(s.authorized, true);
      expect(store.token, 'token-A');
      expect(s.user!.personId, null);
      expect(s.cacheScope, startsWith('A:'));
      await s.revalidate();
      expect(calls, 3);
      await s.logout();
      expect(s.user, null);
      expect(store.token, null);
    },
  );
  for (final code in [400, 401, 403, 404, 409, 412, 422, 429, 500, 503, 302]) {
    test(
      'HTTP $code maps to a safe typed error and never replays POST',
      () async {
        var calls = 0;
        final client = MockClient((r) async {
          calls++;
          expect(r.followRedirects, false);
          return http.Response(
            '{"message":["password=SECRET"],"error":"SECRET"}',
            code,
          );
        });
        addTearDown(client.close);
        final api = ApiClient(client, testConfig);
        try {
          await api.send('POST', '/auth/login', body: {'password': 'SECRET'});
          fail('must fail');
        } on ApiFailure catch (e) {
          expect('${e.message} $e', isNot(contains('SECRET')));
        }
        expect(calls, 1);
      },
    );
  }
  for (final code in [403, 500, 503]) {
    test('me $code keeps token but closes protected access', () async {
      final store = MemoryTokens('token-A');
      final s = sessionFor(store, (r) async => http.Response('{}', code));
      await s.restore();
      expect(s.phase, SessionPhase.unavailable);
      expect(store.token, 'token-A');
      expect(s.authorized, false);
      await expectLater(
        s.request('GET', '/private'),
        throwsA(isA<ApiFailure>()),
      );
    });
  }
  test(
    'network me preserves token; explicit retry restores current rights',
    () async {
      final store = MemoryTokens('token-A');
      var offline = true;
      final s = sessionFor(store, (r) async {
        if (offline) throw http.ClientException('SECRET');
        return meResponse('A');
      });
      await s.restore();
      expect(store.token, 'token-A');
      expect(s.authorized, false);
      offline = false;
      await s.restore();
      expect(s.authorized, true);
    },
  );
  test('me 401 deletes only current session', () async {
    final store = MemoryTokens('expired');
    final s = sessionFor(store, (r) async => http.Response('{}', 401));
    await s.restore();
    expect(s.phase, SessionPhase.signedOut);
    expect(store.token, null);
  });
  for (final code in [200, 401, 403]) {
    test('late old account response $code cannot alter new account', () async {
      final pending = Completer<http.Response>();
      final started = Completer<void>();
      final store = MemoryTokens('token-A');
      final s = sessionFor(store, (r) async {
        if (r.url.path.endsWith('/login')) return loginResponse('B');
        if (r.url.path.endsWith('/me')) {
          return meResponse(
            r.headers['authorization'] == 'Bearer token-B' ? 'B' : 'A',
          );
        }
        started.complete();
        return pending.future;
      });
      await s.restore();
      final old = s.request('GET', '/private');
      final expectation = expectLater(
        old,
        throwsA(
          isA<ApiFailure>().having((e) => e.kind, 'kind', ApiErrorKind.stale),
        ),
      );
      await started.future;
      await s.logout();
      await s.login('B', 'password');
      pending.complete(http.Response('{}', code));
      await expectation;
      expect(s.user!.id, 'B');
      expect(store.token, 'token-B');
    });
  }
  test('late successful me cannot overwrite new account', () async {
    final pending = Completer<http.Response>();
    var count = 0;
    final store = MemoryTokens('token-A');
    final s = sessionFor(store, (r) async {
      if (r.url.path.endsWith('/login')) return loginResponse('B');
      if (r.headers['authorization'] == 'Bearer token-B') {
        return meResponse('B');
      }
      return ++count == 1 ? meResponse('A') : pending.future;
    });
    await s.restore();
    final old = s.revalidate();
    await Future<void>.delayed(Duration.zero);
    await s.logout();
    await s.login('B', 'password');
    pending.complete(meResponse('A', role: 'DIRECTOR'));
    await old;
    expect(s.user!.id, 'B');
    expect(s.user!.role, 'NONE');
  });
  test('logout serializes after an in-flight native write', () async {
    final gate = Completer<void>();
    final store = MemoryTokens()..writeGate = gate;
    final s = sessionFor(store, (r) async => loginResponse('A'));
    await s.restore();
    final login = s.login('A', 'password');
    while (store.writes == 0) {
      await Future<void>.delayed(Duration.zero);
    }
    final logout = s.logout();
    gate.complete();
    await Future.wait([login, logout]);
    expect(store.token, null);
    expect(s.user, null);
    expect(s.phase, SessionPhase.signedOut);
  });
  test(
    'storage failure fails closed, delete failure requires retry before login',
    () async {
      final store = MemoryTokens('token-A')..failDelete = true;
      final s = sessionFor(store, (r) async => meResponse('A'));
      await s.restore();
      await s.logout();
      expect(s.phase, SessionPhase.storageError);
      expect(s.authorized, false);
      await s.login('B', 'password');
      expect(store.writes, 0);
      store.failDelete = false;
      await s.restore();
      expect(store.token, null);
      expect(s.phase, SessionPhase.signedOut);
    },
  );
  test(
    'read/write failures do not publish user or fall back to memory',
    () async {
      final store = MemoryTokens()..failRead = true;
      final s = sessionFor(store, (r) async => loginResponse('A'));
      await s.restore();
      expect(s.phase, SessionPhase.storageError);
      store.failRead = false;
      await s.restore();
      store.failWrite = true;
      await s.login('A', 'password');
      expect(s.phase, SessionPhase.storageError);
      expect(s.user, null);
      expect(s.authorized, false);
    },
  );
  test(
    '403 triggers one me, rights change invalidates navigation, no mutation replay',
    () async {
      final store = MemoryTokens('token-A');
      var me = 0, mutation = 0;
      final s = sessionFor(store, (r) async {
        if (r.url.path.endsWith('/me')) {
          return ++me == 1
              ? meResponse('A', role: 'DIRECTOR')
              : meResponse('A');
        }
        mutation++;
        return http.Response('{}', 403);
      });
      await s.restore();
      final revision = s.navigationRevision;
      await expectLater(
        s.request('POST', '/private', body: {}),
        throwsA(isA<ApiFailure>()),
      );
      expect(me, 2);
      expect(mutation, 1);
      expect(s.user!.role, 'NONE');
      expect(s.navigationRevision, greaterThan(revision));
    },
  );
  test(
    'background ignores in-flight request, resume checks me before access',
    () async {
      final pending = Completer<http.Response>();
      var calls = 0;
      final s = sessionFor(MemoryTokens('token-A'), (r) async {
        if (r.url.path.endsWith('/me')) {
          calls++;
          return meResponse('A');
        }
        return pending.future;
      });
      await s.restore();
      final old = s.request('GET', '/private');
      final expectation = expectLater(old, throwsA(isA<ApiFailure>()));
      s.setActive(false);
      expect(s.authorized, false);
      pending.complete(http.Response('{}', 200));
      await expectation;
      s.setActive(true);
      expect(s.authorized, false);
      await Future<void>.delayed(Duration.zero);
      expect(calls, 2);
      expect(s.authorized, true);
    },
  );
  test('must-change-password blocks business requests', () async {
    var calls = 0;
    final s = sessionFor(MemoryTokens('token-A'), (r) async {
      calls++;
      return meResponse('A', change: true);
    });
    await s.restore();
    await expectLater(s.request('GET', '/private'), throwsA(isA<ApiFailure>()));
    expect(calls, 1);
  });
  test('invalid JSON and timeout are typed, no retry', () async {
    final invalid = MockClient((r) async => http.Response('SECRET', 200));
    addTearDown(invalid.close);
    await expectLater(
      ApiClient(invalid, testConfig).send('GET', '/auth/me'),
      throwsA(
        isA<ApiFailure>().having(
          (e) => e.kind,
          'kind',
          ApiErrorKind.invalidResponse,
        ),
      ),
    );
    var calls = 0;
    final slow = MockClient((r) {
      calls++;
      return Completer<http.Response>().future;
    });
    addTearDown(slow.close);
    await expectLater(
      ApiClient(
        slow,
        testConfig,
        timeout: const Duration(milliseconds: 1),
      ).send('POST', '/auth/login'),
      throwsA(
        isA<ApiFailure>().having((e) => e.kind, 'kind', ApiErrorKind.timeout),
      ),
    );
    expect(calls, 1);
  });
}

class _AbortClient extends http.BaseClient {
  _AbortClient(this.arrived);
  final Completer<void> arrived;
  bool aborted = false;
  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async {
    if (request.url.path.endsWith('/me')) {
      return http.StreamedResponse(
        Stream.value(utf8.encode(jsonEncode(userJson('A')))),
        200,
      );
    }
    expect(request, isA<http.Abortable>());
    arrived.complete();
    await (request as http.Abortable).abortTrigger;
    aborted = true;
    throw http.RequestAbortedException(request.url);
  }
}
