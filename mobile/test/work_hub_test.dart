import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:as_connect_mobile/app/app.dart';
import 'package:as_connect_mobile/app/route_policy.dart';
import 'package:as_connect_mobile/app/session_navigation.dart';
import 'package:as_connect_mobile/core/session/auth_repository.dart';
import 'package:as_connect_mobile/core/session/session_controller.dart';
import 'package:as_connect_mobile/core/theme/app_theme.dart';
import 'package:as_connect_mobile/features/work_hub/work_hub_controller.dart';
import 'package:as_connect_mobile/features/work_hub/work_hub_view.dart';
import 'package:as_connect_mobile/shared/widgets/app_root_navigation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;
import 'support/session_fixtures.dart' as f;

final permissions =
    jsonDecode(
          File('../outputs/mobile/A01/permissions.json').readAsStringSync(),
        )
        as Map<String, dynamic>;
List<String> grants(String role) => (permissions[role] as List).cast<String>();
SessionUser user(String role, {List<String>? access}) => SessionUser.parse(
  f.userJson('A', role: role, permissions: access ?? grants(role)),
);
String path(WidgetTester tester) =>
    GoRouterState.of(tester.element(find.byType(Scaffold).last)).uri.path;
GoRouter router(WidgetTester tester) =>
    GoRouter.of(tester.element(find.byType(Scaffold).last));
Future<void> scrollTo(WidgetTester tester, Finder finder) async {
  await tester.scrollUntilVisible(
    finder,
    200,
    scrollable: find.byType(Scrollable).first,
  );
  await tester.ensureVisible(finder);
  await tester.pumpAndSettle();
}

Future<void> mount(
  WidgetTester tester,
  SessionController session, {
  double width = 390,
  double scale = 1,
  bool dark = false,
  String target = '/work',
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
  addTearDown(tester.platformDispatcher.clearAllTestValues);
  await tester.pumpWidget(
    RepaintBoundary(
      key: const ValueKey('capture'),
      child: AsConnectApp(
        config: f.testConfig,
        session: session,
        initialLocation: target,
      ),
    ),
  );
  await tester.pumpAndSettle();
}

SessionController session({
  String role = 'DIRECTOR',
  Future<http.Response> Function(http.Request)? handler,
  f.MemoryTokens? store,
}) => f.sessionFor(
  store ?? f.MemoryTokens('token-A'),
  handler ??
      (_) async => f.meResponse('A', role: role, permissions: grants(role)),
);
Future<void> capture(WidgetTester tester, String name) async {
  if (const bool.fromEnvironment('CAPTURE_S08')) {
    await expectLater(
      find.byKey(const ValueKey('capture')),
      matchesGoldenFile('../../outputs/mobile/S08/$name.png'),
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
  const counts = {
    'NONE': 5,
    'ADMIN': 5,
    'HR': 11,
    'ACCOUNTING': 10,
    'MANAGER': 15,
    'BRANCH_DIRECTOR': 15,
    'DEPUTY': 16,
    'DIRECTOR': 17,
  };
  for (final role in counts.keys) {
    test(
      'catalog $role uses verified grants, no empty groups, direct guards and work branch agree',
      () async {
        final s = session(role: role);
        await s.restore();
        final model = WorkHubController(s);
        addTearDown(model.dispose);
        expect(model.entries.length, counts[role]);
        expect(
          model.entries.map((entry) => entry.path).toSet().length,
          counts[role],
        );
        expect(model.primary.map((entry) => entry.title), [
          'Документы',
          'Задачи',
        ]);
        expect(model.groups.every((group) => group.entries.isNotEmpty), true);
        for (final entry in model.entries) {
          expect(routeFor(entry.path)!.allows(s.user!), true);
          expect(routeFor(entry.path)!.tab, 1);
          expect(entry.path, isNot(contains('/management')));
          expect(entry.path, isNot(contains('/directories')));
        }
        final visible = model.entries.map((entry) => entry.path).toSet();
        expect(
          visible.contains('/work/finance'),
          ['ACCOUNTING', 'DIRECTOR', 'DEPUTY'].contains(role),
        );
        expect(
          visible.contains('/work/time'),
          [
            'HR',
            'MANAGER',
            'BRANCH_DIRECTOR',
            'DIRECTOR',
            'DEPUTY',
          ].contains(role),
        );
        expect(
          visible.contains('/work/vacations'),
          ['HR', 'MANAGER', 'BRANCH_DIRECTOR', 'DIRECTOR'].contains(role),
        );
      },
    );
  }
  test(
    'ADMIN is not a business superuser, NONE without personId keeps personal sections',
    () {
      expect(
        workEntriesFor(user('ADMIN')).map((e) => e.path),
        workEntriesFor(user('NONE')).map((e) => e.path),
      );
      expect(user('NONE').personId, null);
      expect(
        workEntriesFor(user('NONE')).any((e) => e.path == '/calendar'),
        true,
      );
      expect(
        workEntriesFor(
          user('NONE', access: const []),
        ).map((e) => e.path).toSet(),
        {'/work/tasks', '/calendar'},
      );
      expect(
        workEntriesFor(
          SessionUser.parse(
            f.userJson('A', role: 'FUTURE', permissions: grants('DIRECTOR')),
          ),
        ),
        isEmpty,
      );
    },
  );
  test('section guards do not trust role name without matching grants', () {
    final noGrants = user('DIRECTOR', access: const []);
    for (final route in [
      '/work/documents',
      '/work/my-advances',
      '/work/trip-calendar',
      '/work/vacations',
      '/work/finance',
      '/work/time',
      '/work/people',
    ]) {
      expect(routeFor(route)!.allows(noGrants), false, reason: route);
    }
  });
  test(
    'recent is deduplicated and capped, rejects forged/external/unavailable paths',
    () async {
      final s = session(role: 'NONE');
      await s.restore();
      final model = WorkHubController(s);
      addTearDown(model.dispose);
      final visited = <String>[];
      Future<void> navigate(String path) async {
        visited.add(path);
      }

      for (final path in [
        '/work/tasks',
        '/calendar',
        '/work/documents',
        '/work/my-advances',
        '/calendar',
      ]) {
        await model.open(path, navigate);
      }
      expect(model.recent.map((e) => e.path), [
        '/calendar',
        '/work/my-advances',
        '/work/documents',
      ]);
      for (final path in [
        'https://evil.invalid',
        '/work/finance',
        '/work/management/users',
        '/work/documents/new',
        '/work/tasks?redirect=x',
      ]) {
        await model.open(path, navigate);
      }
      expect(visited.length, 5);
    },
  );
  test(
    'double tap is single navigation, dispose detaches pending completion',
    () async {
      final s = session();
      await s.restore();
      final model = WorkHubController(s);
      final pending = Completer<void>();
      var calls = 0;
      final opening = model.open('/work/tasks', (_) {
        calls++;
        return pending.future;
      });
      await model.open('/work/documents', (_) async {
        calls++;
      });
      expect(calls, 1);
      model.dispose();
      pending.complete();
      await opening;
    },
  );
  test(
    'history/scroll retained through same-user checks, cleared on rights change and logout',
    () async {
      var role = 'DIRECTOR';
      final s = session(
        handler: (_) async =>
            f.meResponse('A', role: role, permissions: grants(role)),
      );
      await s.restore();
      final model = WorkHubController(s);
      addTearDown(model.dispose);
      await model.open('/work/finance', (_) async {});
      model.scrollOffset = 180;
      await s.revalidate();
      expect(model.recent.single.path, '/work/finance');
      expect(model.scrollOffset, 180);
      role = 'NONE';
      await s.revalidate();
      expect(model.recent, isEmpty);
      expect(model.scrollOffset, 0);
      await model.open('/calendar', (_) async {});
      await s.logout();
      expect(model.recent, isEmpty);
      expect(model.entries, isEmpty);
    },
  );

  for (final role in [
    'NONE',
    'HR',
    'ACCOUNTING',
    'MANAGER',
    'DIRECTOR',
    'ADMIN',
  ]) {
    testWidgets('$role renders only allowed groups with four unchanged roots', (
      tester,
    ) async {
      await mount(tester, session(role: role));
      expect(find.text('Работа'), findsWidgets);
      expect(find.byType(AppRootNavigation), findsOneWidget);
      expect(find.textContaining('Страница S08'), findsNothing);
      expect(find.text('Документы'), findsOneWidget);
      expect(find.text('Задачи'), findsOneWidget);
      expect(find.text('Журнал действий'), findsNothing);
      if (['NONE', 'ADMIN'].contains(role)) {
        expect(find.text('Рабочее время'), findsNothing);
        expect(find.text('Сотрудники'), findsNothing);
        expect(find.text('Аналитика'), findsNothing);
      }
      await capture(tester, 'role-$role-390');
    });
  }
  testWidgets(
    'primary and calendar open inside work stack, Back restores catalog then Today',
    (tester) async {
      await mount(tester, session(role: 'NONE'));
      for (final entry in ['/work/documents', '/work/tasks', '/calendar']) {
        final target = find.byKey(ValueKey('work:$entry')).first;
        await scrollTo(tester, target);
        await tester.tap(target);
        await tester.pumpAndSettle();
        expect(path(tester), entry);
        expect(
          tester
              .widget<StatefulNavigationShell>(
                find.byType(StatefulNavigationShell),
              )
              .currentIndex,
          1,
        );
        expect(find.byType(AppRootNavigation), findsNothing);
        await tester.binding.handlePopRoute();
        await tester.pumpAndSettle();
        expect(path(tester), '/work');
        expect(find.byType(AppRootNavigation), findsOneWidget);
      }
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(path(tester), '/today');
    },
  );
  testWidgets(
    'scroll, recent selections and detail stack survive tab switches',
    (tester) async {
      await mount(tester, session());
      await scrollTo(
        tester,
        find.byKey(const ValueKey('work:/work/reports/spending')),
      );
      final before = tester
          .state<ScrollableState>(find.byType(Scrollable).first)
          .position
          .pixels;
      await tester.tap(
        find.byKey(const ValueKey('work:/work/reports/spending')),
      );
      await tester.pumpAndSettle();
      final shell = tester.widget<StatefulNavigationShell>(
        find.byType(StatefulNavigationShell),
      );
      shell.goBranch(2);
      await tester.pumpAndSettle();
      shell.goBranch(1);
      await tester.pumpAndSettle();
      expect(path(tester), '/work/reports/spending');
      await tester.tap(find.byType(BackButton));
      await tester.pumpAndSettle();
      expect(
        tester
            .state<ScrollableState>(find.byType(Scrollable).first)
            .position
            .pixels,
        before,
      );
      await scrollTo(tester, find.text('Недавно открывали'));
      expect(find.text('Недавно открывали'), findsOneWidget);
    },
  );
  testWidgets(
    'same-user background/GET me restores scroll and recent, no module reads',
    (tester) async {
      var reads = 0;
      final observedPaths = <String>[];
      final s = session(
        handler: (r) async {
          reads++;
          observedPaths.add(r.url.path);
          return f.meResponse(
            'A',
            role: 'DIRECTOR',
            permissions: grants('DIRECTOR'),
          );
        },
      );
      await mount(tester, s);
      await scrollTo(tester, find.byKey(const ValueKey('work:/work/finance')));
      await tester.tap(find.byKey(const ValueKey('work:/work/finance')));
      await tester.pumpAndSettle();
      await tester.tap(find.byType(BackButton));
      await tester.pumpAndSettle();
      final before = tester
          .state<ScrollableState>(find.byType(Scrollable).first)
          .position
          .pixels;
      final memory = tester
          .widget<WorkHubView>(find.byType(WorkHubView))
          .controller;
      expect(memory.scrollOffset, before);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      await tester.pump();
      expect(memory.scrollOffset, before, reason: 'memory after background');
      expect(find.byType(WorkHubView), findsNothing);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pumpAndSettle();
      expect(
        s.phase,
        SessionPhase.ready,
        reason:
            'active=${s.active}, failure=${s.failure?.kind}, reads=$reads, paths=$observedPaths',
      );
      expect(path(tester), '/work');
      expect(
        identical(
          tester.widget<WorkHubView>(find.byType(WorkHubView)).controller,
          memory,
        ),
        true,
      );
      expect(memory.scrollOffset, before, reason: 'memory after resume');
      expect(
        tester
            .state<ScrollableState>(find.byType(Scrollable).first)
            .position
            .pixels,
        before,
      );
      await scrollTo(tester, find.text('Недавно открывали'));
      expect(find.text('Недавно открывали'), findsOneWidget);
      expect(reads, 2);
      expect(observedPaths, ['/api/auth/me', '/api/auth/me']);
    },
  );
  testWidgets('logout A/login B cannot reveal earlier selections or stack', (
    tester,
  ) async {
    final s = session(
      handler: (r) async {
        if (r.url.path.endsWith('/login')) return f.loginResponse('B');
        return r.headers['authorization'] == 'Bearer token-B'
            ? f.meResponse('B')
            : f.meResponse(
                'A',
                role: 'DIRECTOR',
                permissions: grants('DIRECTOR'),
              );
      },
    );
    await mount(tester, s);
    await tester.tap(find.byKey(const ValueKey('work:/work/documents')));
    await tester.pumpAndSettle();
    await tester.tap(find.byType(BackButton));
    await tester.pumpAndSettle();
    await s.logout();
    await tester.pumpAndSettle();
    await s.login('worker-b', 'fixture-password');
    await tester.pumpAndSettle();
    router(tester).go('/work');
    await tester.pumpAndSettle();
    expect(find.text('Недавно открывали'), findsNothing);
    expect(find.text('Рабочее время'), findsNothing);
    expect(router(tester).canPop(), false);
  });
  testWidgets(
    'downgrade closes opened financial page, hides entries and clears recent',
    (tester) async {
      var role = 'DIRECTOR';
      final s = session(
        handler: (_) async =>
            f.meResponse('A', role: role, permissions: grants(role)),
      );
      await mount(tester, s);
      await scrollTo(tester, find.byKey(const ValueKey('work:/work/finance')));
      await tester.tap(find.byKey(const ValueKey('work:/work/finance')));
      await tester.pumpAndSettle();
      role = 'NONE';
      final intent = tester
          .widget<SessionNavigation>(find.byType(SessionNavigation))
          .intent;
      expect(path(tester), '/work/finance');
      final check = s.revalidate();
      expect(intent.target, '/work/finance');
      await check;
      await tester.pumpAndSettle();
      expect(path(tester), '/denied');
      router(tester).go('/work');
      await tester.pumpAndSettle();
      expect(find.text('Недавно открывали'), findsNothing);
      expect(find.byKey(const ValueKey('work:/work/finance')), findsNothing);
    },
  );
  for (final denied in [
    '/work/finance',
    '/work/time',
    '/work/people',
    '/work/vacations',
  ]) {
    testWidgets('direct route $denied remains denied for NONE', (tester) async {
      await mount(tester, session(role: 'NONE'), target: denied);
      expect(path(tester), '/denied');
      expect(find.text('Нет доступа'), findsOneWidget);
    });
  }
  testWidgets('me pending gates catalog behind S01 skeleton', (tester) async {
    final pending = Completer<http.Response>();
    await mount(tester, session(handler: (_) => pending.future));
    expect(find.text('Проверка сеанса'), findsOneWidget);
    expect(find.byType(WorkHubView), findsNothing);
    pending.complete(f.meResponse('A'));
    await tester.pumpAndSettle();
    expect(path(tester), '/work');
  });
  for (final code in [401, 403, 404, 409, 503]) {
    testWidgets(
      'me $code never displays stale catalog and allows only safe recovery',
      (tester) async {
        var failed = true;
        final s = session(
          handler: (_) async => failed
              ? http.Response('{"message":"SECRET"}', code)
              : f.meResponse('A'),
        );
        await mount(tester, s);
        expect(find.byType(WorkHubView), findsNothing);
        expect(find.textContaining('SECRET'), findsNothing);
        if (code == 401) {
          expect(path(tester), '/login');
        } else {
          failed = false;
          await tester.tap(find.text('Повторить проверку'));
          await tester.pumpAndSettle();
          expect(path(tester), '/work');
        }
      },
    );
  }
  testWidgets('offline check shows retry rather than unverified module data', (
    tester,
  ) async {
    var offline = true;
    final s = session(
      handler: (_) async {
        if (offline) throw http.ClientException('SECRET');
        return f.meResponse('A');
      },
    );
    await mount(tester, s);
    expect(find.byType(WorkHubView), findsNothing);
    expect(find.text('Нет подключения'), findsOneWidget);
    offline = false;
    await tester.tap(find.text('Повторить проверку'));
    await tester.pumpAndSettle();
    expect(path(tester), '/work');
  });
  testWidgets(
    'empty catalog is explicit defensive UI without fake successful data',
    (tester) async {
      final s = session(
        handler: (_) async =>
            f.meResponse('A', role: 'FUTURE', permissions: const []),
      );
      await s.restore();
      final model = WorkHubController(s);
      addTearDown(model.dispose);
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light(),
          home: RepaintBoundary(
            key: const ValueKey('capture'),
            child: WorkHubView(
              controller: model,
              onNavigate: (_) async {},
              onHome: () {},
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Нет доступных разделов'), findsOneWidget);
      await capture(tester, 'defensive-empty');
    },
  );

  for (final width in [320.0, 360.0, 390.0, 430.0, 768.0]) {
    for (final scale in [1.0, 1.3, 2.0]) {
      for (final dark in [false, true]) {
        testWidgets(
          'layout $width $scale dark=$dark all groups and bottom navigation',
          (tester) async {
            await mount(
              tester,
              session(),
              width: width,
              scale: scale,
              dark: dark,
            );
            final suffix = '${width.toInt()}-$scale-${dark ? 'dark' : 'light'}';
            expect(tester.takeException(), null);
            if ([320.0, 390.0].contains(width)) {
              await capture(tester, 'work-$suffix');
            }
            await scrollTo(
              tester,
              find.byKey(const ValueKey('work:/work/reports/approvals')),
            );
            expect(
              find
                  .byKey(const ValueKey('work:/work/reports/approvals'))
                  .hitTestable(),
              findsOneWidget,
            );
            expect(find.byType(AppRootNavigation), findsOneWidget);
            expect(tester.takeException(), null);
            if ([320.0, 390.0].contains(width)) {
              await capture(tester, 'work-bottom-$suffix');
            }
            await tester.pumpWidget(const SizedBox());
          },
        );
      }
    }
  }
}
