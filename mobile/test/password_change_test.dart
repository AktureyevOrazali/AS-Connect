import 'dart:async';
import 'dart:convert';
import 'package:as_connect_mobile/app/app.dart';
import 'package:as_connect_mobile/core/network/api_client.dart';
import 'package:as_connect_mobile/core/session/auth_repository.dart';
import 'package:as_connect_mobile/core/session/session_controller.dart';
import 'package:as_connect_mobile/features/password/password_change_view.dart';
import 'package:as_connect_mobile/shared/widgets/app_root_navigation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'support/session_fixtures.dart' as f;

http.Response changed({
  String id = 'A',
  String token = 'rotated-A',
  bool temporary = false,
}) => http.Response(
  jsonEncode({
    'access_token': token,
    'user': f.userJson(id, change: temporary),
  }),
  201,
);
Future<void> scrollTo(WidgetTester tester, Finder finder) async {
  await tester.scrollUntilVisible(
    finder,
    160,
    scrollable: find.byType(Scrollable).first,
  );
  await tester.ensureVisible(finder);
  await tester.pumpAndSettle();
}

Future<void> fill(WidgetTester tester) async {
  for (var index = 0; index < 3; index++) {
    final field = find.byKey(ValueKey('password-$index'));
    await scrollTo(tester, field);
    await tester.enterText(
      field,
      index == 0 ? ' current password ' : ' new password 12 ',
    );
  }
}

Future<void> send(WidgetTester tester) async {
  await scrollTo(tester, find.text('Сохранить пароль'));
  await tester.tap(find.text('Сохранить пароль'));
  await tester.pumpAndSettle();
}

Future<SessionController> mount(
  WidgetTester tester, {
  Future<http.Response> Function(http.Request)? handler,
  String target = '/settings/password',
  bool temporary = true,
  double width = 390,
  double scale = 1,
  bool dark = false,
  f.MemoryTokens? store,
}) async {
  tester.view.physicalSize = Size(width, 844);
  tester.view.devicePixelRatio = 1;
  tester.platformDispatcher.textScaleFactorTestValue = scale;
  tester.platformDispatcher.platformBrightnessTestValue = dark
      ? Brightness.dark
      : Brightness.light;
  tester.platformDispatcher.accessibilityFeaturesTestValue =
      FakeAccessibilityFeatures(disableAnimations: true, boldText: scale == 2);
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  addTearDown(tester.view.resetViewInsets);
  addTearDown(tester.platformDispatcher.clearAllTestValues);
  final s = f.sessionFor(
    store ?? f.MemoryTokens('token-A'),
    handler ??
        (r) async {
          if (r.url.path.endsWith('/change-password')) return changed();
          return f.meResponse(
            'A',
            change: r.headers['authorization'] == 'Bearer token-A' && temporary,
          );
        },
  );
  await tester.pumpWidget(
    RepaintBoundary(
      key: const ValueKey('capture'),
      child: AsConnectApp(
        config: f.testConfig,
        session: s,
        initialLocation: target,
      ),
    ),
  );
  await tester.pumpAndSettle();
  return s;
}

Future<void> capture(WidgetTester tester, String name) async {
  if (const bool.fromEnvironment('CAPTURE_S04')) {
    await expectLater(
      find.byKey(const ValueKey('capture')),
      matchesGoldenFile('../../outputs/mobile/S04/$name.png'),
    );
  }
}

void main() {
  setUpAll(() async {
    await (FontLoader(
      'Inter',
    )..addFont(rootBundle.load('assets/fonts/InterVariable.ttf'))).load();
    await (FontLoader(
      'MaterialIcons',
    )..addFont(rootBundle.load('fonts/MaterialIcons-Regular.otf'))).load();
  });

  for (final length in [0, 11, 12, 72, 73]) {
    test('new password ASCII length $length respects DTO boundaries', () {
      expect(
        PasswordChangeRules.next('x' * length, 'old'),
        length >= 12 && length <= 72 ? null : isNotNull,
      );
    });
  }
  test(
    'UTF8 and character limits differ, no trimming, equality and confirmation',
    () {
      expect(PasswordChangeRules.next('я' * 36, 'old'), null);
      expect(PasswordChangeRules.next('я' * 37, 'old'), contains('72 байт'));
      expect(PasswordChangeRules.next('😀' * 18, 'old'), null);
      expect(PasswordChangeRules.next('😀' * 19, 'old'), contains('72 байт'));
      expect(
        PasswordChangeRules.next('samepassword', 'samepassword'),
        isNotNull,
      );
      expect(PasswordChangeRules.next(' samepassword ', 'samepassword'), null);
      expect(PasswordChangeRules.current('x' * 72), null);
      expect(PasswordChangeRules.current('я' * 72), null);
      expect(PasswordChangeRules.current('x' * 73), isNotNull);
      expect(PasswordChangeRules.current(''), isNotNull);
      expect(PasswordChangeRules.confirmation('new', 'new '), isNotNull);
    },
  );

  test(
    'single POST exact wire, secure token before me, gates until verified and advances generation',
    () async {
      final pending = Completer<http.Response>();
      final store = f.MemoryTokens('token-A');
      var posts = 0;
      final s = f.sessionFor(store, (r) async {
        if (r.method == 'POST') {
          posts++;
          expect(r.headers['authorization'], 'Bearer token-A');
          expect(jsonDecode(r.body), {
            'currentPassword': ' current ',
            'newPassword': ' new password ',
          });
          return changed();
        }
        if (r.headers['authorization'] == 'Bearer rotated-A') {
          expect(store.token, 'rotated-A');
          return pending.future;
        }
        return f.meResponse('A', change: true);
      });
      await s.restore();
      final generation = s.generation, revision = s.navigationRevision;
      final change = s.changePassword(' current ', ' new password ');
      await s.changePassword('current', 'new');
      await s.revalidate();
      await Future<void>.delayed(Duration.zero);
      expect(posts, 1);
      expect(s.authorized, false);
      expect(s.generation, greaterThan(generation));
      expect(s.navigationRevision, greaterThan(revision));
      await expectLater(
        s.request('GET', '/private'),
        throwsA(isA<ApiFailure>()),
      );
      pending.complete(f.meResponse('A'));
      await change;
      expect(s.authorized, true);
      expect(s.user!.mustChangePassword, false);
      expect(s.passwordChangeState, PasswordChangeState.succeeded);
      await s.changePassword('old', 'new');
      expect(posts, 1);
      s.acknowledgePasswordChange();
      expect(s.passwordChangeState, PasswordChangeState.idle);
    },
  );
  for (final code in [400, 403, 404, 409, 429]) {
    test(
      'known change error $code retains original token and user without replay',
      () async {
        final store = f.MemoryTokens('token-A');
        var posts = 0;
        final s = f.sessionFor(store, (r) async {
          if (r.method == 'GET') return f.meResponse('A', change: true);
          posts++;
          return http.Response('{"message":"SECRET"}', code);
        });
        await s.restore();
        final user = s.user;
        await s.changePassword('old', 'new password 12');
        expect(identical(s.user, user), true);
        expect(store.token, 'token-A');
        expect(store.writes, 0);
        expect(s.passwordChangeState, PasswordChangeState.idle);
        expect(s.authorized, true);
        expect(s.passwordFailure.toString(), isNot(contains('SECRET')));
        expect(posts, 1);
      },
    );
  }
  test('401 uses common logout and clears secure token', () async {
    final store = f.MemoryTokens('token-A');
    final s = f.sessionFor(
      store,
      (r) async =>
          r.method == 'GET' ? f.meResponse('A') : http.Response('{}', 401),
    );
    await s.restore();
    await s.changePassword('old', 'new password 12');
    expect(store.token, null);
    expect(s.user, null);
    expect(s.phase, SessionPhase.signedOut);
  });
  for (final invalid in [
    changed(id: 'B'),
    changed(temporary: true),
    changed(token: 'bad\u0000token'),
    http.Response('{}', 201),
    http.Response('{}', 503),
  ]) {
    test(
      'untrusted response ${invalid.body.length} ${invalid.statusCode} never authorizes or overwrites token',
      () async {
        final store = f.MemoryTokens('token-A');
        final s = f.sessionFor(
          store,
          (r) async => r.method == 'GET' ? f.meResponse('A') : invalid,
        );
        await s.restore();
        await s.changePassword('old', 'new password 12');
        expect(s.authorized, false);
        expect(s.passwordChangeState, PasswordChangeState.uncertain);
        expect(store.token, 'token-A');
        expect(store.writes, 0);
        await expectLater(
          s.request('GET', '/private'),
          throwsA(isA<ApiFailure>()),
        );
      },
    );
  }
  test(
    'timeout is unknown, resume/read retry never repeats mutation',
    () async {
      var posts = 0, reads = 0;
      final client = MockClient((r) async {
        if (r.method == 'GET') {
          reads++;
          return f.meResponse('A');
        }
        posts++;
        return Completer<http.Response>().future;
      });
      addTearDown(client.close);
      final s = SessionController(
        AuthRepository(
          ApiClient(
            client,
            f.testConfig,
            timeout: const Duration(milliseconds: 10),
          ),
        ),
        f.MemoryTokens('token-A'),
      );
      addTearDown(s.dispose);
      await s.restore();
      await s.changePassword('old', 'new password 12');
      expect(s.passwordFailure!.kind, ApiErrorKind.timeout);
      s.setActive(false);
      s.setActive(true);
      await s.restore();
      await s.revalidate();
      await s.changePassword('old', 'new password 12');
      expect(posts, 1);
      expect(reads, 1);
    },
  );
  test(
    'write failure closes access, does not publish new user and requires secure cleanup',
    () async {
      final store = f.MemoryTokens('token-A');
      final s = f.sessionFor(
        store,
        (r) async =>
            r.method == 'GET' ? f.meResponse('A', change: true) : changed(),
      );
      await s.restore();
      store.failWrite = true;
      await s.changePassword('old', 'new password 12');
      expect(s.phase, SessionPhase.storageError);
      expect(s.authorized, false);
      expect(s.user!.mustChangePassword, true);
      expect(store.token, 'token-A');
      store.failWrite = false;
      await s.restore();
      expect(store.token, null);
      expect(s.phase, SessionPhase.signedOut);
    },
  );
  test(
    'me failure after rotation preserves new secure token for GET-only retry',
    () async {
      final store = f.MemoryTokens('token-A');
      var reads = 0, posts = 0;
      final s = f.sessionFor(store, (r) async {
        if (r.method == 'POST') {
          posts++;
          return changed();
        }
        return switch (++reads) {
          1 => f.meResponse('A', change: true),
          2 => http.Response('{}', 503),
          _ => f.meResponse('A'),
        };
      });
      await s.restore();
      await s.changePassword('old', 'new password 12');
      expect(s.phase, SessionPhase.unavailable);
      expect(store.token, 'rotated-A');
      expect(s.authorized, false);
      await s.restore();
      expect(s.authorized, true);
      expect(posts, 1);
      expect(reads, 3);
    },
  );
  for (final fresh in [f.meResponse('B'), f.meResponse('A', change: true)]) {
    test(
      'me after rotation rejects identity/temporary mismatch ${fresh.body.length}',
      () async {
        final s = f.sessionFor(f.MemoryTokens('token-A'), (r) async {
          if (r.method == 'POST') return changed();
          return r.headers['authorization'] == 'Bearer token-A'
              ? f.meResponse('A', change: true)
              : fresh;
        });
        await s.restore();
        await s.changePassword('old', 'new password 12');
        expect(s.authorized, false);
        expect(s.phase, SessionPhase.unavailable);
        expect(s.user!.id, 'A');
      },
    );
  }
  test(
    'background during POST ignores late success and keeps access closed',
    () async {
      final pending = Completer<http.Response>();
      final store = f.MemoryTokens('token-A');
      final s = f.sessionFor(
        store,
        (r) => r.method == 'GET'
            ? Future.value(f.meResponse('A'))
            : pending.future,
      );
      await s.restore();
      final change = s.changePassword('old', 'new password 12');
      s.setActive(false);
      pending.complete(changed());
      await change;
      s.setActive(true);
      expect(s.passwordChangeState, PasswordChangeState.uncertain);
      expect(s.authorized, false);
      expect(store.token, 'token-A');
    },
  );
  test(
    'logout is serialized after token write, late completion cannot revive old account',
    () async {
      final store = f.MemoryTokens('token-A')..writeGate = Completer<void>();
      final s = f.sessionFor(
        store,
        (r) async => r.method == 'POST' ? changed() : f.meResponse('A'),
      );
      await s.restore();
      final change = s.changePassword('old', 'new password 12');
      while (store.writes == 0) {
        await Future<void>.delayed(Duration.zero);
      }
      final logout = s.logout();
      store.writeGate!.complete();
      await Future.wait([change, logout]);
      expect(store.token, null);
      expect(s.user, null);
      expect(s.passwordChangeState, PasswordChangeState.idle);
    },
  );
  test(
    'old authenticated response cannot replace or terminate rotated session',
    () async {
      final pending = Completer<http.Response>();
      final arrived = Completer<void>();
      final s = f.sessionFor(f.MemoryTokens('token-A'), (r) async {
        if (r.url.path.endsWith('/private')) {
          arrived.complete();
          return pending.future;
        }
        if (r.method == 'POST') return changed();
        return f.meResponse('A');
      });
      await s.restore();
      final old = s.request('GET', '/private');
      final expectation = expectLater(old, throwsA(isA<ApiFailure>()));
      await arrived.future;
      await s.changePassword('old', 'new password 12');
      pending.complete(http.Response('{}', 401));
      await expectation;
      expect(s.authorized, true);
      expect(s.passwordChangeState, PasswordChangeState.succeeded);
    },
  );
  test(
    'login old password fails after change, login new password installs current session (fixture)',
    () async {
      var rotated = false;
      final s = f.sessionFor(f.MemoryTokens(), (r) async {
        if (r.url.path.endsWith('/login')) {
          final password = (jsonDecode(r.body) as Map)['password'];
          if (password != (rotated ? 'new password 12' : 'old')) {
            return http.Response('{}', 401);
          }
          return rotated ? changed() : f.loginResponse('A');
        }
        if (r.url.path.endsWith('/change-password')) {
          rotated = true;
          return changed();
        }
        return f.meResponse('A');
      });
      await s.restore();
      await s.login('worker', 'old');
      await s.changePassword('old', 'new password 12');
      await s.logout();
      await s.login('worker', 'old');
      expect(s.authorized, false);
      await s.login('worker', 'new password 12');
      expect(s.authorized, true);
      expect(s.passwordChangeState, PasswordChangeState.idle);
    },
  );

  test(
    'me 401 after rotation deletes newly stored token and clears completion',
    () async {
      final store = f.MemoryTokens('token-A');
      final s = f.sessionFor(store, (r) async {
        if (r.method == 'POST') return changed();
        return r.headers['authorization'] == 'Bearer token-A'
            ? f.meResponse('A', change: true)
            : http.Response('{}', 401);
      });
      await s.restore();
      await s.changePassword('old', 'new password 12');
      expect(store.token, null);
      expect(s.user, null);
      expect(s.passwordChangeState, PasswordChangeState.idle);
    },
  );
  test(
    'late password response cannot log out or overwrite account B',
    () async {
      final pending = Completer<http.Response>();
      final store = f.MemoryTokens('token-A');
      final s = f.sessionFor(store, (r) async {
        if (r.url.path.endsWith('/change-password')) return pending.future;
        if (r.url.path.endsWith('/login')) return f.loginResponse('B');
        return f.meResponse(
          r.headers['authorization'] == 'Bearer token-B' ? 'B' : 'A',
        );
      });
      await s.restore();
      final change = s.changePassword('old', 'new password 12');
      await Future<void>.delayed(Duration.zero);
      await s.logout();
      await s.login('B', 'password');
      pending.complete(http.Response('{}', 401));
      await change;
      expect(s.authorized, true);
      expect(s.user!.id, 'B');
      expect(store.token, 'token-B');
    },
  );
  test(
    'background after secure rotation retries me on resume without another POST',
    () async {
      final pending = Completer<http.Response>();
      final store = f.MemoryTokens('token-A');
      var posts = 0, reads = 0;
      final s = f.sessionFor(store, (r) async {
        if (r.method == 'POST') {
          posts++;
          return changed();
        }
        if (r.headers['authorization'] == 'Bearer token-A') {
          return f.meResponse('A', change: true);
        }
        return ++reads == 1 ? pending.future : f.meResponse('A');
      });
      await s.restore();
      final change = s.changePassword('old', 'new password 12');
      while (reads == 0) {
        await Future<void>.delayed(Duration.zero);
      }
      s.setActive(false);
      s.setActive(true);
      await Future<void>.delayed(Duration.zero);
      pending.complete(f.meResponse('A'));
      await change;
      expect(s.authorized, true);
      expect(store.token, 'rotated-A');
      expect(posts, 1);
    },
  );

  testWidgets('signed out cannot open password form', (tester) async {
    await mount(tester, store: f.MemoryTokens());
    expect(find.text('Вход в AS-Connect'), findsOneWidget);
    expect(find.byType(PasswordChangeView), findsNothing);
  });
  testWidgets(
    'idle form clears secrets on background, resume verifies access without POST',
    (tester) async {
      var posts = 0;
      await mount(
        tester,
        temporary: false,
        handler: (r) async {
          if (r.method == 'POST') posts++;
          return f.meResponse('A');
        },
      );
      await fill(tester);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      await tester.pump();
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pumpAndSettle();
      for (var index = 0; index < 3; index++) {
        await scrollTo(tester, find.byKey(ValueKey('password-$index')));
        expect(
          tester
              .widget<TextFormField>(find.byKey(ValueKey('password-$index')))
              .controller!
              .text,
          isEmpty,
        );
      }
      expect(posts, 0);
    },
  );
  testWidgets(
    'after forced change inaccessible pending target goes to denied',
    (tester) async {
      await mount(tester, target: '/work/finance');
      await fill(tester);
      await send(tester);
      await tester.tap(find.text('Продолжить'));
      await tester.pumpAndSettle();
      expect(find.text('Нет доступа'), findsOneWidget);
    },
  );

  testWidgets(
    'local rules and mismatch do not send POST, optional Back returns to more',
    (tester) async {
      var posts = 0;
      await mount(
        tester,
        temporary: false,
        handler: (r) async {
          if (r.method == 'POST') posts++;
          return f.meResponse('A');
        },
      );
      await send(tester);
      expect(find.text('Введите текущий пароль.'), findsOneWidget);
      await fill(tester);
      await tester.enterText(
        find.byKey(const ValueKey('password-2')),
        'mismatch',
      );
      await send(tester);
      expect(find.text('Новые пароли не совпадают.'), findsOneWidget);
      expect(posts, 0);
      await tester.tap(find.byType(BackButton));
      await tester.pumpAndSettle();
      expect(find.text('Ещё'), findsWidgets);
    },
  );
  testWidgets(
    'known validation error retains fields, visibility toggle and explicit retry',
    (tester) async {
      var posts = 0;
      await mount(
        tester,
        handler: (r) async {
          if (r.method == 'POST') {
            posts++;
            return http.Response('{"message":"SECRET"}', 400);
          }
          return f.meResponse('A', change: true);
        },
      );
      await fill(tester);
      await scrollTo(tester, find.byTooltip('Показать пароль 2'));
      await tester.tap(find.byTooltip('Показать пароль 2'));
      await tester.pumpAndSettle();
      expect(
        tester
            .widget<TextField>(
              find.descendant(
                of: find.byKey(const ValueKey('password-1')),
                matching: find.byType(TextField),
              ),
            )
            .obscureText,
        false,
      );
      await send(tester);
      expect(find.textContaining('проверьте текущий пароль'), findsOneWidget);
      expect(find.textContaining('SECRET'), findsNothing);
      expect(
        tester
            .widget<TextFormField>(find.byKey(const ValueKey('password-0')))
            .controller!
            .text,
        ' current password ',
      );
      expect(
        tester
            .widget<TextField>(
              find.descendant(
                of: find.byKey(const ValueKey('password-1')),
                matching: find.byType(TextField),
              ),
            )
            .obscureText,
        true,
      );
      await capture(tester, 'validation-390');
      await send(tester);
      expect(posts, 2);
    },
  );
  testWidgets(
    'forced change blocks Back/shell, success preserves permitted target and requires acknowledgement',
    (tester) async {
      final store = f.MemoryTokens('token-A');
      final s = await mount(
        tester,
        store: store,
        target: '/work/documents/doc-1',
      );
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(find.text('Смена пароля'), findsOneWidget);
      expect(find.byType(AppRootNavigation), findsNothing);
      await fill(tester);
      await send(tester);
      expect(find.text('Пароль изменён'), findsOneWidget);
      expect(store.token, 'rotated-A');
      expect(find.byType(TextFormField), findsNothing);
      await tester.tap(find.text('Продолжить'));
      await tester.pumpAndSettle();
      expect(
        GoRouterState.of(tester.element(find.byType(Scaffold).last)).uri.path,
        '/work/documents/doc-1',
      );
      expect(s.passwordChangeState, PasswordChangeState.idle);
    },
  );
  testWidgets(
    'busy disables repeats and Back; background clears all secrets and gates resume',
    (tester) async {
      final pending = Completer<http.Response>();
      var posts = 0;
      final s = await mount(
        tester,
        handler: (r) {
          if (r.method == 'GET') {
            return Future.value(f.meResponse('A', change: true));
          }
          posts++;
          return pending.future;
        },
      );
      await fill(tester);
      final fields = [
        for (var i = 0; i < 3; i++)
          tester
              .widget<TextFormField>(find.byKey(ValueKey('password-$i')))
              .controller!,
      ];
      await tester.tap(find.text('Сохранить пароль'));
      await tester.pump();
      await s.changePassword('old', 'new');
      expect(
        tester
            .widget<TextFormField>(find.byKey(const ValueKey('password-0')))
            .enabled,
        false,
      );
      await capture(tester, 'busy-390');
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      expect(fields.every((f) => f.text.isEmpty), true);
      await tester.pump();
      pending.complete(changed());
      await tester.pump();
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pumpAndSettle();
      expect(
        find.textContaining('Результат смены пароля неизвестен'),
        findsOneWidget,
      );
      expect(posts, 1);
      expect(s.authorized, false);
      final router = GoRouter.of(tester.element(find.byType(Scaffold).last));
      router.go('/today');
      await tester.pumpAndSettle();
      expect(
        find.textContaining('Результат смены пароля неизвестен'),
        findsOneWidget,
      );
      await capture(tester, 'uncertain-390');
      await tester.tap(find.text('Войти заново'));
      await tester.pumpAndSettle();
      expect(find.text('Вход в AS-Connect'), findsOneWidget);
    },
  );
  testWidgets(
    'me read retry after change never replays POST, success appears after me only',
    (tester) async {
      var reads = 0, posts = 0;
      await mount(
        tester,
        handler: (r) async {
          if (r.method == 'POST') {
            posts++;
            return changed();
          }
          return switch (++reads) {
            1 => f.meResponse('A', change: true),
            2 => http.Response('{}', 503),
            _ => f.meResponse('A'),
          };
        },
      );
      await fill(tester);
      await send(tester);
      expect(find.text('Пароль изменён'), findsNothing);
      expect(find.text('Повторить проверку'), findsOneWidget);
      await tester.tap(find.text('Повторить проверку'));
      await tester.pumpAndSettle();
      expect(find.text('Пароль изменён'), findsOneWidget);
      expect(posts, 1);
    },
  );
  testWidgets('unmount during POST never updates a disposed view', (
    tester,
  ) async {
    final pending = Completer<http.Response>();
    await mount(
      tester,
      handler: (r) async => r.method == 'POST'
          ? pending.future
          : f.meResponse(
              'A',
              change: r.headers['authorization'] == 'Bearer token-A',
            ),
    );
    await fill(tester);
    await tester.tap(find.text('Сохранить пароль'));
    await tester.pump();
    await tester.pumpWidget(const SizedBox());
    pending.complete(changed());
    await tester.pumpAndSettle();
    expect(tester.takeException(), null);
  });

  for (final width in [320.0, 360.0, 390.0, 430.0, 768.0]) {
    for (final scale in [1.0, 1.3, 2.0]) {
      for (final dark in [false, true]) {
        testWidgets('layout $width $scale dark=$dark form keyboard success', (
          tester,
        ) async {
          await mount(tester, width: width, scale: scale, dark: dark);
          final snapshot = [320.0, 390.0].contains(width);
          final suffix = '${width.toInt()}-$scale-${dark ? 'dark' : 'light'}';
          if (snapshot) await capture(tester, 'form-$suffix');
          tester.view.viewInsets = const FakeViewPadding(bottom: 320);
          await tester.pumpAndSettle();
          await scrollTo(tester, find.text('Сохранить пароль'));
          expect(find.text('Сохранить пароль').hitTestable(), findsOneWidget);
          expect(tester.takeException(), null);
          if (snapshot) await capture(tester, 'keyboard-$suffix');
          tester.view.resetViewInsets();
          await tester.pumpAndSettle();
          await fill(tester);
          await send(tester);
          expect(find.text('Пароль изменён'), findsOneWidget);
          expect(tester.takeException(), null);
          await scrollTo(tester, find.text('Продолжить'));
          if (snapshot) await capture(tester, 'success-$suffix');
          await tester.pumpWidget(const SizedBox());
        });
      }
    }
  }
}
