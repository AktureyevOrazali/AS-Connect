import 'dart:async';
import 'dart:convert';
import 'package:as_connect_mobile/app/app.dart';
import 'package:as_connect_mobile/core/network/api_client.dart';
import 'package:as_connect_mobile/core/session/auth_repository.dart';
import 'package:as_connect_mobile/core/session/session_controller.dart';
import 'package:as_connect_mobile/features/profile/profile_controller.dart';
import 'package:as_connect_mobile/features/profile/profile_view.dart';
import 'package:as_connect_mobile/shared/widgets/app_root_navigation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;
import 'support/session_fixtures.dart' as f;

const personId = 'b430d4f1-48ba-422d-8059-04ef4cbbdbf1';
const photo =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aKx8AAAAASUVORK5CYII=';
http.Response json(Object? value, [int status = 200]) => http.Response.bytes(
  utf8.encode(jsonEncode(value)),
  status,
  headers: {'content-type': 'application/json'},
);
Map<String, Object?> user({
  String id = 'A',
  String? person = personId,
  String? email = 'employee@example.invalid',
  String? login = 'worker',
  String role = 'NONE',
}) => {
  ...f.userJson(id, role: role),
  'personId': person,
  'email': email,
  'login': login,
  'name': 'Имя из сеанса',
};
Map<String, Object?> card({String id = personId, String? image}) => {
  'id': id,
  'name': 'Әлия Қасымова',
  'position': 'Инженер',
  'photo': image,
  'department': {
    'name': 'Производственный отдел',
    'organization': {'name': 'Азия Сервис'},
  },
  'iin': 'IIN-SECRET',
  'dossier': {'notes': 'DOSSIER-SECRET'},
};
SessionController session({
  Map<String, Object?>? account,
  Future<http.Response> Function(http.Request)? handler,
}) => f.sessionFor(
  f.MemoryTokens('token-A'),
  handler ??
      (r) async =>
          r.url.path.endsWith('/me') ? json(account ?? user()) : json(card()),
);

Future<void> mount(
  WidgetTester tester,
  SessionController s, {
  double width = 390,
  double scale = 1,
  bool dark = false,
  String target = '/profile',
}) async {
  tester.view.physicalSize = Size(width, 844);
  tester.view.devicePixelRatio = 1;
  tester.platformDispatcher.textScaleFactorTestValue = scale;
  tester.platformDispatcher.platformBrightnessTestValue = dark
      ? Brightness.dark
      : Brightness.light;
  tester.platformDispatcher.accessibilityFeaturesTestValue =
      FakeAccessibilityFeatures(boldText: scale == 2, disableAnimations: true);
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  addTearDown(tester.platformDispatcher.clearAllTestValues);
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
}

Future<void> scrollTo(WidgetTester tester, Finder finder) async {
  await tester.scrollUntilVisible(
    finder,
    220,
    scrollable: find.byType(Scrollable).first,
  );
  await tester.ensureVisible(finder);
  await tester.pumpAndSettle();
}

Future<void> capture(WidgetTester tester, String name) async {
  if (const bool.fromEnvironment('CAPTURE_S10')) {
    await expectLater(
      find.byKey(const ValueKey('capture')),
      matchesGoldenFile('../../outputs/mobile/S10/$name.png'),
    );
  }
}

Future<void> settleRead() => Future<void>.delayed(Duration.zero);

void main() {
  setUpAll(() async {
    await (FontLoader(
      'Inter',
    )..addFont(rootBundle.load('assets/fonts/InterVariable.ttf'))).load();
    await (FontLoader(
      'MaterialIcons',
    )..addFont(rootBundle.load('fonts/MaterialIcons-Regular.otf'))).load();
  });

  test('me retains nullable login/email and rejects malformed fields', () {
    final parsed = SessionUser.parse(user());
    expect(parsed.login, 'worker');
    expect(parsed.email, 'employee@example.invalid');
    expect(SessionUser.parse(user(login: null, email: null)).email, isNull);
    expect(
      () => SessionUser.parse({...user(), 'email': 7}),
      throwsA(isA<ApiFailure>()),
    );
  });
  for (final email in [
    'x@accounts.azia.local',
    'X@ACCOUNTS.AZIA.LOCAL',
    'a@b.invalid?bcc=other@x.invalid',
    'a@b.invalid\r\ncc:x',
    'mailto:a@b.invalid',
    'https://example.invalid',
    'a@b.invalid#fragment',
    '',
  ]) {
    test('mailbox blocks unsafe/service address ${email.hashCode}', () {
      expect(publicMailbox(email), isNull);
    });
  }
  test('plain mailbox and plus addressing are supported', () {
    expect(publicMailbox(' a+b@example.invalid '), 'a+b@example.invalid');
  });
  test('projection retains only display fields, raster only', () {
    final parsed = EmployeeProfile.parse(card(image: photo), personId);
    expect(parsed.name, 'Әлия Қасымова');
    expect(parsed.department, 'Производственный отдел');
    expect(parsed.organization, 'Азия Сервис');
    expect(parsed.photo, isNotEmpty);
    for (final image in [
      'https://tracking.invalid/a',
      'file:///secret',
      'data:image/svg+xml;base64,AA',
      'data:image/png;base64,!!!',
    ]) {
      expect(EmployeeProfile.parse(card(image: image), personId).photo, isNull);
    }
  });
  test('mismatched identity and malformed nested response are rejected', () {
    for (final value in [
      null,
      [],
      card(id: 'B'),
      {...card(), 'department': 2},
      {...card(), 'position': 2},
    ]) {
      expect(
        () => EmployeeProfile.parse(value, personId),
        throwsA(isA<ApiFailure>()),
      );
    }
  });
  test(
    'only linked self is requested; no duplicate concurrent retry',
    () async {
      final gate = Completer<http.Response>();
      final paths = <String>[];
      final s = session(
        handler: (r) async {
          paths.add(r.url.path);
          return r.url.path.endsWith('/me') ? json(user()) : gate.future;
        },
      );
      await s.restore();
      final m = ProfileController(s);
      addTearDown(m.dispose);
      await m.load();
      await settleRead();
      expect(m.loading, true);
      expect(paths, ['/api/auth/me', '/api/people/$personId']);
      gate.complete(json(card()));
      await settleRead();
      expect(m.employee?.position, 'Инженер');
    },
  );
  test('unlinked account never requests people', () async {
    var reads = 0;
    final s = session(
      handler: (r) async {
        reads++;
        return json(user(person: null));
      },
    );
    await s.restore();
    final m = ProfileController(s);
    addTearDown(m.dispose);
    await m.load();
    expect(reads, 1);
    expect(m.employee, isNull);
    expect(m.loading, false);
  });
  test('invalid linked id is not sent to API', () async {
    final s = session(account: user(person: '../other'));
    await s.restore();
    final m = ProfileController(s);
    addTearDown(m.dispose);
    expect(m.failure?.kind, ApiErrorKind.invalidResponse);
  });
  for (final status in [403, 404, 409, 500]) {
    test(
      'section error $status preserves me; explicit retry succeeds',
      () async {
        var reads = 0, me = 0;
        final s = session(
          handler: (r) async {
            if (r.url.path.endsWith('/me')) {
              me++;
              return json(user());
            }
            reads++;
            return reads == 1 ? json({}, status) : json(card());
          },
        );
        await s.restore();
        final m = ProfileController(s);
        addTearDown(m.dispose);
        await settleRead();
        expect(m.failure, isNotNull);
        expect(m.name, 'Имя из сеанса');
        expect(m.login, 'worker');
        expect(s.authorized, true);
        expect(me, 1);
        expect(reads, 1);
        await m.load();
        expect(m.employee?.name, 'Әлия Қасымова');
        expect(m.failure, isNull);
      },
    );
  }
  test('network error offers retry without old personnel data', () async {
    var fail = false;
    final s = session(
      handler: (r) async {
        if (r.url.path.endsWith('/me')) return json(user());
        if (fail) throw Exception('secret transport');
        return json(card());
      },
    );
    await s.restore();
    final m = ProfileController(s);
    addTearDown(m.dispose);
    await settleRead();
    fail = true;
    await m.load();
    expect(m.failure?.kind, ApiErrorKind.network);
    expect(m.employee, isNull);
    expect(m.ready, true);
  });
  test('401 clears session and profile', () async {
    final s = session(
      handler: (r) async =>
          r.url.path.endsWith('/me') ? json(user()) : json({}, 401),
    );
    await s.restore();
    final m = ProfileController(s);
    addTearDown(m.dispose);
    await settleRead();
    expect(s.phase, SessionPhase.signedOut);
    expect(m.employee, isNull);
  });
  for (final action in ['logout', 'background', 'dispose']) {
    test('late employee response after $action is discarded', () async {
      final gate = Completer<http.Response>();
      final s = session(
        handler: (r) async =>
            r.url.path.endsWith('/me') ? json(user()) : gate.future,
      );
      await s.restore();
      final m = ProfileController(s);
      if (action == 'logout') await s.logout();
      if (action == 'background') s.setActive(false);
      if (action == 'dispose') m.dispose();
      gate.complete(json(card()));
      await settleRead();
      expect(m.employee, isNull);
      if (action != 'dispose') m.dispose();
    });
  }
  test('resume revalidates me then reloads employee in new scope', () async {
    var reads = 0;
    final s = session(
      handler: (r) async {
        if (r.url.path.endsWith('/me')) return json(user());
        reads++;
        return json(card());
      },
    );
    await s.restore();
    final m = ProfileController(s);
    addTearDown(m.dispose);
    await settleRead();
    s.setActive(false);
    expect(m.employee, isNull);
    s.setActive(true);
    await settleRead();
    expect(reads, 2);
    expect(m.employee?.name, 'Әлия Қасымова');
  });
  test('service email cannot leak through login fallback', () async {
    final s = session(
      account: user(email: 'hidden@accounts.azia.local', login: null),
    );
    await s.restore();
    final m = ProfileController(s);
    addTearDown(m.dispose);
    expect(m.email, isNull);
    expect(m.login, 'Не указан');
  });
  test(
    'native contact passes only validated mailbox and reports missing handler',
    () async {
      debugDefaultTargetPlatformOverride = TargetPlatform.android;
      addTearDown(() => debugDefaultTargetPlatformOverride = null);
      final calls = <MethodCall>[];
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(ProfileContact.channel, (call) async {
            calls.add(call);
            return true;
          });
      addTearDown(
        () => TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
            .setMockMethodCallHandler(ProfileContact.channel, null),
      );
      expect(await ProfileContact.open('x@accounts.azia.local'), false);
      expect(await ProfileContact.open('a@example.invalid'), true);
      expect(calls.single.method, 'email');
      expect(calls.single.arguments, 'a@example.invalid');
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(
            ProfileContact.channel,
            (_) async => throw PlatformException(code: 'unavailable'),
          );
      expect(await ProfileContact.open('a@example.invalid'), false);
    },
  );

  test('account B cannot receive late employee data from A', () async {
    final gate = Completer<http.Response>();
    var accountB = false;
    final s = session(
      handler: (r) async {
        if (r.url.path.endsWith('/me')) {
          return json(
            user(id: accountB ? 'B' : 'A', person: accountB ? null : personId),
          );
        }
        if (r.url.path.endsWith('/login')) {
          return json({
            'access_token': 'token-B',
            'user': user(id: 'B', person: null),
          });
        }
        return gate.future;
      },
    );
    await s.restore();
    final m = ProfileController(s);
    addTearDown(m.dispose);
    await settleRead();
    await s.logout();
    accountB = true;
    await s.login('workerB', 'fixture');
    gate.complete(json(card()));
    await settleRead();
    expect(s.user?.id, 'B');
    expect(m.employee, isNull);
    expect(m.loading, false);
  });
  for (final role in [
    'NONE',
    'ADMIN',
    'HR',
    'ACCOUNTING',
    'MANAGER',
    'BRANCH_DIRECTOR',
    'DEPUTY',
    'DIRECTOR',
  ]) {
    test(
      'role $role reads own linked card without directory permission',
      () async {
        final s = session(account: user(role: role));
        await s.restore();
        final m = ProfileController(s);
        addTearDown(m.dispose);
        await settleRead();
        expect(m.employee?.name, 'Әлия Қасымова');
      },
    );
  }
  testWidgets(
    'valid inline raster renders and is evicted when leaving profile',
    (tester) async {
      final s = session(
        handler: (r) async => r.url.path.endsWith('/me')
            ? json(user())
            : json(card(image: photo)),
      );
      await mount(tester, s);
      final image = tester.widget<Image>(find.byType(Image));
      expect(
        await image.image.obtainCacheStatus(
          configuration: ImageConfiguration.empty,
        ),
        isNotNull,
      );
      expect(tester.takeException(), isNull);
      await capture(tester, 'inline-photo');
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump();
      final status = await image.image.obtainCacheStatus(
        configuration: ImageConfiguration.empty,
      );
      expect(status?.keepAlive ?? false, false);
    },
  );
  for (final width in [320.0, 360.0, 390.0, 430.0, 768.0]) {
    for (final scale in [1.0, 1.3, 2.0]) {
      for (final dark in [false, true]) {
        testWidgets('layout $width/$scale/dark=$dark', (tester) async {
          final s = session();
          await mount(tester, s, width: width, scale: scale, dark: dark);
          expect(find.byType(ProfileView), findsOneWidget);
          expect(find.byType(AppRootNavigation), findsNothing);
          expect(find.text('Әлия Қасымова'), findsOneWidget);
          expect(find.text('Роль: Сотрудник'), findsOneWidget);
          expect(find.textContaining('SECRET'), findsNothing);
          expect(tester.takeException(), isNull);
          final name =
              'profile-${width.toInt()}-$scale-${dark ? 'dark' : 'light'}';
          if (width == 320 || width == 390) await capture(tester, name);
          await scrollTo(
            tester,
            find.byKey(const ValueKey('profile:/settings')),
          );
          expect(tester.takeException(), isNull);
          if (width == 320 || width == 390) {
            await capture(tester, '$name-bottom');
          }
        });
      }
    }
  }
  for (final status in [403, 404, 409, 500]) {
    testWidgets('section status $status keeps identity and retry', (
      tester,
    ) async {
      var reads = 0;
      final s = session(
        handler: (r) async {
          if (r.url.path.endsWith('/me')) return json(user());
          return ++reads == 1 ? json({}, status) : json(card());
        },
      );
      await mount(tester, s, width: 320, scale: 2, dark: true);
      expect(find.text('Имя из сеанса'), findsOneWidget);
      final retry = find.text('Повторить загрузку');
      await scrollTo(tester, retry);
      await capture(tester, 'error-$status');
      await tester.tap(retry);
      await tester.pumpAndSettle();
      expect(reads, 2);
      expect(find.text('Повторить загрузку'), findsNothing);
      expect(tester.takeException(), isNull);
    });
  }
  testWidgets('no link, no photo, hidden service email', (tester) async {
    final s = session(
      account: user(
        person: null,
        login: null,
        email: 'hidden@accounts.azia.local',
      ),
    );
    await mount(tester, s);
    expect(find.textContaining('не привязана'), findsOneWidget);
    expect(find.text('Ис'), findsNothing);
    expect(find.text('ИИ'), findsOneWidget);
    await scrollTo(tester, find.text('Электронная почта'));
    expect(find.textContaining('@accounts.azia.local'), findsNothing);
    expect(find.text('Написать письмо'), findsNothing);
    await capture(tester, 'unlinked-hidden-mail');
  });
  testWidgets('loading is structural; disposing before response is safe', (
    tester,
  ) async {
    final gate = Completer<http.Response>();
    final s = session(
      handler: (r) async =>
          r.url.path.endsWith('/me') ? json(user()) : gate.future,
    );
    await mount(tester, s);
    await scrollTo(tester, find.byKey(const ValueKey('profile:loading')));
    await capture(tester, 'loading');
    await tester.pumpWidget(const SizedBox.shrink());
    gate.complete(json(card()));
    await tester.pump();
    expect(tester.takeException(), isNull);
  });
  testWidgets('broken inline photo falls back to initials', (tester) async {
    final s = session(
      handler: (r) async => r.url.path.endsWith('/me')
          ? json(user())
          : json(card(image: 'data:image/png;base64,AA==')),
    );
    await mount(tester, s);
    expect(find.text('ӘҚ'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
  testWidgets(
    'more -> profile -> password -> back -> profile -> back restores more',
    (tester) async {
      final s = session();
      await mount(tester, s, target: '/more');
      await tester.tap(find.byKey(const ValueKey('more:/profile')));
      await tester.pumpAndSettle();
      await scrollTo(
        tester,
        find.byKey(const ValueKey('profile:/settings/password')),
      );
      await tester.tap(
        find.byKey(const ValueKey('profile:/settings/password')),
      );
      await tester.pumpAndSettle();
      await tester.pageBack();
      await tester.pumpAndSettle();
      expect(find.byType(ProfileView), findsOneWidget);
      await tester.pageBack();
      await tester.pumpAndSettle();
      expect(find.byType(AppRootNavigation), findsOneWidget);
      expect(
        GoRouterState.of(tester.element(find.byType(Scaffold).last)).uri.path,
        '/more',
      );
    },
  );
  testWidgets('cold profile system Back goes to more', (tester) async {
    await mount(tester, session());
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.byType(AppRootNavigation), findsOneWidget);
    expect(find.byType(ProfileView), findsNothing);
  });
}
