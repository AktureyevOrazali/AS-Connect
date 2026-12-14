import 'dart:async';
import 'dart:convert';
import 'package:as_connect_mobile/app/app.dart';
import 'package:as_connect_mobile/core/session/session_controller.dart';
import 'package:as_connect_mobile/features/startup/presentation/startup_view.dart';
import 'package:as_connect_mobile/shared/widgets/app_root_navigation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;
import 'support/session_fixtures.dart' as f;

String currentPath(WidgetTester tester) =>
    GoRouterState.of(tester.element(find.byType(Scaffold).last)).uri.path;

Future<void> mount(
  WidgetTester tester,
  SessionController session, {
  String? target,
}) async {
  await tester.pumpWidget(
    AsConnectApp(
      config: f.testConfig,
      session: session,
      initialLocation: target,
    ),
  );
  await tester.pump();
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

  for (final damaged in [
    '',
    'token with space',
    'token\r\nheader',
    'token\u0000',
    'токен',
  ]) {
    test(
      'damaged native token ${damaged.length} chars is cleared without transport or loop',
      () async {
        final store = f.MemoryTokens(damaged);
        var calls = 0;
        final session = f.sessionFor(store, (_) async {
          calls++;
          return f.meResponse('A');
        });
        await session.restore();
        expect(session.phase, SessionPhase.signedOut);
        expect(store.token, isNull);
        expect(store.deletes, 1);
        await session.restore();
        expect(calls, 0);
        expect(store.deletes, 1);
      },
    );
  }
  test(
    'failed damaged-token deletion stays closed until explicit successful delete',
    () async {
      final store = f.MemoryTokens('bad token')..failDelete = true;
      var calls = 0;
      final session = f.sessionFor(store, (_) async {
        calls++;
        return f.meResponse('A');
      });
      await session.restore();
      expect(session.phase, SessionPhase.storageError);
      await session.login('new', 'password');
      expect(session.authorized, false);
      expect(calls, 0);
      store.failDelete = false;
      await session.restore();
      expect(session.phase, SessionPhase.signedOut);
      expect(store.token, isNull);
    },
  );

  testWidgets('first launch reaches login with no me and no fake data', (
    tester,
  ) async {
    var calls = 0;
    final session = f.sessionFor(f.MemoryTokens(), (_) async {
      calls++;
      return f.meResponse('A');
    });
    await mount(tester, session);
    await tester.pumpAndSettle();
    expect(currentPath(tester), '/login');
    expect(calls, 0);
    expect(find.byType(AppRootNavigation), findsNothing);
  });
  testWidgets(
    'startup gates shell and allowed target until real-shaped me resolves',
    (tester) async {
      final pending = Completer<http.Response>();
      final session = f.sessionFor(
        f.MemoryTokens('token-A'),
        (_) => pending.future,
      );
      await mount(tester, session, target: '/work/documents/doc-1');
      await tester.pump(const Duration(milliseconds: 400));
      expect(currentPath(tester), '/boot');
      expect(find.text('Проверка сеанса'), findsOneWidget);
      expect(find.byType(AppRootNavigation), findsNothing);
      expect(find.textContaining('Страница S20'), findsNothing);
      pending.complete(f.meResponse('A'));
      await tester.pumpAndSettle();
      expect(currentPath(tester), '/work/documents/doc-1');
      expect(find.byType(StartupView), findsNothing);
    },
  );
  for (final reason in ['expired', 'disabled', 'deleted']) {
    testWidgets(
      '$reason server 401 clears session and keeps allowed login intent',
      (tester) async {
        final store = f.MemoryTokens('old-token');
        final session = f.sessionFor(
          store,
          (r) async => r.url.path.endsWith('/login')
              ? f.loginResponse('A')
              : r.headers['authorization'] == 'Bearer token-A'
              ? f.meResponse('A')
              : http.Response(jsonEncode({'message': 'SECRET-$reason'}), 401),
        );
        await mount(tester, session, target: '/work/documents/doc-1');
        await tester.pumpAndSettle();
        expect(currentPath(tester), '/login');
        expect(store.token, isNull);
        expect(find.textContaining('SECRET'), findsNothing);
        await session.login('fixture-a', 'fixture-password');
        await tester.pumpAndSettle();
        expect(currentPath(tester), '/work/documents/doc-1');
      },
    );
  }
  testWidgets(
    'offline read retry is single flight; target survives and token remains',
    (tester) async {
      final store = f.MemoryTokens('token-A');
      var calls = 0;
      final pending = Completer<http.Response>();
      final session = f.sessionFor(store, (_) async {
        calls++;
        if (calls == 1) throw http.ClientException('SECRET');
        return pending.future;
      });
      await mount(tester, session, target: '/work/documents/doc-1');
      await tester.pumpAndSettle();
      expect(find.text('Нет подключения'), findsOneWidget);
      expect(store.token, 'token-A');
      expect(find.byType(AppRootNavigation), findsNothing);
      await tester.tap(find.text('Повторить проверку'));
      await tester.pump();
      expect(calls, 2);
      expect(find.text('Повторить проверку'), findsNothing);
      pending.complete(f.meResponse('A'));
      await tester.pumpAndSettle();
      expect(currentPath(tester), '/work/documents/doc-1');
      expect(store.deletes, 0);
    },
  );
  testWidgets(
    'updated permissions deny pending target; background response stays hidden',
    (tester) async {
      final pending = Completer<http.Response>();
      var calls = 0;
      final session = f.sessionFor(f.MemoryTokens('token-A'), (_) {
        calls++;
        return calls == 1 ? pending.future : Future.value(f.meResponse('A'));
      });
      await mount(tester, session, target: '/work/management/users');
      await tester.pump(const Duration(milliseconds: 100));
      session.setActive(false);
      pending.complete(f.meResponse('A', role: 'DIRECTOR'));
      await tester.pumpAndSettle();
      expect(find.byType(StartupView), findsNothing);
      expect(session.authorized, false);
      session.setActive(true);
      await tester.pumpAndSettle();
      expect(currentPath(tester), '/denied');
      expect(calls, 2);
    },
  );
  testWidgets('unmount during checking detaches view listeners safely', (
    tester,
  ) async {
    final pending = Completer<http.Response>();
    final session = f.sessionFor(
      f.MemoryTokens('token-A'),
      (_) => pending.future,
    );
    await mount(tester, session);
    await tester.pumpWidget(const SizedBox());
    // Injected controller is externally owned. Only the widget is unmounted here;
    // controller-generation disposal is covered independently by A06.
    pending.complete(f.meResponse('A'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });

  for (final state in [
    'loading',
    'offline',
    'forbidden',
    'notFound',
    'conflict',
    'server',
    'storage',
  ]) {
    for (final width in [320, 390]) {
      for (final scale in [1.0, 1.3, 2.0]) {
        for (final brightness in Brightness.values) {
          testWidgets('startup $state $width $scale ${brightness.name}', (
            tester,
          ) async {
            tester.view.physicalSize = Size(width.toDouble(), 844);
            tester.view.devicePixelRatio = 1;
            tester.platformDispatcher.textScaleFactorTestValue = scale;
            tester.platformDispatcher.platformBrightnessTestValue = brightness;
            tester.platformDispatcher.accessibilityFeaturesTestValue =
                const FakeAccessibilityFeatures(disableAnimations: true);
            addTearDown(tester.view.resetPhysicalSize);
            addTearDown(tester.view.resetDevicePixelRatio);
            addTearDown(tester.platformDispatcher.clearAllTestValues);
            final store = f.MemoryTokens('token-A')
              ..failRead = state == 'storage';
            final pending = Completer<http.Response>();
            final session = f.sessionFor(store, (_) async {
              if (state == 'loading') return pending.future;
              if (state == 'offline') throw http.ClientException('SECRET');
              return http.Response('{}', switch (state) {
                'forbidden' => 403,
                'notFound' => 404,
                'conflict' => 409,
                _ => 503,
              });
            });
            await tester.pumpWidget(
              RepaintBoundary(
                key: const ValueKey('capture'),
                child: AsConnectApp(config: f.testConfig, session: session),
              ),
            );
            await tester.pumpAndSettle();
            expect(find.byType(StartupView), findsOneWidget);
            expect(find.byType(AppRootNavigation), findsNothing);
            expect(tester.takeException(), isNull);
            if (const bool.fromEnvironment('CAPTURE_S01')) {
              await expectLater(
                find.byKey(const ValueKey('capture')),
                matchesGoldenFile(
                  '../../outputs/mobile/S01/$state-$width-$scale-${brightness.name}.png',
                ),
              );
            }
            if (state != 'loading') {
              await tester.ensureVisible(find.text('Выйти на этом устройстве'));
              expect(tester.takeException(), isNull);
            }
            await tester.pumpWidget(const SizedBox());
            if (state == 'loading') {
              pending.complete(f.meResponse('A'));
              await tester.pump();
            }
          });
        }
      }
    }
  }
}
