import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:as_connect_mobile/app/app.dart';
import 'package:as_connect_mobile/app/local_data.dart';
import 'package:as_connect_mobile/app/route_policy.dart';
import 'package:as_connect_mobile/app/session_navigation.dart';
import 'package:as_connect_mobile/core/network/api_client.dart';
import 'package:as_connect_mobile/core/session/auth_repository.dart';
import 'package:as_connect_mobile/core/session/session_controller.dart';
import 'package:as_connect_mobile/core/local_data/session_local_gate.dart';
import 'package:as_connect_mobile/features/more/more_controller.dart';
import 'package:as_connect_mobile/features/more/more_view.dart';
import 'package:as_connect_mobile/features/work_hub/work_hub_controller.dart';
import 'package:as_connect_mobile/shared/widgets/app_root_navigation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;
import 'support/session_fixtures.dart' as f;

const personId = 'b430d4f1-48ba-422d-8059-04ef4cbbdbf1';
final rolePermissions =
    jsonDecode(
          File('../outputs/mobile/A01/permissions.json').readAsStringSync(),
        )
        as Map<String, dynamic>;
List<String> grants(String role) =>
    (rolePermissions[role] as List).cast<String>();
http.Response json(Object? value, [int code = 200]) => http.Response.bytes(
  utf8.encode(jsonEncode(value)),
  code,
  headers: {'content-type': 'application/json'},
);
http.Response me({
  String role = 'DIRECTOR',
  String id = 'A',
  String name = 'Работник А',
  String? person = personId,
}) => json({
  ...f.userJson(id, role: role, permissions: grants(role)),
  'name': name,
  'personId': person,
});
http.Response position({String id = personId, Object? value = 'Специалист'}) =>
    json({
      'id': id,
      'position': value,
      'iin': 'IIN-SECRET',
      'dossier': {'notes': 'DOSSIER-SECRET'},
      'salary': 'SALARY-SECRET',
    });
SessionController session({
  String role = 'DIRECTOR',
  String? person = personId,
  f.MemoryTokens? store,
  Future<http.Response> Function(http.Request)? handler,
}) => f.sessionFor(
  store ?? f.MemoryTokens('token-A'),
  handler ??
      (r) async => r.url.path.endsWith('/me')
          ? me(role: role, person: person)
          : position(),
);
String path(WidgetTester tester) =>
    GoRouterState.of(tester.element(find.byType(Scaffold).last)).uri.path;
GoRouter router(WidgetTester tester) =>
    GoRouter.of(tester.element(find.byType(Scaffold).last));
Future<void> mount(
  WidgetTester tester,
  SessionController session, {
  String target = '/more',
  double width = 390,
  double scale = 1,
  bool dark = false,
  AppLocalData? localData,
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
  if (localData != null) await session.restore();
  await tester.pumpWidget(
    RepaintBoundary(
      key: const ValueKey('capture'),
      child: localData == null
          ? AsConnectApp(
              config: f.testConfig,
              session: session,
              initialLocation: target,
            )
          : SessionNavigation(
              session: session,
              intent: NavigationIntent(target),
              localData: localData,
            ),
    ),
  );
  await tester.pumpAndSettle();
}

Future<void> scrollTo(WidgetTester tester, Finder finder) async {
  await tester.scrollUntilVisible(
    finder,
    200,
    scrollable: find.byType(Scrollable).first,
  );
  await tester.ensureVisible(finder);
  await tester.pumpAndSettle();
}

Future<void> capture(WidgetTester tester, String name) async {
  if (const bool.fromEnvironment('CAPTURE_S09')) {
    await expectLater(
      find.byKey(const ValueKey('capture')),
      matchesGoldenFile('../../outputs/mobile/S09/$name.png'),
    );
  }
}

class WarningData extends AppLocalData {
  WarningData(SessionController session, this.warning)
    : super(session, f.testConfig);
  final Future<String?> Function() warning;
  int calls = 0;
  @override
  Future<String?> logoutWarning() {
    calls++;
    return warning();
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
    'NONE': 4,
    'ADMIN': 6,
    'HR': 5,
    'ACCOUNTING': 5,
    'MANAGER': 5,
    'BRANCH_DIRECTOR': 5,
    'DEPUTY': 10,
    'DIRECTOR': 12,
  };
  for (final role in counts.keys) {
    test(
      'role $role menu uses guards, hides empty groups and does not duplicate Work',
      () async {
        final s = session(role: role, person: null);
        await s.restore();
        final model = MoreController(s);
        addTearDown(model.dispose);
        expect(model.groups.expand((g) => g.entries).length, counts[role]);
        expect(model.groups.every((g) => g.entries.isNotEmpty), true);
        final workPaths = workEntriesFor(s.user!).map((e) => e.path).toSet();
        for (final entry in model.groups.expand((g) => g.entries)) {
          expect(routeFor(entry.path)!.allows(s.user!), true);
          expect(workPaths.contains(entry.path), false);
        }
        final menu = model.groups
            .expand((g) => g.entries)
            .map((e) => e.path)
            .toSet();
        expect(menu.contains('/work/management/users'), role == 'DIRECTOR');
        expect(menu.contains('/work/management/routes'), role == 'DIRECTOR');
        expect(
          menu.contains('/work/management/integrations'),
          ['ADMIN', 'DEPUTY', 'DIRECTOR'].contains(role),
        );
      },
    );
  }
  test('me name parsing is optional and does not change access equality', () {
    final original = f.userJson('A');
    final a = SessionUser.parse(original),
        b = SessionUser.parse({...original, 'name': 'Другое имя'});
    expect(a.sameAccess(b), true);
    expect(b.name, 'Другое имя');
    original.remove('name');
    expect(SessionUser.parse(original).name, null);
    expect(
      () => SessionUser.parse({...original, 'name': 42}),
      throwsA(isA<ApiFailure>()),
    );
  });
  test(
    'own position loads lazily, retains no other personal fields, no person means no request',
    () async {
      var reads = 0;
      final s = session(
        handler: (r) async {
          if (r.url.path.endsWith('/me')) return me();
          reads++;
          expect(r.url.path, '/api/people/$personId');
          return position();
        },
      );
      await s.restore();
      final model = MoreController(s);
      addTearDown(model.dispose);
      expect(reads, 0);
      model.activate();
      await Future<void>.delayed(Duration.zero);
      expect(reads, 1);
      expect(model.position, 'Специалист');
      expect(model.name, 'Работник А');
      final noPerson = session(
        person: null,
        handler: (_) async => me(person: null),
      );
      await noPerson.restore();
      final noPersonModel = MoreController(noPerson)..activate();
      addTearDown(noPersonModel.dispose);
      expect(noPersonModel.loading, false);
      expect(noPersonModel.position, null);
    },
  );
  for (final value in [null, '', '  ', 'Специалист']) {
    test(
      'nullable position ${value?.length} follows response without a fake fallback',
      () async {
        final s = session(
          handler: (r) async =>
              r.url.path.endsWith('/me') ? me() : position(value: value),
        );
        await s.restore();
        final model = MoreController(s);
        addTearDown(model.dispose);
        await model.loadPosition();
        expect(model.position, value == 'Специалист' ? value : null);
        expect(model.profileFailure, null);
      },
    );
  }
  for (final invalid in [
    position(id: 'another-person'),
    position(value: 42),
    json({}),
    json([]),
  ]) {
    test(
      'malformed/mismatched employee response ${invalid.body.length} is safe',
      () async {
        final s = session(
          handler: (r) async => r.url.path.endsWith('/me') ? me() : invalid,
        );
        await s.restore();
        final model = MoreController(s);
        addTearDown(model.dispose);
        await model.loadPosition();
        expect(model.position, null);
        expect(model.profileFailure!.kind, ApiErrorKind.invalidResponse);
      },
    );
  }
  test(
    '403 position remains local, does not revalidate/retry forever; explicit retry succeeds',
    () async {
      var profileReads = 0, meReads = 0;
      final s = session(
        handler: (r) async {
          if (r.url.path.endsWith('/me')) {
            meReads++;
            return me();
          }
          return ++profileReads == 1 ? json({}, 403) : position();
        },
      );
      await s.restore();
      final model = MoreController(s)..activate();
      addTearDown(model.dispose);
      await Future<void>.delayed(Duration.zero);
      expect(model.profileFailure!.kind, ApiErrorKind.forbidden);
      expect(s.authorized, true);
      expect(meReads, 1);
      expect(profileReads, 1);
      await model.loadPosition();
      expect(model.position, 'Специалист');
      expect(profileReads, 2);
    },
  );
  test(
    'single flight navigation, unavailable paths ignored, late dispose is safe',
    () async {
      final s = session(role: 'NONE', person: null);
      await s.restore();
      final model = MoreController(s);
      var calls = 0;
      final pending = Completer<void>();
      final first = model.open('/profile', (_) {
        calls++;
        return pending.future;
      });
      await model.open('/settings', (_) async {
        calls++;
      });
      await model.open('/work/management/users', (_) async {
        calls++;
      });
      expect(calls, 1);
      model.dispose();
      pending.complete();
      await first;
    },
  );
  test(
    'late profile of A cannot populate account B and logout closes local gate',
    () async {
      final pending = Completer<http.Response>();
      final s = session(
        handler: (r) async {
          if (r.url.path.endsWith('/login')) return f.loginResponse('B');
          if (r.url.path.endsWith('/me')) {
            return r.headers['authorization'] == 'Bearer token-B'
                ? me(id: 'B', name: 'Работник Б', role: 'NONE', person: null)
                : me();
          }
          return pending.future;
        },
      );
      await s.restore();
      final model = MoreController(s)..activate();
      addTearDown(model.dispose);
      final gate = SessionLocalGate(s);
      addTearDown(gate.close);
      final lease = gate.capture();
      await s.logout();
      expect(gate.isCurrent(lease), false);
      await s.login('worker-b', 'fixture-password');
      pending.complete(position());
      await Future<void>.delayed(Duration.zero);
      expect(model.name, 'Работник Б');
      expect(model.position, null);
      expect(model.profileFailure, null);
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
    testWidgets(
      'role $role renders real name/position/role without IIN or Work duplication',
      (tester) async {
        await mount(tester, session(role: role));
        expect(find.text('Работник А'), findsOneWidget);
        expect(find.text('Специалист'), findsOneWidget);
        expect(find.text(roleLabels[role]!), findsOneWidget);
        expect(find.textContaining('SECRET'), findsNothing);
        expect(find.text('Рабочее время'), findsNothing);
        expect(find.byType(AppRootNavigation), findsOneWidget);
        await capture(tester, 'role-$role-390');
      },
    );
  }
  testWidgets('no person or no name does not invent position or block menu', (
    tester,
  ) async {
    await mount(
      tester,
      session(person: null, handler: (_) async => me(name: '', person: null)),
    );
    expect(find.text('Мой профиль'), findsOneWidget);
    expect(find.text('Специалист'), findsNothing);
    await scrollTo(tester, find.byKey(const ValueKey('more:/settings')));
    expect(find.byKey(const ValueKey('more:/settings')), findsOneWidget);
  });
  testWidgets(
    'offline optional profile preserves menu and retries only on request',
    (tester) async {
      var offline = true, reads = 0;
      final s = session(
        handler: (r) async {
          if (r.url.path.endsWith('/me')) return me();
          reads++;
          if (offline) throw http.ClientException('SECRET');
          return position();
        },
      );
      await mount(tester, s);
      expect(s.authorized, true);
      expect(find.textContaining('Нет подключения'), findsOneWidget);
      expect(find.byKey(const ValueKey('more:/profile')), findsOneWidget);
      expect(find.textContaining('SECRET'), findsNothing);
      expect(reads, 1);
      await capture(tester, 'profile-offline-390');
      offline = false;
      await tester.tap(find.text('Повторить загрузку'));
      await tester.pumpAndSettle();
      expect(reads, 2);
      expect(find.text('Специалист'), findsOneWidget);
    },
  );
  for (final status in [400, 403, 404, 409, 503]) {
    testWidgets(
      'profile $status is local and safe with retry, correct menu stays usable',
      (tester) async {
        var failed = true;
        await mount(
          tester,
          session(
            handler: (r) async => r.url.path.endsWith('/me')
                ? me()
                : failed
                ? json({'message': 'SECRET'}, status)
                : position(),
          ),
        );
        expect(find.textContaining('Должность не загрузилась'), findsOneWidget);
        expect(find.byKey(const ValueKey('more:/profile')), findsOneWidget);
        expect(find.textContaining('SECRET'), findsNothing);
        await capture(tester, 'profile-error-$status');
        failed = false;
        await tester.tap(find.text('Повторить загрузку'));
        await tester.pumpAndSettle();
        expect(find.text('Специалист'), findsOneWidget);
      },
    );
  }
  testWidgets('profile 401 uses common logout and clears token', (
    tester,
  ) async {
    final store = f.MemoryTokens('token-A');
    await mount(
      tester,
      session(
        store: store,
        handler: (r) async => r.url.path.endsWith('/me') ? me() : json({}, 401),
      ),
    );
    expect(path(tester), '/login');
    expect(store.token, null);
    expect(find.text('Работник А'), findsNothing);
  });
  testWidgets(
    'loading profile has skeleton, rest of menu usable, disposed response ignored',
    (tester) async {
      final semantics = tester.ensureSemantics();
      final pending = Completer<http.Response>();
      await mount(
        tester,
        session(
          handler: (r) async =>
              r.url.path.endsWith('/me') ? me() : pending.future,
        ),
      );
      expect(
        tester.widget<MoreView>(find.byType(MoreView)).controller.loading,
        true,
      );
      expect(
        find.bySemanticsLabel(RegExp('Загрузка должности')),
        findsOneWidget,
      );
      await capture(tester, 'profile-loading-390');
      await tester.pumpWidget(const SizedBox());
      pending.complete(position());
      await tester.pumpAndSettle();
      expect(tester.takeException(), null);
      semantics.dispose();
    },
  );
  testWidgets(
    'profile/settings/notifications navigate and Back returns More, root Back goes Today',
    (tester) async {
      await mount(tester, session());
      for (final destination in [
        '/profile',
        '/notifications',
        '/settings',
        '/about',
      ]) {
        final target = find.byKey(ValueKey('more:$destination'));
        await scrollTo(tester, target);
        await tester.tap(target);
        await tester.pumpAndSettle();
        expect(path(tester), destination);
        expect(find.byType(AppRootNavigation), findsNothing);
        await tester.tap(find.byType(BackButton));
        await tester.pumpAndSettle();
        expect(path(tester), '/more');
      }
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(path(tester), '/today');
    },
  );
  testWidgets(
    'scroll/tab stack and same-user resume retain position with refetched safe profile',
    (tester) async {
      final s = session();
      await mount(tester, s);
      await scrollTo(tester, find.byKey(const ValueKey('more:/settings')));
      final before = tester
          .state<ScrollableState>(find.byType(Scrollable).first)
          .position
          .pixels;
      final shell = tester.widget<StatefulNavigationShell>(
        find.byType(StatefulNavigationShell),
      );
      shell.goBranch(1);
      await tester.pumpAndSettle();
      shell.goBranch(3);
      await tester.pumpAndSettle();
      expect(
        tester
            .state<ScrollableState>(find.byType(Scrollable).first)
            .position
            .pixels,
        before,
      );
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      await tester.pump();
      expect(find.byType(MoreView), findsNothing);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pumpAndSettle();
      expect(path(tester), '/more');
      expect(
        tester
            .state<ScrollableState>(find.byType(Scrollable).first)
            .position
            .pixels,
        before,
      );
    },
  );
  testWidgets(
    'logout warning cancel preserves account, confirm clears token and cannot return by Back',
    (tester) async {
      final store = f.MemoryTokens('token-A');
      final s = session(store: store);
      final data = WarningData(
        s,
        () async =>
            'Есть несинхронизированные черновики. Они останутся зашифрованными.',
      );
      addTearDown(data.dispose);
      await mount(tester, s, localData: data);
      await scrollTo(tester, find.byKey(const ValueKey('more:logout')));
      await tester.tap(find.byKey(const ValueKey('more:logout')));
      await tester.pumpAndSettle();
      expect(find.text('Выйти из аккаунта?'), findsOneWidget);
      await capture(tester, 'logout-warning-390');
      await tester.tap(find.text('Остаться'));
      await tester.pumpAndSettle();
      expect(s.authorized, true);
      expect(store.token, 'token-A');
      await tester.tap(find.byKey(const ValueKey('more:logout')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Выйти').last);
      await tester.pumpAndSettle();
      expect(store.token, null);
      expect(path(tester), '/login');
      expect(find.text('Работник А'), findsNothing);
      expect(router(tester).canPop(), false);
    },
  );
  testWidgets('delayed logout preparation cannot log out newly signed-in B', (
    tester,
  ) async {
    final warning = Completer<String?>();
    final store = f.MemoryTokens('token-A');
    final s = session(
      store: store,
      handler: (r) async {
        if (r.url.path.endsWith('/login')) return f.loginResponse('B');
        if (r.url.path.endsWith('/me')) {
          return r.headers['authorization'] == 'Bearer token-B'
              ? me(id: 'B', role: 'NONE', person: null)
              : me();
        }
        return position();
      },
    );
    final data = WarningData(s, () => warning.future);
    addTearDown(data.dispose);
    await mount(tester, s, localData: data);
    await scrollTo(tester, find.byKey(const ValueKey('more:logout')));
    await tester.tap(find.byKey(const ValueKey('more:logout')));
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('more:logout')));
    await tester.pump();
    expect(data.calls, 1);
    await s.logout();
    await tester.pumpAndSettle();
    await s.login('worker-b', 'fixture-password');
    await tester.pumpAndSettle();
    warning.complete('A warning');
    await tester.pumpAndSettle();
    expect(s.authorized, true);
    expect(s.user!.id, 'B');
    expect(store.token, 'token-B');
    expect(find.text('Выйти из аккаунта?'), findsNothing);
  });
  testWidgets(
    'normal logout single flight and delete failure fail closed until retry',
    (tester) async {
      final store = f.MemoryTokens('token-A')..failDelete = true;
      await mount(tester, session(store: store));
      await scrollTo(tester, find.byKey(const ValueKey('more:logout')));
      await tester.tap(find.byKey(const ValueKey('more:logout')));
      await tester.pumpAndSettle();
      expect(path(tester), '/boot');
      expect(find.byType(MoreView), findsNothing);
      store.failDelete = false;
      await tester.tap(find.text('Повторить проверку'));
      await tester.pumpAndSettle();
      expect(store.token, null);
      expect(path(tester), '/login');
    },
  );
  for (final denied in [
    '/work/management/users',
    '/work/management/routes',
    '/work/management/integrations',
    '/work/directories/organizations',
  ]) {
    testWidgets('NONE direct $denied stays denied', (tester) async {
      await mount(tester, session(role: 'NONE', person: null), target: denied);
      expect(path(tester), '/denied');
    });
  }
  for (final width in [320.0, 360.0, 390.0, 430.0, 768.0]) {
    for (final scale in [1.0, 1.3, 2.0]) {
      for (final dark in [false, true]) {
        testWidgets('layout $width $scale dark=$dark profile groups logout', (
          tester,
        ) async {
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
            await capture(tester, 'more-$suffix');
          }
          await scrollTo(tester, find.byKey(const ValueKey('more:logout')));
          expect(
            find.byKey(const ValueKey('more:logout')).hitTestable(),
            findsOneWidget,
          );
          expect(find.byType(AppRootNavigation), findsOneWidget);
          expect(tester.takeException(), null);
          if ([320.0, 390.0].contains(width)) {
            await capture(tester, 'more-bottom-$suffix');
          }
          await tester.pumpWidget(const SizedBox());
        });
      }
    }
  }
}
