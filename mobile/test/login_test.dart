import 'dart:async';
import 'dart:convert';
import 'package:as_connect_mobile/app/app.dart';
import 'package:as_connect_mobile/core/network/api_client.dart';
import 'package:as_connect_mobile/core/session/auth_repository.dart';
import 'package:as_connect_mobile/core/session/session_controller.dart';
import 'package:as_connect_mobile/core/theme/app_theme.dart';
import 'package:as_connect_mobile/features/login/presentation/login_view.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'support/session_fixtures.dart' as f;

Future<void> mount(WidgetTester tester, SessionController session) async {
  await tester.pumpWidget(AsConnectApp(config: f.testConfig, session: session));
  await tester.pumpAndSettle();
}

Future<void> fill(WidgetTester tester) async {
  await tester.enterText(find.byType(TextField).first, ' worker ');
  await tester.enterText(find.byType(TextField).last, '  password  ');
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

  testWidgets(
    'empty fields validate locally, identifier is plain text, password toggle',
    (tester) async {
      var calls = 0;
      final s = f.sessionFor(f.MemoryTokens(), (_) async {
        calls++;
        return f.loginResponse('A');
      });
      await mount(tester, s);
      await tester.tap(find.text('Войти'));
      await tester.pump();
      expect(find.text('Введите логин или email.'), findsOneWidget);
      expect(find.text('Введите пароль.'), findsOneWidget);
      expect(calls, 0);
      expect(
        tester.widget<TextField>(find.byType(TextField).first).keyboardType,
        TextInputType.text,
      );
      expect(
        tester.widget<TextField>(find.byType(TextField).last).obscureText,
        true,
      );
      await tester.tap(find.byTooltip('Показать пароль'));
      await tester.pump();
      expect(
        tester.widget<TextField>(find.byType(TextField).last).obscureText,
        false,
      );
      await tester.enterText(find.byType(TextField).first, 'x' * 255);
      await tester.tap(find.text('Войти'));
      await tester.pump();
      expect(find.text('Не более 254 символов.'), findsOneWidget);
      expect(calls, 0);
    },
  );

  testWidgets(
    'single POST, exact credentials, secure write then me, rights from me',
    (tester) async {
      final login = Completer<http.Response>(), me = Completer<http.Response>();
      final store = f.MemoryTokens();
      final calls = <String>[];
      final s = f.sessionFor(store, (r) {
        calls.add(r.method);
        if (r.method == 'POST') {
          expect(jsonDecode(r.body), {
            'email': 'worker',
            'password': '  password  ',
          });
          return login.future;
        }
        expect(store.token, 'token-A');
        expect(r.headers['authorization'], 'Bearer token-A');
        return me.future;
      });
      await mount(tester, s);
      await fill(tester);
      await tester.tap(find.text('Войти'));
      await tester.pump();
      await s.login('other', 'other');
      expect(calls, ['POST']);
      expect(
        tester.widget<TextField>(find.byType(TextField).first).enabled,
        false,
      );
      expect(find.text('Проверяем данные и доступ…'), findsOneWidget);
      login.complete(f.loginResponse('A'));
      await tester.pump();
      await tester.pump();
      expect(calls, ['POST', 'GET']);
      expect(s.authorized, false);
      me.complete(f.meResponse('A', change: true));
      await tester.pumpAndSettle();
      expect(s.authorized, true);
      expect(s.user!.mustChangePassword, true);
      expect(find.text('Смена пароля'), findsOneWidget);
      expect(find.byType(LoginView), findsNothing);
    },
  );

  for (final reason in ['Invalid credentials', 'Account is disabled']) {
    testWidgets(
      '401 $reason is safe, retains fields and permits explicit retry',
      (tester) async {
        var calls = 0;
        final store = f.MemoryTokens();
        final s = f.sessionFor(store, (_) async {
          calls++;
          return http.Response(jsonEncode({'message': '$reason SECRET'}), 401);
        });
        await mount(tester, s);
        await fill(tester);
        await tester.tap(find.text('Войти'));
        await tester.pumpAndSettle();
        expect(
          find.textContaining('Неверный логин или пароль'),
          findsOneWidget,
        );
        expect(find.textContaining('SECRET'), findsNothing);
        expect(
          tester
              .widget<TextField>(find.byType(TextField).first)
              .controller!
              .text,
          ' worker ',
        );
        expect(
          tester
              .widget<TextField>(find.byType(TextField).last)
              .controller!
              .text,
          '  password  ',
        );
        expect(store.token, null);
        await tester.tap(find.text('Войти'));
        await tester.pumpAndSettle();
        expect(calls, 2);
      },
    );
  }

  for (final code in [400, 403, 404, 409, 429, 503]) {
    testWidgets(
      'login $code shows typed message without response or automatic retry',
      (tester) async {
        var calls = 0;
        final s = f.sessionFor(f.MemoryTokens(), (_) async {
          calls++;
          return http.Response('{"message":"SECRET"}', code);
        });
        await mount(tester, s);
        await fill(tester);
        await tester.tap(find.text('Войти'));
        await tester.pumpAndSettle();
        expect(s.phase, SessionPhase.signedOut);
        expect(find.text(s.failure!.message), findsOneWidget);
        expect(find.textContaining('SECRET'), findsNothing);
        expect(calls, 1);
      },
    );
  }

  for (final offline in [false, true]) {
    testWidgets(
      'transport ${offline ? 'offline' : 'timeout'} permits manual POST only',
      (tester) async {
        var calls = 0;
        final client = MockClient((_) {
          calls++;
          if (offline) throw http.ClientException('SECRET');
          return Completer<http.Response>().future;
        });
        addTearDown(client.close);
        final s = SessionController(
          AuthRepository(
            ApiClient(
              client,
              f.testConfig,
              timeout: const Duration(milliseconds: 100),
            ),
          ),
          f.MemoryTokens(),
        );
        addTearDown(s.dispose);
        await mount(tester, s);
        await fill(tester);
        await tester.tap(find.text('Войти'));
        await tester.pump();
        await tester.pump(const Duration(milliseconds: 200));
        await tester.pumpAndSettle();
        expect(
          s.failure!.kind,
          offline ? ApiErrorKind.network : ApiErrorKind.timeout,
        );
        expect(find.text(s.failure!.message), findsOneWidget);
        expect(calls, 1);
      },
    );
  }

  testWidgets('me failure closes access; retry reads me without another POST', (
    tester,
  ) async {
    var posts = 0, reads = 0;
    final store = f.MemoryTokens();
    final s = f.sessionFor(store, (r) async {
      if (r.method == 'POST') {
        posts++;
        return f.loginResponse('A');
      }
      if (r.url.path == '/api/global-tasks') return http.Response('[]', 200);
      if (r.url.path == '/api/operations/attention') {
        return http.Response(
          '{"items":[],"checkedAt":"2026-11-27T00:00:00Z"}',
          200,
        );
      }
      expect(r.url.path, '/api/auth/me');
      return ++reads == 1 ? http.Response('{}', 503) : f.meResponse('A');
    });
    await mount(tester, s);
    await fill(tester);
    await tester.tap(find.text('Войти'));
    await tester.pumpAndSettle();
    expect(s.authorized, false);
    expect(store.token, 'token-A');
    expect(find.text('Повторить проверку'), findsOneWidget);
    await tester.tap(find.text('Повторить проверку'));
    await tester.pumpAndSettle();
    expect(s.authorized, true);
    expect(posts, 1);
    expect(reads, 2);
  });

  testWidgets(
    'background clears password, late login is discarded, resume never replays',
    (tester) async {
      final pending = Completer<http.Response>();
      var posts = 0;
      final store = f.MemoryTokens();
      final s = f.sessionFor(store, (_) {
        posts++;
        return pending.future;
      });
      await mount(tester, s);
      await fill(tester);
      final password = tester
          .widget<TextField>(find.byType(TextField).last)
          .controller!;
      await tester.tap(find.text('Войти'));
      await tester.pump();
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      expect(password.text, isEmpty);
      await tester.pump();
      pending.complete(f.loginResponse('A'));
      await tester.pump();
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pumpAndSettle();
      expect(s.authorized, false);
      expect(store.token, null);
      expect(posts, 1);
      expect(tester.takeException(), null);
    },
  );

  testWidgets('registration link clears password and Back returns to login', (
    tester,
  ) async {
    final s = f.sessionFor(f.MemoryTokens(), (_) async => f.loginResponse('A'));
    await mount(tester, s);
    await fill(tester);
    await tester.tap(find.text('Зарегистрироваться'));
    await tester.pumpAndSettle();
    expect(find.text('Создать аккаунт'), findsOneWidget);
    await tester.tap(find.byType(BackButton));
    await tester.pumpAndSettle();
    expect(find.byType(LoginView), findsOneWidget);
    expect(
      tester.widget<TextField>(find.byType(TextField).last).controller!.text,
      isEmpty,
    );
  });

  testWidgets('me 401 deletes saved token and never opens protected content', (
    tester,
  ) async {
    final store = f.MemoryTokens();
    final s = f.sessionFor(
      store,
      (r) async =>
          r.method == 'POST' ? f.loginResponse('A') : http.Response('{}', 401),
    );
    await mount(tester, s);
    await fill(tester);
    await tester.tap(find.text('Войти'));
    await tester.pumpAndSettle();
    expect(store.token, null);
    expect(s.user, null);
    expect(s.authorized, false);
    expect(find.byType(LoginView), findsOneWidget);
  });

  testWidgets('disposing form during request ignores late UI work', (
    tester,
  ) async {
    final pending = Completer<http.Response>();
    final s = f.sessionFor(
      f.MemoryTokens(),
      (r) async => r.method == 'POST' ? pending.future : f.meResponse('A'),
    );
    await mount(tester, s);
    await fill(tester);
    await tester.tap(find.text('Войти'));
    await tester.pump();
    await tester.pumpWidget(const SizedBox());
    pending.complete(f.loginResponse('A'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), null);
  });

  for (final width in [320.0, 360.0, 390.0, 430.0, 768.0]) {
    for (final scale in [1.0, 1.3, 2.0]) {
      for (final dark in [false, true]) {
        testWidgets('layout $width $scale dark=$dark with keyboard', (
          tester,
        ) async {
          tester.view.physicalSize = Size(width, 844);
          tester.view.devicePixelRatio = 1;
          addTearDown(tester.view.resetPhysicalSize);
          addTearDown(tester.view.resetDevicePixelRatio);
          addTearDown(tester.view.resetViewInsets);
          final s = f.sessionFor(
            f.MemoryTokens(),
            (_) async => http.Response('{}', 401),
          );
          await s.restore();
          await tester.pumpWidget(
            MaterialApp(
              theme: dark ? AppTheme.dark() : AppTheme.light(),
              home: Builder(
                builder: (context) => MediaQuery(
                  data: MediaQuery.of(context).copyWith(
                    textScaler: TextScaler.linear(scale),
                    disableAnimations: true,
                    boldText: scale == 2,
                  ),
                  child: RepaintBoundary(
                    key: const ValueKey('capture'),
                    child: LoginView(session: s, onRegister: () {}),
                  ),
                ),
              ),
            ),
          );
          await tester.pumpAndSettle();
          Future<void> capture(String state) async {
            if (const bool.fromEnvironment('CAPTURE_S02') &&
                [320.0, 390.0].contains(width)) {
              await expectLater(
                find.byKey(const ValueKey('capture')),
                matchesGoldenFile(
                  '../../outputs/mobile/S02/$state-${width.toInt()}-$scale-${dark ? 'dark' : 'light'}.png',
                ),
              );
            }
          }

          await capture('ready');
          await tester.scrollUntilVisible(
            find.text('Войти'),
            120,
            scrollable: find.byType(Scrollable).first,
          );
          await tester.tap(find.text('Войти'));
          await tester.pumpAndSettle();
          expect(tester.takeException(), null);
          await capture('login');
          tester.view.viewInsets = const FakeViewPadding(bottom: 320);
          await tester.pump();
          await tester.showKeyboard(find.byType(TextField).last);
          await tester.scrollUntilVisible(
            find.text('Войти'),
            120,
            scrollable: find.byType(Scrollable).first,
          );
          await tester.pumpAndSettle();
          expect(tester.takeException(), null);
          await capture('keyboard');
          await tester.pumpWidget(const SizedBox());
        });
      }
    }
  }
}
