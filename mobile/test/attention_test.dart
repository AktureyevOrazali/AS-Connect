import 'dart:async';
import 'dart:convert';
import 'package:as_connect_mobile/app/app.dart';
import 'package:as_connect_mobile/core/network/api_client.dart';
import 'package:as_connect_mobile/core/session/auth_repository.dart';
import 'package:as_connect_mobile/core/session/session_controller.dart';
import 'package:as_connect_mobile/features/attention/attention_controller.dart';
import 'package:as_connect_mobile/features/attention/attention_model.dart';
import 'package:as_connect_mobile/features/attention/attention_view.dart';
import 'package:as_connect_mobile/shared/widgets/app_root_navigation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;
import 'support/session_fixtures.dart' as f;

Map<String, Object?> action(
  String id, {
  String kind = 'task',
  String? href,
  bool overdue = false,
  bool today = false,
  String? dueAt,
  String? dueKind,
  num priority = 1,
}) => {
  'id': id,
  'kind': kind,
  'title': 'Действие $id',
  'detail': 'Әлия Қасымова · Проверить рабочие данные',
  'priority': priority,
  'date': '2026-11-27T10:00:00.000Z',
  'href':
      href ??
      (kind == 'signature' || kind == 'returned'
          ? '/service-docs?scope=all&document=$id'
          : kind == 'advance'
          ? '/my-advance-reports?document=$id'
          : '/tasks?task=$id'),
  'overdue': overdue,
  'dueToday': today,
  'dueAt': dueAt,
  'dueKind': dueKind,
  'actionLabel': 'Открыть действие',
};
List<Map<String, Object?>> samples() => [
  action(
    'urgent',
    overdue: true,
    dueAt: '2026-11-26T00:00:00Z',
    dueKind: 'day',
  ),
  action(
    'today',
    today: true,
    dueAt: '2026-11-27T20:00:00Z',
    dueKind: 'instant',
  ),
  action('signature', kind: 'signature', priority: 0),
  action('unknown', kind: 'future-kind'),
  action('unsafe', href: 'https://evil.invalid/tasks?task=x'),
];
http.Response json(Object? value, [int code = 200]) => http.Response.bytes(
  utf8.encode(jsonEncode(value)),
  code,
  headers: {'content-type': 'application/json'},
);
Object envelope(List<Object?> items) => {
  'items': items,
  'checkedAt': '2026-11-27T19:30:00.000Z',
};
Future<void> settle() async {
  for (var i = 0; i < 3; i++) {
    await Future<void>.delayed(Duration.zero);
  }
}

class Harness {
  Harness({this.role = 'NONE'}) {
    session = f.sessionFor(f.MemoryTokens('token-A'), (r) async {
      paths.add('${r.method} ${r.url.path}');
      if (r.url.path.endsWith('/me')) return f.meResponse(account, role: role);
      if (r.url.path.endsWith('/login')) {
        return json({
          'access_token': 'token-$account',
          'user': f.userJson(account, role: role),
        }, 201);
      }
      reads++;
      if (network) throw StateError('private transport error');
      if (gate != null) return gate!.future;
      return json(envelope(items), status);
    });
  }
  String account = 'A', role;
  late final SessionController session;
  int reads = 0, status = 200;
  bool network = false;
  List<Map<String, Object?>> items = samples();
  Completer<http.Response>? gate;
  final paths = <String>[];
  Future<AttentionController> controller() async {
    await session.restore();
    final model = AttentionController(session);
    addTearDown(model.dispose);
    model.activate();
    await settle();
    return model;
  }
}

Future<void> mount(
  WidgetTester tester,
  Harness h, {
  double width = 390,
  double scale = 1,
  bool dark = false,
  String target = '/attention',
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
        session: h.session,
        initialLocation: target,
      ),
    ),
  );
  await tester.pumpAndSettle();
}

Future<void> scrollTo(WidgetTester tester, Finder finder) async {
  await tester.scrollUntilVisible(
    finder,
    250,
    scrollable: find.byType(Scrollable).first,
  );
  await tester.ensureVisible(finder);
  await tester.pumpAndSettle();
}

Future<void> capture(WidgetTester tester, String name) async {
  if (const bool.fromEnvironment('CAPTURE_S06')) {
    await expectLater(
      find.byKey(const ValueKey('capture')),
      matchesGoldenFile('../../outputs/mobile/S06/$name.png'),
    );
  }
}

AttentionController model(WidgetTester tester) =>
    tester.widget<AttentionView>(find.byType(AttentionView)).controller;
void main() {
  setUpAll(() async {
    await (FontLoader(
      'Inter',
    )..addFont(rootBundle.load('assets/fonts/InterVariable.ttf'))).load();
    await (FontLoader(
      'MaterialIcons',
    )..addFont(rootBundle.load('fonts/MaterialIcons-Regular.otf'))).load();
  });
  test('parses current envelope, preserves server ordering and flags', () {
    final data = AttentionSnapshot.parse(envelope(samples()));
    expect(data.items.map((i) => i.id), [
      'urgent',
      'today',
      'signature',
      'unknown',
      'unsafe',
    ]);
    expect(data.items[0].group, AttentionGroup.urgent);
    expect(data.items[1].group, AttentionGroup.today);
    expect(data.items[2].priority, 0);
    expect(data.items[2].group, AttentionGroup.other);
    expect(data.items[3].kindLabel, 'Другой тип действия');
  });
  test(
    'day never shifts while instant uses named zone across date boundary',
    () {
      final day = AttentionItem.parse(
        action('x', dueAt: '2026-11-27T23:00:00Z', dueKind: 'day'),
      );
      final instant = AttentionItem.parse(
        action('x', dueAt: '2026-11-27T23:00:00Z', dueKind: 'instant'),
      );
      expect(day.deadlineLabel, 'Срок: 27.11.2026');
      expect(instant.deadlineLabel, 'Срок: 28.11.2026 04:00 · Кызылорда');
      expect(
        AttentionTime.instant(DateTime.parse('2018-01-01T00:00:00Z')),
        '01.01.2018 06:00',
      );
      expect(
        AttentionTime.instant(DateTime.parse('2026-01-01T00:00:00Z')),
        '01.01.2026 05:00',
      );
    },
  );
  test('unknown due kind is explicit, not guessed or marked successful', () {
    final item = AttentionItem.parse(
      action('x', dueAt: 'future-format', dueKind: 'future-kind'),
    );
    expect(item.deadlineLabel, 'Формат срока пока не поддерживается');
    expect(item.group, AttentionGroup.other);
  });
  for (final value in [
    null,
    [],
    {},
    {'items': [], 'checkedAt': '2026-11-31T00:00:00Z'},
    {'items': [], 'checkedAt': '2026-11-27T12:00:00'},
    envelope([action('same'), action('same')]),
    envelope([
      {...action('bad'), 'priority': '1'},
    ]),
    envelope([action('bad', dueAt: '2026-02-30', dueKind: 'day')]),
    envelope([
      action('bad', dueAt: '2026-11-27T24:00:00Z', dueKind: 'instant'),
    ]),
  ]) {
    test('malformed queue is rejected ${value.hashCode}', () {
      expect(() => AttentionSnapshot.parse(value), throwsA(isA<ApiFailure>()));
    });
  }
  final user = SessionUser.parse(f.userJson('A'));
  for (final href in [
    'https://evil/tasks?task=x',
    '//evil/tasks?task=x',
    '/tasks?task=x&task=y',
    '/tasks?task=x&redirect=evil',
    '/tasks?task=%2fsecret',
    '/tasks?task=x#secret',
    '/tasks?task=..',
    '/tasks?task=new',
    '/unknown',
    '/tasks?task=x\\evil',
  ]) {
    test('unsafe href stays disabled $href', () {
      expect(AttentionItem.parse(action('x', href: href)).target(user), isNull);
    });
  }
  test('only matching kind and allowed detail page can open', () {
    expect(
      AttentionItem.parse(
        action('x', kind: 'signature', href: '/service-docs?document=new'),
      ).target(user),
      isNull,
    );
    expect(
      AttentionItem.parse(
        action('x', kind: 'signature', href: '/tasks?task=x'),
      ).target(user),
      isNull,
    );
    expect(
      AttentionItem.parse(action('x', kind: 'future-kind')).target(user),
      isNull,
    );
    expect(
      AttentionItem.parse(action('x', kind: 'returned')).target(user),
      '/work/documents/x',
    );
    expect(
      AttentionItem.parse(action('x', kind: 'advance')).target(user),
      '/work/advances/x/report',
    );
    final attendance = AttentionItem.parse(
      action(
        'x',
        kind: 'attendance',
        href: '/attendance-review?month=2026-11&person=p1&date=2026-11-27',
      ),
    );
    expect(attendance.target(user), isNull);
    final manager = SessionUser.parse(
      f.userJson('A', role: 'MANAGER', permissions: ['timesheet:read']),
    );
    expect(attendance.target(manager), '/work/time/people/p1/days/2026-11-27');
    expect(
      AttentionItem.parse(
        action(
          'x',
          kind: 'attendance',
          href: '/attendance-review?month=2026-11&person=p1&date=2026-11-31',
        ),
      ).target(manager),
      isNull,
    );
  });
  test('filters search kind and deadline without recomputing urgency', () {
    final values = AttentionSnapshot.parse(envelope(samples())).items;
    expect(
      values
          .where(
            const AttentionFilter(deadline: AttentionDeadline.overdue).matches,
          )
          .single
          .id,
      'urgent',
    );
    expect(
      values.where(const AttentionFilter(kind: 'signature').matches).single.id,
      'signature',
    );
    expect(
      values.where(const AttentionFilter(kind: 'unknown').matches).single.id,
      'unknown',
    );
    expect(
      values.where(const AttentionFilter(search: 'қасымова').matches).length,
      values.length,
    );
    expect(
      values
          .where(
            const AttentionFilter(deadline: AttentionDeadline.none).matches,
          )
          .length,
      3,
    );
  });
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
    test(
      'queue request for $role uses current session, not client scope filters',
      () async {
        final h = Harness(role: role);
        final m = await h.controller();
        expect(m.snapshot?.items.length, 5);
        expect(h.reads, 1);
        expect(h.paths, ['GET /api/auth/me', 'GET /api/operations/attention']);
      },
    );
  }
  test('no polling and duplicate GET is blocked while loading', () async {
    final h = Harness();
    h.gate = Completer<http.Response>();
    final m = await h.controller();
    await m.load();
    expect(h.reads, 1);
    expect(m.loading, true);
    h.gate!.complete(json(envelope([])));
    await settle();
    expect(m.snapshot?.items, isEmpty);
  });
  for (final status in [403, 404, 409, 500]) {
    test('API $status is explicit and safe GET retry restores queue', () async {
      final h = Harness()..status = status;
      final m = await h.controller();
      expect(m.failure, isNotNull);
      expect(m.snapshot, isNull);
      expect(h.reads, 1);
      expect(h.session.authorized, true);
      h.status = 200;
      await m.load();
      expect(m.snapshot?.items.length, 5);
      expect(h.paths.every((p) => p.startsWith('GET ')), true);
    });
  }
  test(
    'offline discards old no-store queue and permits explicit retry',
    () async {
      final h = Harness();
      final m = await h.controller();
      h.network = true;
      await m.load();
      expect(m.failure?.kind, ApiErrorKind.network);
      expect(m.snapshot, isNull);
      h.network = false;
      await m.load();
      expect(m.snapshot, isNotNull);
    },
  );
  test('401 uses common logout and clears queue', () async {
    final h = Harness()..status = 401;
    final m = await h.controller();
    expect(h.session.phase, SessionPhase.signedOut);
    expect(m.snapshot, isNull);
  });
  for (final mode in ['background', 'local-lock', 'logout']) {
    test('late queue after $mode is discarded', () async {
      final h = Harness();
      h.gate = Completer<http.Response>();
      final m = await h.controller();
      if (mode == 'background') h.session.setActive(false);
      if (mode == 'local-lock') h.session.setLocalBlocked(true);
      if (mode == 'logout') await h.session.logout();
      h.gate!.complete(json(envelope(samples())));
      await settle();
      expect(m.snapshot, isNull);
      expect(m.ready, false);
    });
  }
  test(
    'resume reloads after me, preserves own filters, clears queue on pause',
    () async {
      final h = Harness();
      final m = await h.controller();
      m.setFilter(const AttentionFilter(kind: 'task'));
      m.scrollOffset = 70;
      h.session.setActive(false);
      expect(m.snapshot, isNull);
      h.session.setActive(true);
      await settle();
      expect(m.filter.kind, 'task');
      expect(m.scrollOffset, 70);
      expect(h.reads, 2);
    },
  );
  test(
    'open blocks duplicate taps, preserves item until server refresh after return',
    () async {
      final h = Harness();
      final m = await h.controller();
      final navigation = Completer<Object?>();
      final item = m.snapshot!.items.first;
      final opening = m.open(item, (_) => navigation.future);
      await settle();
      var duplicate = false;
      await m.open(item, (_) async {
        duplicate = true;
        return null;
      });
      expect(duplicate, false);
      expect(m.snapshot!.items.contains(item), true);
      navigation.complete(null);
      await opening;
      expect(h.reads, 2);
      expect(m.snapshot!.items.any((i) => i.id == item.id), true);
      expect(h.paths.every((p) => p.startsWith('GET ')), true);
    },
  );
  test(
    'deleted object result refreshes queue; only server response removes row',
    () async {
      final h = Harness();
      final m = await h.controller();
      await m.open(m.snapshot!.items.first, (_) async {
        h.items = [];
        return const ApiFailure(ApiErrorKind.notFound);
      });
      expect(h.reads, 2);
      expect(m.snapshot!.items, isEmpty);
      expect(m.notice, contains('не найден'));
    },
  );
  test(
    'account B never receives old navigation result, filters or queue',
    () async {
      final h = Harness();
      final m = await h.controller();
      m.setFilter(const AttentionFilter(search: 'secret-A'));
      final navigation = Completer<Object?>();
      final opening = m.open(m.snapshot!.items.first, (_) => navigation.future);
      await h.session.logout();
      h.account = 'B';
      h.items = [];
      await h.session.login('B', 'fixture');
      await settle();
      navigation.complete(const ApiFailure(ApiErrorKind.notFound));
      await opening;
      expect(m.filter.active, false);
      expect(m.notice, isNull);
      expect(m.snapshot!.items, isEmpty);
    },
  );
  test('unsupported item does not navigate', () async {
    final h = Harness();
    final m = await h.controller();
    var calls = 0;
    await m.open(m.snapshot!.items[3], (_) async {
      calls++;
      return null;
    });
    await m.open(m.snapshot!.items[4], (_) async {
      calls++;
      return null;
    });
    expect(calls, 0);
  });
  for (final width in [320.0, 360.0, 390.0, 430.0, 768.0]) {
    for (final scale in [1.0, 1.3, 2.0]) {
      for (final dark in [false, true]) {
        testWidgets('attention layout $width/$scale/dark=$dark', (
          tester,
        ) async {
          await mount(
            tester,
            Harness(),
            width: width,
            scale: scale,
            dark: dark,
          );
          expect(find.byType(AttentionView), findsOneWidget);
          expect(find.byType(AppRootNavigation), findsNothing);
          expect(find.text('Срочно'), findsOneWidget);
          expect(tester.takeException(), isNull);
          final name =
              'attention-${width.toInt()}-$scale-${dark ? 'dark' : 'light'}';
          if (width == 320 || width == 390) await capture(tester, name);
          await scrollTo(tester, find.textContaining('Проверено:'));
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
    'empty',
    'offline',
    '403',
    '404',
    '409',
    '500',
  ]) {
    testWidgets('queue state $state at 320/200%/dark', (tester) async {
      final h = Harness();
      if (state == 'loading') h.gate = Completer<http.Response>();
      if (state == 'empty') h.items = [];
      if (state == 'offline') h.network = true;
      if (int.tryParse(state) != null) h.status = int.parse(state);
      await mount(tester, h, width: 320, scale: 2, dark: true);
      expect(tester.takeException(), isNull);
      await capture(tester, 'state-$state');
      if (state == 'loading') {
        await tester.pumpWidget(const SizedBox.shrink());
        h.gate!.complete(json(envelope(samples())));
        await tester.pump();
        expect(tester.takeException(), isNull);
      }
    });
  }
  testWidgets('filter sheet applies search and reset restores queue', (
    tester,
  ) async {
    await mount(tester, Harness());
    await tester.tap(find.byKey(const ValueKey('attention:filters')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'no-match');
    await tester.ensureVisible(find.text('Применить'));
    await tester.tap(find.text('Применить'));
    await tester.pumpAndSettle();
    expect(find.text('По выбранным фильтрам действий нет'), findsOneWidget);
    await capture(tester, 'filtered-empty');
    await tester.tap(find.text('Сбросить фильтры'));
    await tester.pumpAndSettle();
    expect(model(tester).visible.length, 5);
  });
  testWidgets(
    'filter sheet scrolls at 200% with keyboard and cancel preserves filters',
    (tester) async {
      await mount(tester, Harness(), width: 320, scale: 2, dark: true);
      await tester.tap(find.byKey(const ValueKey('attention:filters')));
      await tester.pumpAndSettle();
      tester.view.viewInsets = const FakeViewPadding(bottom: 280);
      addTearDown(tester.view.resetViewInsets);
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField), 'draft');
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(
        find.text('Отмена'),
        300,
        scrollable: find
            .descendant(
              of: find.byType(BottomSheet),
              matching: find.byType(Scrollable),
            )
            .first,
      );
      await tester.ensureVisible(find.text('Отмена'));
      await tester.pumpAndSettle();
      await capture(tester, 'filters-keyboard');
      expect(tester.takeException(), isNull);
      await tester.tap(find.text('Отмена'));
      await tester.pumpAndSettle();
      expect(find.text('Фильтры действий'), findsNothing);
      expect(model(tester).filter.active, false);
    },
  );
  testWidgets('background closes filter sheet and hides queue', (tester) async {
    final h = Harness();
    await mount(tester, h);
    await tester.tap(find.byKey(const ValueKey('attention:filters')));
    await tester.pumpAndSettle();
    h.session.setActive(false);
    await tester.pumpAndSettle();
    expect(find.text('Фильтры действий'), findsNothing);
    expect(find.text('Действие urgent'), findsNothing);
    expect(tester.takeException(), isNull);
  });
  testWidgets(
    'attention -> task placeholder -> Back refreshes without a mutation',
    (tester) async {
      final h = Harness();
      await mount(tester, h);
      await tester.tap(find.byKey(const ValueKey('attention:urgent')));
      await tester.pumpAndSettle();
      expect(
        GoRouterState.of(tester.element(find.byType(Scaffold).last)).uri.path,
        '/work/tasks/urgent',
      );
      await tester.pageBack();
      await tester.pumpAndSettle();
      expect(find.byType(AttentionView), findsOneWidget);
      expect(h.reads, 2);
      expect(h.paths.every((p) => p.startsWith('GET ')), true);
    },
  );
  testWidgets('cold attention system Back goes to today', (tester) async {
    await mount(tester, Harness());
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(
      GoRouterState.of(tester.element(find.byType(Scaffold).last)).uri.path,
      '/today',
    );
  });
  testWidgets('refresh and detail return preserve filters and scroll', (
    tester,
  ) async {
    final h = Harness()..items = List.generate(30, (i) => action('row$i'));
    await mount(tester, h);
    model(tester).setFilter(const AttentionFilter(kind: 'task'));
    await tester.pumpAndSettle();
    await scrollTo(tester, find.byKey(const ValueKey('attention:row5')));
    final offset = model(tester).scrollOffset;
    expect(offset, greaterThan(0));
    await tester.tap(find.byKey(const ValueKey('attention:row5')));
    await tester.pumpAndSettle();
    await tester.pageBack();
    await tester.pumpAndSettle();
    expect(model(tester).filter.kind, 'task');
    expect(model(tester).scrollOffset, closeTo(offset, 1));
    await tester.tap(find.byTooltip('Обновить очередь'));
    await tester.pumpAndSettle();
    expect(model(tester).scrollOffset, closeTo(offset, 1));
  });
}
