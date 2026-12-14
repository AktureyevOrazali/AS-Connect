import 'package:as_connect_mobile/shared/widgets/app_root_navigation.dart';
import 'dart:io';
import 'dart:convert';
import 'package:as_connect_mobile/app/app.dart';
import 'package:as_connect_mobile/app/route_policy.dart';
import 'package:as_connect_mobile/core/session/auth_repository.dart';
import 'package:as_connect_mobile/core/session/session_controller.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;
import 'support/session_fixtures.dart' as f;

GoRouter router(WidgetTester tester) =>
    GoRouter.of(tester.element(find.byType(Scaffold).last));
StatefulNavigationShell shell(WidgetTester tester) => tester
    .widget<StatefulNavigationShell>(find.byType(StatefulNavigationShell));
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
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(() async {
    final sdk =
        Platform.environment['FLUTTER_ROOT'] ??
        'C:/Users/Admin/.puro/envs/stable/flutter';
    final icons = await File(
      '$sdk/bin/cache/artifacts/material_fonts/MaterialIcons-Regular.otf',
    ).readAsBytes();
    await (FontLoader(
      'MaterialIcons',
    )..addFont(Future.value(ByteData.sublistView(icons)))).load();
    final bytes = await File('assets/fonts/InterVariable.ttf').readAsBytes();
    await (FontLoader(
      'Inter',
    )..addFont(Future.value(ByteData.sublistView(bytes)))).load();
  });
  test('all PAGE_INDEX routes registered including both editor intents', () {
    final text = File(
      '../docs/mobile-app-plan/PAGE_INDEX.md',
    ).readAsLinesSync();
    final expected = <String>{};
    for (final row in text.where((r) => r.startsWith('| [P'))) {
      expected.addAll(row.split('|')[3].trim().split(';').map((s) => s.trim()));
    }
    expect(appRoutes.map((r) => r.path).toSet(), expected);
    expect(routeFor('/chats/news/new')!.page, 30);
    expect(routeFor('/chats/new')!.page, 27);
    expect(routeFor('/work/people/new')!.page, 47);
  });
  test(
    'observed server href whitelist rejects external, encoded and injected targets',
    () {
      final cases = {
        '/service-docs?scope=all&document=doc-1': '/work/documents/doc-1',
        '/tasks?task=task-1': '/work/tasks/task-1',
        '/advance-ledger?document=doc-1': '/work/advances/doc-1/report',
        '/my-advance-reports?document=doc-1': '/work/advances/doc-1/report',
        '/attendance-review?month=2026-11&person=p1&date=2026-11-26':
            '/work/time/people/p1/days/2026-11-26',
      };
      for (final entry in cases.entries) {
        expect(mobileTargetForServerHref(entry.key), entry.value);
      }
      for (final value in [
        'https://evil/tasks?task=x',
        '//evil/tasks?task=x',
        'javascript:alert(1)',
        '/tasks?task=x&task=y',
        '/tasks?task=x&redirect=https://evil',
        '/tasks?task=%2fsecret',
        '/tasks?task=..',
        '/tasks?task=x#frag',
        '/tasks?task=x\\evil',
        '/unknown',
        '/tasks',
        '/service-docs?scope=secret&document=x',
      ]) {
        expect(mobileTargetForServerHref(value), null, reason: value);
      }
    },
  );
  test('eight roles use actual permissions, unknown role fails closed', () {
    final permissions =
        jsonDecode(
              File('../outputs/mobile/A01/permissions.json').readAsStringSync(),
            )
            as Map<String, dynamic>;
    for (final role in [
      'NONE',
      'ADMIN',
      'MANAGER',
      'BRANCH_DIRECTOR',
      'HR',
      'ACCOUNTING',
      'DEPUTY',
      'DIRECTOR',
    ]) {
      final actualPermissions = (permissions[role] as List).cast<String>();
      final user = SessionUser.parse(
        f.userJson('a', role: role, permissions: actualPermissions),
      );
      expect(routeFor('/work/tasks')!.allows(user), true);
      expect(
        routeFor('/work/management/users')!.allows(user),
        role == 'DIRECTOR',
      );
      expect(
        routeFor('/work/management/routes')!.allows(user),
        role == 'DIRECTOR',
      );
      expect(
        routeFor('/work/management/delegations')!.allows(user),
        role != 'NONE',
      );
      expect(
        routeFor('/work/finance')!.allows(user),
        actualPermissions.contains('finance:read'),
      );
      expect(
        routeFor('/work/people')!.allows(user),
        actualPermissions.contains('people:read'),
      );
      expect(
        routeFor('/work/time')!.allows(user),
        actualPermissions.contains('timesheet:read'),
      );
    }
    final unknown = SessionUser.parse(
      f.userJson('a', role: 'FUTURE', permissions: ['finance:read']),
    );
    expect(routeFor('/work/finance')!.allows(unknown), false);
  });
  testWidgets(
    'login returns only to permitted object and external back has safe fallback',
    (tester) async {
      final s = f.sessionFor(
        f.MemoryTokens(),
        (r) async => r.url.path.endsWith('/login')
            ? f.loginResponse('A')
            : f.meResponse('A'),
      );
      await mount(tester, s, target: '/work/documents/doc-1');
      expect(find.text('Вход в AS-Connect'), findsOneWidget);
      await tester.enterText(find.byType(TextField).first, 'worker');
      await tester.enterText(find.byType(TextField).last, 'password');
      await tester.tap(find.text('Войти'));
      await tester.pumpAndSettle();
      expect(
        GoRouterState.of(tester.element(find.byType(Scaffold).last)).uri.path,
        '/work/documents/doc-1',
      );
      expect(find.byType(AppRootNavigation), findsNothing);
      await tester.tap(find.byType(BackButton));
      await tester.pumpAndSettle();
      expect(
        GoRouterState.of(tester.element(find.byType(Scaffold).last)).uri.path,
        '/work',
      );
      expect(find.byType(AppRootNavigation), findsOneWidget);
    },
  );
  testWidgets(
    'denied pending target and query cannot bypass permission guard',
    (tester) async {
      final s = f.sessionFor(
        f.MemoryTokens(),
        (r) async => r.url.path.endsWith('/login')
            ? f.loginResponse('A')
            : f.meResponse('A'),
      );
      await mount(tester, s, target: '/work/finance');
      await s.login('a', 'password');
      await tester.pumpAndSettle();
      expect(find.text('Нет доступа'), findsOneWidget);
      router(tester).go('/work/finance?bypass=1');
      await tester.pumpAndSettle();
      expect(
        find.text('Неизвестный или небезопасный маршрут.'),
        findsOneWidget,
      );
    },
  );
  testWidgets(
    'four branch stacks and scroll survive tab switches; logout resets all',
    (tester) async {
      final s = f.sessionFor(
        f.MemoryTokens('token-A'),
        (r) async => r.url.path.endsWith('/login')
            ? f.loginResponse('B')
            : r.headers['authorization'] == 'Bearer token-B'
            ? f.meResponse('B')
            : f.meResponse(
                'A',
                role: 'DIRECTOR',
                permissions:
                    (jsonDecode(
                              File(
                                '../outputs/mobile/A01/permissions.json',
                              ).readAsStringSync(),
                            )['DIRECTOR']
                            as List)
                        .cast<String>(),
              ),
      );
      await mount(tester, s);
      final paths = [
        '/attention',
        '/work/tasks/task1',
        '/chats/chat1',
        '/profile',
      ];
      for (var i = 0; i < 4; i++) {
        shell(tester).goBranch(i);
        await tester.pumpAndSettle();
        router(tester).push(paths[i]);
        await tester.pumpAndSettle();
      }
      for (var i = 0; i < 4; i++) {
        shell(tester).goBranch(i);
        await tester.pumpAndSettle();
        expect(
          GoRouterState.of(tester.element(find.byType(Scaffold).last)).uri.path,
          paths[i],
        );
        expect(find.byType(AppRootNavigation), findsNothing);
        router(tester).pop();
        await tester.pumpAndSettle();
      }
      shell(tester).goBranch(1);
      await tester.pumpAndSettle();
      final scroll = tester.state<ScrollableState>(
        find.byType(Scrollable).last,
      );
      scroll.position.jumpTo(160);
      await tester.pumpAndSettle();
      shell(tester).goBranch(2);
      await tester.pumpAndSettle();
      shell(tester).goBranch(1);
      await tester.pumpAndSettle();
      expect(
        tester
            .state<ScrollableState>(find.byType(Scrollable).last)
            .position
            .pixels,
        160,
      );
      await s.logout();
      await tester.pumpAndSettle();
      expect(find.byType(AppRootNavigation), findsNothing);
      await s.login('b', 'password');
      await tester.pumpAndSettle();
      expect(
        GoRouterState.of(tester.element(find.byType(Scaffold).last)).uri.path,
        '/today',
      );
      expect(router(tester).canPop(), false);
      shell(tester).goBranch(2);
      await tester.pumpAndSettle();
      expect(
        GoRouterState.of(tester.element(find.byType(Scaffold).last)).uri.path,
        '/chats',
      );
    },
  );
  testWidgets('role downgrade closes protected page with explanation', (
    tester,
  ) async {
    var privileged = true;
    final s = f.sessionFor(
      f.MemoryTokens('token-A'),
      (r) async => f.meResponse(
        'A',
        role: privileged ? 'DIRECTOR' : 'NONE',
        permissions: privileged ? ['finance:read'] : [],
      ),
    );
    await mount(tester, s, target: '/work/finance');
    expect(find.text('Финансовый обзор'), findsOneWidget);
    privileged = false;
    await s.revalidate();
    await tester.pumpAndSettle();
    expect(find.text('Нет доступа'), findsOneWidget);
    expect(find.text('Финансовый обзор'), findsNothing);
  });
  testWidgets('temporary password cannot escape into shell', (tester) async {
    final s = f.sessionFor(
      f.MemoryTokens('token-A'),
      (r) async => f.meResponse('A', change: true),
    );
    await mount(tester, s, target: '/work/tasks/task1');
    expect(
      GoRouterState.of(tester.element(find.byType(Scaffold).last)).uri.path,
      '/settings/password',
    );
    router(tester).go('/today');
    await tester.pumpAndSettle();
    expect(
      GoRouterState.of(tester.element(find.byType(Scaffold).last)).uri.path,
      '/settings/password',
    );
    expect(find.byType(AppRootNavigation), findsNothing);
  });
  testWidgets(
    'failed login and unavailable me show safe error and explicit retry',
    (tester) async {
      final store = f.MemoryTokens();
      var offline = false;
      final s = f.sessionFor(store, (r) async {
        if (r.url.path.endsWith('/login')) {
          return http.Response('{"message":"SECRET"}', 401);
        }
        if (offline) throw http.ClientException('SECRET');
        return f.meResponse('A');
      });
      await mount(tester, s);
      await s.login('a', 'wrong');
      await tester.pumpAndSettle();
      expect(find.textContaining('Неверный логин или пароль'), findsOneWidget);
      store.token = 'token-A';
      offline = true;
      await s.restore();
      await tester.pumpAndSettle();
      expect(find.text('Повторить проверку'), findsOneWidget);
      expect(store.token, 'token-A');
      offline = false;
      await tester.tap(find.text('Повторить проверку'));
      await tester.pumpAndSettle();
      expect(find.byType(AppRootNavigation), findsOneWidget);
    },
  );
  for (final width in [320, 390]) {
    for (final scale in [1.0, 1.3, 2.0]) {
      for (final brightness in Brightness.values) {
        testWidgets('session layout $width $scale ${brightness.name}', (
          tester,
        ) async {
          tester.view.physicalSize = Size(width.toDouble(), 844);
          tester.view.devicePixelRatio = 1;
          tester.platformDispatcher.textScaleFactorTestValue = scale;
          tester.platformDispatcher.platformBrightnessTestValue = brightness;
          addTearDown(tester.view.resetPhysicalSize);
          addTearDown(tester.view.resetDevicePixelRatio);
          addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
          addTearDown(
            tester.platformDispatcher.clearPlatformBrightnessTestValue,
          );
          final s = f.sessionFor(
            f.MemoryTokens(),
            (r) async => r.url.path.endsWith('/login')
                ? f.loginResponse('A')
                : f.meResponse('A'),
          );
          await tester.pumpWidget(
            RepaintBoundary(
              key: const ValueKey('capture'),
              child: AsConnectApp(config: f.testConfig, session: s),
            ),
          );
          await tester.pumpAndSettle();
          expect(tester.takeException(), null);
          if (const bool.fromEnvironment('CAPTURE_A06')) {
            await expectLater(
              find.byKey(const ValueKey('capture')),
              matchesGoldenFile(
                '../../outputs/mobile/A06/login-$width-$scale-${brightness.name}.png',
              ),
            );
          }
          await s.login('a', 'password');
          await tester.pumpAndSettle();
          expect(find.byType(AppRootNavigation), findsOneWidget);
          expect(tester.takeException(), null);
          if (const bool.fromEnvironment('CAPTURE_A06')) {
            await expectLater(
              find.byKey(const ValueKey('capture')),
              matchesGoldenFile(
                '../../outputs/mobile/A06/shell-$width-$scale-${brightness.name}.png',
              ),
            );
          }
          await tester.pumpWidget(const SizedBox());
        });
      }
    }
  }
}
