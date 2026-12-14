import 'dart:async';
import 'dart:convert';
import 'package:as_connect_mobile/app/app.dart';
import 'package:as_connect_mobile/core/network/api_client.dart';
import 'package:as_connect_mobile/core/session/session_controller.dart';
import 'package:as_connect_mobile/core/theme/app_theme.dart';
import 'package:as_connect_mobile/features/notifications/notifications_model.dart';
import 'package:as_connect_mobile/features/notifications/notifications_controller.dart';
import 'package:as_connect_mobile/features/notifications/notifications_view.dart';
import 'package:as_connect_mobile/shared/widgets/app_root_navigation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'support/session_fixtures.dart' as f;

http.Response json(Object? value, [int status = 200]) => http.Response.bytes(
  utf8.encode(jsonEncode(value)),
  status,
  headers: {'content-type': 'application/json'},
);
Map<String, Object?> item(
  String id, {
  bool read = false,
  String kind = 'task',
  String date = '2026-11-27T20:30:00Z',
  String href = '/tasks?task=task-1',
}) => {
  'id': id,
  'kind': kind,
  'title': 'Проверить материалы $id',
  'detail': 'Әлия · рабочее уведомление',
  'href': href,
  'priority': 1,
  'date': date,
  'read': read,
};
Future<void> settle() async {
  for (var i = 0; i < 6; i++) {
    await Future<void>.delayed(Duration.zero);
  }
}

class Harness {
  Harness() {
    session = f.sessionFor(f.MemoryTokens('token-A'), (request) async {
      requests.add(request);
      if (request.url.path.endsWith('/me')) {
        return json(f.userJson(account, role: role, permissions: permissions));
      }
      if (request.url.path.endsWith('/login')) {
        return json({
          'access_token': 'token-$account',
          'user': f.userJson(account, role: role, permissions: permissions),
        }, 201);
      }
      if (request.method == 'POST') {
        posts++;
        final id =
            request.url.pathSegments[request.url.pathSegments.length - 2];
        posted.add(id);
        if (postGate != null) return postGate!.future;
        if (networkPost) throw StateError('private transport error');
        final status = postStatus[id] ?? 201;
        if (status >= 400) return json({}, status);
        saved.add(id);
        return json(
          malformedPost
              ? {}
              : {
                  'userId': account,
                  'eventId': id,
                  'readAt': '2026-11-27T15:00:00Z',
                },
          201,
        );
      }
      gets++;
      if (getGate != null) return getGate!.future;
      if (networkGet) throw StateError('private transport error');
      return json(
        payload ??
            rows
                .map(
                  (r) => {
                    ...r,
                    'read': saved.contains(r['id']) || r['read'] == true,
                  },
                )
                .toList(),
        getStatus,
      );
    });
  }
  late final SessionController session;
  String account = 'A', role = 'NONE';
  List<String> permissions = [
    'notifications:read',
    'dashboard:personal',
    'documents:self',
  ];
  List<Map<String, Object?>> rows = [
    item('task-assigned:a'),
    item(
      'signed:doc:2026-11-27T00:00:00Z',
      kind: 'signed',
      date: '2026-11-26T12:00:00Z',
      href: '/service-docs?scope=mine&document=doc',
    ),
  ];
  Object? payload;
  int gets = 0, posts = 0, getStatus = 200;
  bool networkGet = false, networkPost = false, malformedPost = false;
  final saved = <String>{}, posted = <String>[], postStatus = <String, int>{};
  final requests = <http.Request>[];
  Completer<http.Response>? getGate, postGate;
  Future<NotificationsController> controller({bool activate = true}) async {
    await session.restore();
    final model = NotificationsController(session);
    addTearDown(model.dispose);
    if (activate) {
      model.activate();
      await settle();
    }
    return model;
  }
}

Future<NotificationsController> mount(
  WidgetTester tester,
  Harness h, {
  double width = 390,
  double scale = 1,
  bool dark = false,
  bool app = false,
  bool pending = false,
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
  final model = await h.controller(activate: false);
  await tester.pumpWidget(
    RepaintBoundary(
      key: const ValueKey('capture'),
      child: app
          ? AsConnectApp(
              config: f.testConfig,
              session: h.session,
              initialLocation: '/notifications',
            )
          : MaterialApp(
              debugShowCheckedModeBanner: false,
              theme: AppTheme.light(),
              darkTheme: AppTheme.dark(),
              home: NotificationsView(
                controller: model,
                onBack: () {},
                onNavigate: (_) async => null,
              ),
            ),
    ),
  );
  if (pending) {
    await tester.pump();
  } else {
    await tester.pumpAndSettle();
  }
  return app
      ? tester
            .widget<NotificationsView>(find.byType(NotificationsView))
            .controller
      : model;
}

Future<void> capture(WidgetTester tester, String name) async {
  if (const bool.fromEnvironment('CAPTURE_S07')) {
    await expectLater(
      find.byKey(const ValueKey('capture')),
      matchesGoldenFile('../../outputs/mobile/S07/$name.png'),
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
  for (final role in [
    'NONE',
    'MANAGER',
    'BRANCH_DIRECTOR',
    'HR',
    'ACCOUNTING',
    'DIRECTOR',
    'DEPUTY',
    'ADMIN',
  ]) {
    test('$role only personal notifications', () async {
      final h = Harness()..role = role;
      final m = await h.controller();
      expect(m.unreadCount, 2);
      expect(h.gets, 1);
      expect(
        h.requests.where((r) => !r.url.path.endsWith('/me')).single.url.path,
        '/api/operations/notifications',
      );
      expect(h.requests.last.url.hasQuery, false);
    });
  }
  test(
    'opaque event id is encoded as one path segment; confirmed read and counters',
    () async {
      final id = 'signed:doc/Ә ?#%:2026-11-27T12:00:00Z';
      final h = Harness()..rows = [item(id)];
      final m = await h.controller();
      expect(await m.markRead(m.items!.single), true);
      expect(h.posted, [id]);
      expect(
        h.requests
            .firstWhere((r) => r.method == 'POST')
            .url
            .pathSegments
            .length,
        5,
      );
      expect(m.unreadCount, 0);
      expect(m.visible, isEmpty);
      m.setUnreadOnly(false);
      expect(m.visible.single.read, true);
      expect(h.gets, 2);
    },
  );
  test(
    'bulk read stops on partial failure and reconciles only saved ids',
    () async {
      final h = Harness()
        ..rows = [item('a'), item('b'), item('c')]
        ..postStatus['b'] = 403;
      final m = await h.controller();
      expect(await m.readAll(), false);
      expect(h.posted, ['a', 'b']);
      expect(m.items!.map((i) => i.read), [true, false, false]);
      expect(m.unreadCount, 2);
      expect(m.notice, contains('Подтверждено: 1'));
      expect(h.gets, 2);
      h.postStatus.clear();
      expect(await m.readAll(), true);
      expect(m.unreadCount, 0);
    },
  );
  for (final status in [400, 403, 404, 409, 429, 500]) {
    test('read $status does not fake success or replay', () async {
      final h = Harness()..postStatus['task-assigned:a'] = status;
      final m = await h.controller();
      expect(await m.markRead(m.items!.first), false);
      expect(m.unreadCount, 2);
      expect(h.posts, 1);
      expect(h.gets, 2);
      expect(m.uncertain.contains('task-assigned:a'), status == 500);
      if (status == 404) expect(m.notice, contains('удалён'));
    });
  }
  for (final error in ['network', 'malformed']) {
    test('$error uncertain uses GET, not POST replay', () async {
      final h = Harness()
        ..networkPost = error == 'network'
        ..malformedPost = error == 'malformed';
      final m = await h.controller();
      await m.markRead(m.items!.first);
      if (error == 'malformed') {
        expect(m.items!.first.read, true);
        expect(m.uncertain, isEmpty);
      } else {
        expect(m.uncertain, contains('task-assigned:a'));
        expect(m.canRead(m.items!.first), false);
        await m.markRead(m.items!.first);
        await m.load();
        expect(h.posts, 1);
        h.saved.add('task-assigned:a');
        await m.load();
        expect(m.uncertain, isEmpty);
        expect(m.unreadCount, 1);
      }
    });
  }
  test(
    'double tap and refresh during mutation cannot duplicate requests',
    () async {
      final h = Harness()..postGate = Completer();
      final m = await h.controller();
      final first = m.markRead(m.items!.first);
      await settle();
      expect(await m.readAll(), false);
      await m.load();
      expect(h.posts, 1);
      expect(h.gets, 1);
      h.saved.add('task-assigned:a');
      h.postGate!.complete(
        json({
          'userId': 'A',
          'eventId': 'task-assigned:a',
          'readAt': '2026-11-27T00:00:00Z',
        }),
      );
      expect(await first, true);
      expect(m.unreadCount, 1);
    },
  );
  for (final source in ['GET', 'POST']) {
    test('401 $source signs out and clears', () async {
      final h = Harness();
      if (source == 'GET') h.getStatus = 401;
      final m = await h.controller();
      if (source == 'POST') {
        h.postStatus['task-assigned:a'] = 401;
        await m.markRead(m.items!.first);
      }
      expect(h.session.authorized, false);
      expect(m.items, isNull);
    });
  }
  for (final state in ['background', 'lock', 'logout', 'dispose']) {
    test('late GET after $state is discarded', () async {
      final h = Harness()..getGate = Completer();
      final m = await h.controller();
      if (state == 'background') h.session.setActive(false);
      if (state == 'lock') h.session.setLocalBlocked(true);
      if (state == 'logout') await h.session.logout();
      if (state == 'dispose') {
        m.dispose();
      }
      h.getGate!.complete(json([item('late')]));
      await settle();
      expect(m.items, isNull);
    });
  }
  test(
    'background late POST preserves uncertainty; checked resume no replay',
    () async {
      final h = Harness()..postGate = Completer();
      final m = await h.controller();
      final read = m.markRead(m.items!.first);
      await settle();
      h.session.setActive(false);
      h.postGate!.complete(
        json({
          'userId': 'A',
          'eventId': 'task-assigned:a',
          'readAt': '2026-11-27T00:00:00Z',
        }),
      );
      expect(await read, false);
      expect(m.items, isNull);
      h.session.setActive(true);
      await settle();
      expect(m.uncertain, contains('task-assigned:a'));
      expect(h.posts, 1);
      h.saved.add('task-assigned:a');
      await m.load();
      expect(m.uncertain, isEmpty);
    },
  );
  test('A to B clears filters, scroll and personal snapshot', () async {
    final h = Harness();
    final m = await h.controller();
    m.setUnreadOnly(false);
    m.scrollOffset = 120;
    await h.session.logout();
    h.account = 'B';
    h.rows = [item('B-only')];
    await h.session.login('B', 'secret');
    await settle();
    expect(m.items!.single.id, 'B-only');
    expect(m.unreadOnly, true);
    expect(m.scrollOffset, 0);
    expect(m.uncertain, isEmpty);
  });
  test('permission missing sends no GET', () async {
    final h = Harness()..permissions = [];
    final m = await h.controller();
    expect(m.ready, false);
    expect(h.gets, 0);
  });
  test(
    'offline retains only current in-memory snapshot and disables mutations',
    () async {
      final h = Harness();
      final m = await h.controller();
      h.networkGet = true;
      await m.load();
      expect(m.failure!.kind, ApiErrorKind.network);
      expect(m.items, hasLength(2));
      expect(m.checkedAt, isNotNull);
      expect(m.canRead(m.items!.first), false);
      h.session.setActive(false);
      expect(m.items, isNull);
      expect(m.checkedAt, isNull);
    },
  );
  test('GET403 clears previous snapshot without me loop', () async {
    final h = Harness();
    final m = await h.controller();
    h.getStatus = 403;
    await m.load();
    expect(m.items, isNull);
    expect(m.failure!.kind, ApiErrorKind.forbidden);
    expect(h.requests.where((r) => r.url.path.endsWith('/me')), hasLength(1));
  });
  for (final invalid in [
    null,
    {},
    [item('a'), item('a')],
    [
      {...item('a'), 'read': 'false'},
    ],
    [
      {...item('a'), 'date': '2026-02-30'},
    ],
  ]) {
    test('invalid list ${jsonEncode(invalid)}', () {
      expect(
        () => NotificationItem.parseList(invalid),
        throwsA(isA<ApiFailure>()),
      );
    });
  }
  test(
    'date grouping uses corporate zone; date-only stays a day; unknown kind neutral',
    () {
      final list = NotificationItem.parseList([
        item('a'),
        item('b', kind: 'future', date: '2026-11-26'),
      ]);
      expect(list.first.day, '2026-11-28');
      expect(list.last.day, '2026-11-26');
      expect(list.last.kindLabel, 'Другой тип действия');
    },
  );
  for (final href in [
    'https://evil.test',
    '//evil.test',
    '/tasks?task=a&redirect=evil',
    '/tasks?task=a&task=b',
    '/tasks?task=%2e%2e',
    '/unknown',
  ]) {
    test('unsafe href $href cannot navigate', () async {
      final h = Harness()..rows = [item('a', href: href)];
      final m = await h.controller();
      expect(m.items!.first.target(h.session.user!), isNull);
      var opened = false;
      await m.open(m.items!.first, (_) async {
        opened = true;
        return null;
      });
      expect(opened, false);
      expect(h.posts, 0);
    });
  }
  test(
    'known document mapping is guarded, unimplemented card remains disabled',
    () async {
      final h = Harness();
      final m = await h.controller();
      expect(m.items!.last.target(h.session.user!), '/work/documents/doc');
      expect(m.items!.last.destinationImplemented, false);
      expect(h.posts, 0);
    },
  );
  test(
    'navigation callback runs after confirmed read; deleted target explained on return',
    () async {
      final h = Harness();
      final m = await h.controller();
      var opened = 0;
      await m.open(m.items!.first, (path) async {
        opened++;
        expect(path, '/work/tasks/task-1');
        expect(h.saved, contains('task-assigned:a'));
        expect(m.unreadCount, 1);
        throw const ApiFailure(ApiErrorKind.notFound);
      });
      expect(opened, 1);
      expect(m.notice, contains('не найден'));
      expect(h.gets, 3);
    },
  );
  test('failed read prevents navigation; read item skips POST', () async {
    final h = Harness()..postStatus['task-assigned:a'] = 409;
    final m = await h.controller();
    var opened = 0;
    await m.open(m.items!.first, (_) async {
      opened++;
      return null;
    });
    expect(opened, 0);
    h.saved.add('task-assigned:a');
    await m.load();
    await m.open(m.items!.first, (_) async {
      opened++;
      return null;
    });
    expect(opened, 1);
    expect(h.posts, 1);
  });
  test(
    'reconciliation failure preserves confirmed read but blocks next mutation',
    () async {
      final h = Harness();
      final m = await h.controller();
      h.networkGet = true;
      expect(await m.markRead(m.items!.first), false);
      expect(m.items!.first.read, true);
      expect(m.unreadCount, 1);
      expect(m.canRead(m.items!.last), false);
      expect(m.failure!.kind, ApiErrorKind.network);
      h.networkGet = false;
      await m.load();
      expect(m.failure, isNull);
      expect(m.unreadCount, 1);
    },
  );
  test(
    'malformed uncommitted response remains uncertain until a verified read',
    () async {
      final h = Harness()..postGate = Completer();
      final m = await h.controller();
      final pending = m.markRead(m.items!.first);
      await settle();
      h.postGate!.complete(
        json({'userId': 'wrong', 'eventId': 'other', 'readAt': 'bad'}),
      );
      expect(await pending, false);
      expect(m.uncertain, contains('task-assigned:a'));
      expect(m.unreadCount, 2);
      expect(h.posts, 1);
    },
  );
  test(
    'GET after deleted notification removes it without treating other records as read',
    () async {
      final h = Harness()..postGate = Completer();
      final m = await h.controller();
      final pending = m.markRead(m.items!.first);
      await settle();
      h.rows.removeAt(0);
      h.postGate!.complete(json({}, 404));
      expect(await pending, false);
      expect(m.items, hasLength(1));
      expect(m.unreadCount, 1);
      expect(m.notice, contains('удалён'));
    },
  );
  test('mixed time offsets sort by actual instant', () {
    final rows = NotificationItem.parseList([
      item('a', date: '2026-11-27T23:00:00+05:00'),
      item('b', date: '2026-11-27T20:00:00Z'),
    ]);
    expect(rows.first.id, 'b');
  });
  for (final width in [320.0, 360.0, 390.0, 430.0, 768.0]) {
    for (final scale in [1.0, 1.3, 2.0]) {
      for (final dark in [false, true]) {
        testWidgets('layout $width/$scale/dark=$dark', (tester) async {
          await mount(
            tester,
            Harness(),
            width: width,
            scale: scale,
            dark: dark,
          );
          expect(find.byType(AppRootNavigation), findsNothing);
          expect(tester.takeException(), isNull);
          final name =
              'notifications-${width.toInt()}-$scale-${dark ? 'dark' : 'light'}';
          if (width == 320 || width == 390) await capture(tester, name);
          await tester.drag(find.byType(ListView), const Offset(0, -1600));
          await tester.pumpAndSettle();
          expect(tester.takeException(), isNull);
          if (width == 320 || width == 390) {
            await capture(tester, '$name-bottom');
          }
        });
      }
    }
  }
  for (final state in [
    'loading',
    'zero',
    'read',
    'offline',
    '403',
    '404',
    '409',
    'partial',
    'uncertain',
    'denied',
  ]) {
    testWidgets('state $state', (tester) async {
      final h = Harness();
      if (state == 'loading') h.getGate = Completer();
      if (state == 'zero') h.rows = [];
      if (state == 'read') h.saved.addAll(h.rows.map((r) => r['id'] as String));
      if (state == 'offline') h.networkGet = true;
      if (['403', '404', '409'].contains(state)) h.getStatus = int.parse(state);
      if (state == 'partial') {
        h.postStatus['signed:doc:2026-11-27T00:00:00Z'] = 403;
      }
      if (state == 'uncertain') h.networkPost = true;
      if (state == 'denied') h.permissions = [];
      final m = await mount(
        tester,
        h,
        width: 320,
        scale: 2,
        dark: true,
        pending: state == 'loading',
      );
      if (state == 'partial' || state == 'uncertain') {
        await m.readAll();
        await tester.pumpAndSettle();
      }
      if (state == 'read') {
        m.setUnreadOnly(false);
        await tester.pumpAndSettle();
      }
      expect(tester.takeException(), isNull);
      await capture(tester, 'state-$state');
      if (state == 'loading') {
        h.getGate!.complete(json([]));
        await tester.pumpAndSettle();
      }
    });
  }
  testWidgets('read button updates unread tab and All retains record', (
    tester,
  ) async {
    final h = Harness()..rows = [item('a')];
    final m = await mount(tester, h);
    await tester.tap(find.byKey(const ValueKey('read:a')));
    await tester.pumpAndSettle();
    expect(m.unreadCount, 0);
    expect(find.text('Всё прочитано'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('filter:all')));
    await tester.pumpAndSettle();
    expect(find.text('Прочитано · Задача'), findsOneWidget);
    expect(h.posts, 1);
  });
  testWidgets('unimplemented object exposes no active open action', (
    tester,
  ) async {
    await mount(tester, Harness());
    expect(find.text('Открыть объект'), findsNothing);
    expect(find.byKey(const ValueKey('read:task-assigned:a')), findsOneWidget);
  });
  testWidgets('menu read all and pull refresh use confirmed API', (
    tester,
  ) async {
    final h = Harness()..rows = [item('a')];
    await mount(tester, h);
    await tester.tap(find.byTooltip('Действия с уведомлениями'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Прочитать все'));
    await tester.pumpAndSettle();
    expect(h.posts, 1);
    final gets = h.gets;
    await tester.drag(find.byType(ListView), const Offset(0, 500));
    await tester.pumpAndSettle();
    expect(h.gets, greaterThan(gets));
  });
  testWidgets('real router entry and Back restore More', (tester) async {
    final h = Harness();
    await mount(tester, h, app: true);
    expect(find.byType(NotificationsView), findsOneWidget);
    expect(find.byType(AppRootNavigation), findsNothing);
    await tester.tap(find.byTooltip('Back'));
    await tester.pumpAndSettle();
    expect(find.byType(NotificationsView), findsNothing);
    expect(find.byType(AppRootNavigation), findsOneWidget);
  });
}
