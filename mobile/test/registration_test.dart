import 'dart:async';
import 'dart:convert';
import 'package:as_connect_mobile/app/app.dart';
import 'package:as_connect_mobile/core/network/api_client.dart';
import 'package:as_connect_mobile/features/registration/registration_controller.dart';
import 'package:as_connect_mobile/shared/widgets/app_root_navigation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'support/session_fixtures.dart' as f;

const departmentId = 'b430d4f1-48ba-422d-8059-04ef4cbbdbf1';
final options = [
  {
    'id': departmentId,
    'name': 'Отдел кадров',
    'organization': {'id': 'org-a', 'name': 'Организация А'},
  },
  {
    'id': 'b430d4f1-48ba-422d-8059-04ef4cbbdbf2',
    'name': 'Отдел кадров',
    'organization': {'id': 'org-b', 'name': 'Организация Б'},
  },
];
http.Response response(Object? value, [int code = 200]) => http.Response(
  jsonEncode(value),
  code,
  headers: {'content-type': 'application/json; charset=utf-8'},
);

RegistrationController model(
  Future<http.Response> Function(http.Request) handler, {
  Duration timeout = const Duration(seconds: 30),
}) {
  final client = MockClient(handler);
  addTearDown(client.close);
  final result = RegistrationController(
    RegistrationRepository(ApiClient(client, f.testConfig, timeout: timeout)),
  );
  addTearDown(result.dispose);
  return result;
}

Future<void> submit(RegistrationController value) => value.submit(
  name: ' Работник ',
  email: ' worker@example.invalid ',
  password: ' secret ',
  position: ' Специалист ',
);
Future<void> mount(
  WidgetTester tester,
  Future<http.Response> Function(http.Request) handler, {
  double width = 390,
  double scale = 1,
  bool dark = false,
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
  final session = f.sessionFor(f.MemoryTokens(), handler);
  await tester.pumpWidget(
    RepaintBoundary(
      key: const ValueKey('capture'),
      child: AsConnectApp(
        config: f.testConfig,
        session: session,
        initialLocation: '/register',
      ),
    ),
  );
  await tester.pumpAndSettle();
}

Future<void> scrollTo(WidgetTester tester, Finder finder) async {
  await tester.scrollUntilVisible(
    finder,
    160,
    scrollable: find.byType(Scrollable).first,
  );
  await tester.ensureVisible(finder);
  await tester.pumpAndSettle();
}

Future<void> choose(WidgetTester tester) async {
  await scrollTo(tester, find.text('Выберите подразделение'));
  await tester.tap(find.text('Выберите подразделение'));
  await tester.pumpAndSettle();
  await tester.tap(find.text('Организация А'));
  await tester.pumpAndSettle();
}

Future<void> fill(WidgetTester tester) async {
  for (final entry in {
    'name': ' Работник ',
    'position': ' Специалист ',
    'email': ' worker@example.invalid ',
    'password': ' secret ',
    'confirm': ' secret ',
  }.entries) {
    await scrollTo(tester, find.byKey(ValueKey(entry.key)));
    await tester.enterText(find.byKey(ValueKey(entry.key)), entry.value);
  }
}

Future<void> send(WidgetTester tester) async {
  await scrollTo(tester, find.text('Отправить заявку'));
  await tester.tap(find.text('Отправить заявку'));
  await tester.pumpAndSettle();
}

Future<void> capture(WidgetTester tester, String name) async {
  if (const bool.fromEnvironment('CAPTURE_S03')) {
    await expectLater(
      find.byKey(const ValueKey('capture')),
      matchesGoldenFile('../../outputs/mobile/S03/$name.png'),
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

  test(
    'wire contract, no bearer/demo/confirmation, pending only, no automatic second POST',
    () async {
      var posts = 0;
      final m = model((r) async {
        expect(r.headers.containsKey('authorization'), false);
        if (r.method == 'GET') {
          expect(r.url.path, '/api/auth/registration-options');
          return response(options);
        }
        posts++;
        expect(r.url.path, '/api/auth/signup');
        expect(jsonDecode(r.body), {
          'name': 'Работник',
          'email': 'worker@example.invalid',
          'password': ' secret ',
          'departmentId': departmentId,
          'position': 'Специалист',
        });
        return response({'status': 'pending'}, 201);
      });
      await m.load();
      m.select(m.departments.first);
      await submit(m);
      await submit(m);
      expect(m.pending, true);
      expect(posts, 1);
    },
  );
  test(
    'refresh clears removed selection and options errors disable sending',
    () async {
      var reads = 0, posts = 0;
      final m = model((r) async {
        if (r.method == 'POST') posts++;
        return ++reads == 1 ? response(options) : response([]);
      });
      await m.load();
      m.select(m.departments.first);
      await m.load();
      await submit(m);
      expect(m.selected, null);
      expect(m.departments, isEmpty);
      expect(posts, 0);
    },
  );
  for (final invalid in [
    {},
    [
      {'id': 'x'},
    ],
    [...options, options.first],
  ]) {
    test('malformed department response is safe ${invalid.hashCode}', () async {
      final m = model((_) async => response(invalid));
      await m.load();
      expect(m.optionsFailure!.kind, ApiErrorKind.invalidResponse);
      expect(m.departments, isEmpty);
    });
  }
  for (final value in [
    {'status': 'ready', 'access_token': 'SECRET'},
    {},
    null,
  ]) {
    test(
      'unknown signup response never becomes pending ${value.hashCode}',
      () async {
        final m = model(
          (r) async => r.method == 'GET' ? response(options) : response(value),
        );
        await m.load();
        m.select(m.departments.first);
        await submit(m);
        expect(m.pending, false);
        expect(m.uncertain, true);
        expect(m.message, isNot(contains('SECRET')));
      },
    );
  }
  for (final code in [400, 401, 403, 404, 409, 429, 503]) {
    test(
      'signup $code safe message, preserves selection, never auto replays',
      () async {
        var posts = 0;
        final m = model((r) async {
          if (r.method == 'GET') return response(options);
          posts++;
          return response({'message': 'SECRET'}, code);
        });
        await m.load();
        m.select(m.departments.first);
        await submit(m);
        expect(m.pending, false);
        expect(m.selected!.id, departmentId);
        expect(m.message, isNot(contains('SECRET')));
        if (code == 409) {
          expect(m.message, contains('email уже зарегистрирован'));
        }
        if (code == 400) expect(m.message, contains('подразделение'));
        expect(m.uncertain, code == 503);
        expect(posts, 1);
      },
    );
  }
  test(
    'single flight load and submit, background creates unknown result, late response ignored',
    () async {
      final get = Completer<http.Response>(), post = Completer<http.Response>();
      var reads = 0, posts = 0;
      final m = model((r) {
        if (r.method == 'GET') {
          reads++;
          return get.future;
        }
        posts++;
        return post.future;
      });
      final loading = m.load();
      await m.load();
      get.complete(response(options));
      await loading;
      m.select(m.departments.first);
      final sending = submit(m);
      await submit(m);
      await m.load();
      await Future<void>.delayed(Duration.zero);
      expect(reads, 1);
      expect(posts, 1);
      m.setActive(false);
      post.complete(response({'status': 'pending'}));
      await sending;
      m.setActive(true);
      await submit(m);
      expect(m.pending, false);
      expect(m.uncertain, true);
      expect(posts, 1);
    },
  );
  test('background cancels GET and explicit retry recovers', () async {
    final pending = Completer<http.Response>();
    var reads = 0;
    final m = model(
      (_) => ++reads == 1 ? pending.future : Future.value(response(options)),
    );
    final old = m.load();
    m.setActive(false);
    pending.complete(response([]));
    await old;
    m.setActive(true);
    expect(m.departments, isEmpty);
    expect(m.optionsFailure, isNotNull);
    await m.load();
    expect(m.departments.length, 2);
  });

  test(
    'timeout never retries POST and requires explicit outcome review',
    () async {
      var posts = 0;
      final m = model((r) async {
        if (r.method == 'GET') return response(options);
        posts++;
        return Completer<http.Response>().future;
      }, timeout: const Duration(milliseconds: 10));
      await m.load();
      m.select(m.departments.first);
      await submit(m);
      expect(m.submitFailure!.kind, ApiErrorKind.timeout);
      expect(m.uncertain, true);
      await submit(m);
      expect(posts, 1);
    },
  );

  test(
    'optional position is omitted, six characters accepted, pending survives background',
    () async {
      final m = model((r) async {
        if (r.method == 'GET') return response(options);
        final body = jsonDecode(r.body) as Map;
        expect(body.containsKey('position'), false);
        expect(body['password'], '123456');
        return response({'status': 'pending'});
      });
      await m.load();
      m.select(m.departments.first);
      await m.submit(
        name: 'ФИО',
        email: 'test@example.invalid',
        password: '123456',
        position: '  ',
      );
      m.setActive(false);
      m.setActive(true);
      expect(m.pending, true);
      expect(m.uncertain, false);
    },
  );
  testWidgets(
    'picker searches organization, distinguishes same names, preserves data on Back',
    (tester) async {
      await mount(tester, (_) async => response(options));
      await tester.enterText(find.byKey(const ValueKey('name')), 'Работник');
      await tester.tap(find.text('Выберите подразделение'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField), 'несуществующий');
      await tester.pumpAndSettle();
      expect(find.text('Ничего не найдено. Измените поиск.'), findsOneWidget);
      await tester.enterText(find.byType(TextField), 'Организация Б');
      await tester.pumpAndSettle();
      expect(find.text('Организация А'), findsNothing);
      await tester.tap(find.widgetWithText(ListTile, 'Организация Б'));
      await tester.pumpAndSettle();
      expect(find.text('Отдел кадров · Организация Б'), findsOneWidget);
      expect(
        tester
            .widget<TextFormField>(find.byKey(const ValueKey('name')))
            .controller!
            .text,
        'Работник',
      );
    },
  );
  testWidgets(
    'local validation includes confirmation and 6 character minimum without POST',
    (tester) async {
      var posts = 0;
      await mount(tester, (r) async {
        if (r.method == 'POST') posts++;
        return response(options);
      });
      await choose(tester);
      await send(tester);
      expect(find.text('Заполните поле «ФИО».'), findsOneWidget);
      await fill(tester);
      await tester.enterText(find.byKey(const ValueKey('email')), 'bad');
      await tester.enterText(find.byKey(const ValueKey('password')), 'short');
      await tester.enterText(find.byKey(const ValueKey('confirm')), 'other');
      await send(tester);
      expect(find.text('Введите корректный email.'), findsOneWidget);
      expect(find.text('Не менее 6 символов.'), findsOneWidget);
      expect(find.text('Пароли не совпадают.'), findsOneWidget);
      expect(posts, 0);
    },
  );
  testWidgets(
    'pending never authenticates, Back returns to login without resubmitting',
    (tester) async {
      var posts = 0;
      await mount(tester, (r) async {
        if (r.method == 'GET') return response(options);
        posts++;
        return response({'status': 'pending'}, 201);
      });
      await choose(tester);
      await fill(tester);
      await send(tester);
      expect(find.text('Заявка отправлена'), findsOneWidget);
      expect(find.byType(AppRootNavigation), findsNothing);
      expect(find.byType(TextFormField), findsNothing);
      await capture(tester, 'pending-390');
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(find.text('Вход в AS-Connect'), findsOneWidget);
      expect(posts, 1);
    },
  );
  testWidgets(
    'duplicate email and unavailable department preserve input for correction',
    (tester) async {
      var posts = 0;
      await mount(tester, (r) async {
        if (r.method == 'GET') return response(options);
        return response({}, ++posts == 1 ? 409 : 400);
      });
      await choose(tester);
      await fill(tester);
      await send(tester);
      expect(find.textContaining('email уже зарегистрирован'), findsOneWidget);
      expect(
        tester
            .widget<TextFormField>(find.byKey(const ValueKey('password')))
            .controller!
            .text,
        ' secret ',
      );
      await send(tester);
      expect(find.textContaining('актуальное подразделение'), findsOneWidget);
      await scrollTo(tester, find.text('Обновить список'));
      await tester.tap(find.text('Обновить список'));
      await tester.pumpAndSettle();
      expect(posts, 2);
    },
  );
  testWidgets(
    'network unknown outcome has explicit return to form and no retry on resume',
    (tester) async {
      var posts = 0;
      await mount(tester, (r) async {
        if (r.method == 'GET') return response(options);
        posts++;
        throw http.ClientException('SECRET');
      });
      await choose(tester);
      await fill(tester);
      await send(tester);
      expect(
        find.textContaining('Результат отправки неизвестен'),
        findsOneWidget,
      );
      expect(find.textContaining('SECRET'), findsNothing);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      await tester.pump();
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pumpAndSettle();
      expect(
        find.textContaining('Результат отправки неизвестен'),
        findsOneWidget,
      );
      await tester.tap(find.text('Вернуться к форме'));
      await tester.pumpAndSettle();
      await scrollTo(tester, find.byKey(const ValueKey('password')));
      expect(
        tester
            .widget<TextFormField>(find.byKey(const ValueKey('password')))
            .controller!
            .text,
        isEmpty,
      );
      expect(
        tester
            .widget<TextFormField>(find.byKey(const ValueKey('name')))
            .controller!
            .text,
        ' Работник ',
      );
      expect(posts, 1);
    },
  );
  testWidgets(
    'background during signup clears secrets, preserves form on resume, blocks duplicate',
    (tester) async {
      final pending = Completer<http.Response>();
      var posts = 0;
      await mount(tester, (r) {
        if (r.method == 'GET') return Future.value(response(options));
        posts++;
        return pending.future;
      });
      await choose(tester);
      await fill(tester);
      final password = tester
          .widget<TextFormField>(find.byKey(const ValueKey('password')))
          .controller!;
      await tester.tap(find.text('Отправить заявку'));
      await tester.pump();
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      expect(password.text, isEmpty);
      await tester.pump();
      pending.complete(response({'status': 'pending'}));
      await tester.pump();
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pumpAndSettle();
      expect(
        find.textContaining('Результат отправки неизвестен'),
        findsOneWidget,
      );
      expect(posts, 1);
      expect(find.byType(AppRootNavigation), findsNothing);
    },
  );
  testWidgets('dispose during options request never notifies dead view', (
    tester,
  ) async {
    final pending = Completer<http.Response>();
    await mount(tester, (_) => pending.future);
    await tester.pumpWidget(const SizedBox());
    pending.complete(response(options));
    await tester.pumpAndSettle();
    expect(tester.takeException(), null);
  });

  for (final state in [
    'loading',
    'empty',
    'offline',
    'forbidden',
    'notFound',
    'invalid',
  ]) {
    testWidgets(
      'options $state preserves other fields and permits safe retry',
      (tester) async {
        var reads = 0;
        final pending = Completer<http.Response>();
        await mount(tester, (_) async {
          if (++reads > 1) return response(options);
          return switch (state) {
            'loading' => pending.future,
            'empty' => response([]),
            'offline' => throw http.ClientException('SECRET'),
            'forbidden' => response({}, 403),
            'notFound' => response({}, 404),
            _ => response({}),
          };
        });
        await capture(tester, 'options-$state-390');
        expect(find.textContaining('SECRET'), findsNothing);
        await tester.enterText(find.byKey(const ValueKey('name')), 'Работник');
        if (state == 'loading') {
          expect(find.text('Загрузка подразделений…'), findsOneWidget);
          pending.complete(response(options));
        } else {
          await tester.tap(find.text('Повторить загрузку'));
        }
        await tester.pumpAndSettle();
        expect(find.text('Выберите подразделение'), findsOneWidget);
        expect(
          tester
              .widget<TextFormField>(find.byKey(const ValueKey('name')))
              .controller!
              .text,
          'Работник',
        );
      },
    );
  }

  for (final width in [320.0, 360.0, 390.0, 430.0, 768.0]) {
    for (final scale in [1.0, 1.3, 2.0]) {
      for (final dark in [false, true]) {
        testWidgets('layout $width $scale dark=$dark keyboard and picker', (
          tester,
        ) async {
          await mount(
            tester,
            (r) async => r.method == 'GET'
                ? response(options)
                : response({'status': 'pending'}),
            width: width,
            scale: scale,
            dark: dark,
          );
          if ([320.0, 390.0].contains(width)) {
            await capture(
              tester,
              'form-${width.toInt()}-$scale-${dark ? 'dark' : 'light'}',
            );
          }
          await scrollTo(tester, find.text('Выберите подразделение'));
          await tester.tap(find.text('Выберите подразделение'));
          await tester.pumpAndSettle();
          expect(tester.takeException(), null);
          if (width == 320 && scale == 2) {
            await capture(tester, 'picker-320-2.0-${dark ? 'dark' : 'light'}');
          }
          await tester.tap(find.text('Организация А'));
          await tester.pumpAndSettle();
          tester.view.viewInsets = const FakeViewPadding(bottom: 320);
          await tester.pumpAndSettle();
          await scrollTo(tester, find.text('Отправить заявку'));
          expect(find.text('Отправить заявку').hitTestable(), findsOneWidget);
          expect(tester.takeException(), null);
          if ([320.0, 390.0].contains(width)) {
            await capture(
              tester,
              'keyboard-${width.toInt()}-$scale-${dark ? 'dark' : 'light'}',
            );
          }
          tester.view.resetViewInsets();
          await tester.pumpAndSettle();
          await fill(tester);
          await send(tester);
          expect(find.text('Заявка отправлена'), findsOneWidget);
          expect(find.byType(AppRootNavigation), findsNothing);
          expect(tester.takeException(), null);
          if ([320.0, 390.0].contains(width)) {
            await capture(
              tester,
              'pending-${width.toInt()}-$scale-${dark ? 'dark' : 'light'}',
            );
          }
          await scrollTo(tester, find.text('Ко входу'));
          expect(find.text('Ко входу').hitTestable(), findsOneWidget);
          if ([320.0, 390.0].contains(width)) {
            await capture(
              tester,
              'pending-bottom-${width.toInt()}-$scale-${dark ? 'dark' : 'light'}',
            );
          }
          await tester.pumpWidget(const SizedBox());
        });
      }
    }
  }
}
