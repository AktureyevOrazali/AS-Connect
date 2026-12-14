import 'dart:async';
import 'dart:convert';
import 'package:as_connect_mobile/app/app.dart';
import 'package:as_connect_mobile/core/formatting/portal_time.dart';
import 'package:as_connect_mobile/core/network/api_client.dart';
import 'package:as_connect_mobile/core/session/auth_repository.dart';
import 'package:as_connect_mobile/core/session/session_controller.dart';
import 'package:as_connect_mobile/core/theme/app_theme.dart';
import 'package:as_connect_mobile/features/calendar/calendar_controller.dart';
import 'package:as_connect_mobile/features/calendar/calendar_model.dart';
import 'package:as_connect_mobile/features/calendar/calendar_view.dart';
import 'package:as_connect_mobile/shared/widgets/app_root_navigation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;
import 'support/session_fixtures.dart' as f;

const personId = 'b430d4f1-48ba-422d-8059-04ef4cbbdbf1';
Map<String, Object?> response(
  String month, {
  String person = personId,
  bool emptyPeople = false,
  bool empty = false,
}) => {
  'people': emptyPeople
      ? []
      : [
          {'id': person, 'name': 'Әлия Қасымова'},
        ],
  'plans': empty
      ? []
      : [
          {
            'id': 'plan',
            'personId': person,
            'date': '$month-01T00:00:00.000Z',
            'isWorking': true,
            'workStart': '09:00',
            'workEnd': '18:00',
            'lunchStart': '13:00',
            'lunchEnd': '14:00',
            'creditHours': 8,
            'reason': 'Индивидуальный график',
          },
        ],
  'calendar': empty
      ? []
      : [
          for (final day in CalendarMonth(month).days)
            {
              'personId': person,
              'date': day,
              'isWorking': !day.endsWith('-02'),
            },
        ],
  'absences': empty
      ? []
      : [
          {'personId': person, 'date': '$month-01', 'kind': 'Отпуск'},
        ],
  'tasks': empty
      ? []
      : [
          {
            'id': 'task1',
            'title': 'Согласовать рабочие данные',
            'dueDate': '$month-01T23:00:00Z',
            'status': 'В работе',
          },
          {
            'id': 'task2',
            'title': 'Подготовить материалы',
            'dueDate': '$month-01T00:00:00Z',
            'status': 'Выполнено',
          },
          {
            'id': 'task3',
            'title': 'Новый тип задачи',
            'dueDate': '$month-01T00:00:00Z',
            'status': 'Незнакомый статус',
          },
        ],
  'vacations': [
    {
      'startDate': '$month-03',
      'endDate': '$month-06',
      'status': 'Запланирован',
    },
  ],
  'canManage': true,
};
http.Response json(Object? value, [int code = 200]) => http.Response.bytes(
  utf8.encode(jsonEncode(value)),
  code,
  headers: {'content-type': 'application/json'},
);
Future<void> settle() async {
  for (var i = 0; i < 4; i++) {
    await Future<void>.delayed(Duration.zero);
  }
}

class Harness {
  Harness({this.role = 'NONE', this.person = personId}) {
    session = f.sessionFor(f.MemoryTokens('token-A'), (r) async {
      paths.add(
        '${r.method} ${r.url.path}${r.url.hasQuery ? '?${r.url.query}' : ''}',
      );
      final user = {...f.userJson(account, role: role), 'personId': person};
      if (r.url.path.endsWith('/me')) return json(user);
      if (r.url.path.endsWith('/login')) {
        return json({'access_token': 'token-$account', 'user': user}, 201);
      }
      if (!r.url.path.endsWith('/my-calendar')) {
        return json({'id': person, 'position': 'Специалист'});
      }
      reads++;
      final month = r.url.queryParameters['month']!;
      if (gates.containsKey(month)) return gates[month]!.future;
      if (network) throw StateError('private transport failure');
      return json(
        response(month, emptyPeople: emptyPeople, empty: empty),
        status,
      );
    });
  }
  final String role;
  String account = 'A';
  String? person;
  late final SessionController session;
  final paths = <String>[];
  int reads = 0, status = 200;
  bool network = false, emptyPeople = false, empty = false;
  final gates = <String, Completer<http.Response>>{};
  Future<CalendarController> controller({
    bool activate = true,
    DateTime? now,
  }) async {
    await session.restore();
    final model = CalendarController(
      session,
      now: () => now ?? DateTime.utc(2026, 11, 1),
    );
    addTearDown(model.dispose);
    if (activate) {
      model.activate();
      await settle();
    }
    return model;
  }
}

Future<CalendarController> mount(
  WidgetTester tester,
  Harness h, {
  double width = 390,
  double scale = 1,
  bool dark = false,
  bool app = false,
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
  CalendarController? model;
  if (!app) model = await h.controller(activate: false);
  await tester.pumpWidget(
    RepaintBoundary(
      key: const ValueKey('capture'),
      child: app
          ? AsConnectApp(
              config: f.testConfig,
              session: h.session,
              initialLocation: '/calendar',
            )
          : MaterialApp(
              debugShowCheckedModeBanner: false,
              theme: AppTheme.light(),
              darkTheme: AppTheme.dark(),
              home: CalendarView(
                controller: model!,
                onBack: () {},
                onNavigate: (_) async => null,
              ),
            ),
    ),
  );
  await tester.pumpAndSettle();
  return model ??
      tester.widget<CalendarView>(find.byType(CalendarView)).controller;
}

Future<void> scrollTo(WidgetTester tester, Finder finder) async {
  await tester.scrollUntilVisible(
    finder,
    300,
    scrollable: find.byType(Scrollable).first,
  );
  await tester.ensureVisible(finder);
  await tester.pumpAndSettle();
}

Future<void> capture(WidgetTester tester, String name) async {
  if (const bool.fromEnvironment('CAPTURE_S12')) {
    await expectLater(
      find.byKey(const ValueKey('capture')),
      matchesGoldenFile('../../outputs/mobile/S12/$name.png'),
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
  for (final (month, count) in [
    ('2024-02', 29),
    ('2026-02', 28),
    ('2000-02', 29),
    ('1900-02', 28),
    ('2026-12', 31),
  ]) {
    test('calendar days and leap year $month', () {
      expect(CalendarMonth(month).length, count);
      expect(
        CalendarMonth(month).days.last,
        '$month-${count.toString().padLeft(2, '0')}',
      );
    });
  }
  test('year boundaries and supported month bounds', () {
    expect(CalendarMonth('2026-12').shift(1)!.key, '2027-01');
    expect(CalendarMonth('2026-01').shift(-1)!.key, '2025-12');
    expect(CalendarMonth('1900-01').shift(-1), isNull);
    expect(CalendarMonth('2100-12').shift(1), isNull);
    for (final value in [
      '2026-00',
      '2026-13',
      '2026-1',
      '1899-12',
      '2101-01',
      '2026-11&person=other',
    ]) {
      expect(() => CalendarMonth(value), throwsFormatException);
    }
  });
  test(
    'week remains valid inside leap month, without device timezone math',
    () {
      expect(CalendarMonth('2024-02').week('2024-02-29'), [
        '2024-02-26',
        '2024-02-27',
        '2024-02-28',
        '2024-02-29',
      ]);
      expect(
        PortalTime.dateKey(DateTime.parse('2026-12-31T20:30:00Z')),
        '2027-01-01',
      );
      expect(
        PortalTime.dateKey(DateTime.parse('2026-11-01T01:00:00-08:00')),
        '2026-11-01',
      );
    },
  );
  test(
    'self snapshot preserves multiple events/day and never promotes planned vacation',
    () {
      final value = CalendarSnapshot.parse(
        response('2026-11'),
        CalendarMonth('2026-11'),
        personId,
      );
      final day = value.days['2026-11-01']!;
      expect(day.plan!.start, '09:00');
      expect(day.absence, 'Отпуск');
      expect(day.tasks.length, 3);
      expect(day.tasks.first.id, 'task1');
      expect(day.tasks[2].status, 'Незнакомый статус');
      expect(value.days['2026-11-03']!.absence, isNull);
      expect(value.days['2026-11-02']!.scheduleLabel, 'Выходной по графику');
    },
  );
  test(
    'missing calendar day is unknown, never invented weekend or holiday',
    () {
      final value = CalendarSnapshot.parse(
        response('2026-11', empty: true),
        CalendarMonth('2026-11'),
        personId,
      );
      expect(value.empty, true);
      expect(value.days['2026-11-01']!.scheduleLabel, 'График не указан');
    },
  );
  test('empty people does not substitute or expose task/plan data', () {
    final value = CalendarSnapshot.parse(
      response('2026-11', emptyPeople: true),
      CalendarMonth('2026-11'),
      personId,
    );
    expect(value.linked, false);
    expect(value.personName, isNull);
    expect(value.days, isEmpty);
  });
  for (final field in ['people', 'plans', 'calendar', 'absences']) {
    test('foreign $field is rejected without showing other employee', () {
      final payload = response('2026-11');
      if (field == 'people') {
        payload[field] = [
          {'id': 'foreign', 'name': 'foreign'},
        ];
      } else {
        payload[field] = [
          {'personId': 'foreign', 'date': '2026-11-01'},
        ];
      }
      expect(
        () =>
            CalendarSnapshot.parse(payload, CalendarMonth('2026-11'), personId),
        throwsA(isA<ApiFailure>()),
      );
    });
  }
  for (final change in [
    'multiple-people',
    'wrong-month',
    'invalid-day',
    'duplicate-task',
    'malformed-time',
    'malformed-envelope',
  ]) {
    test('rejects $change', () {
      final payload = response('2026-11');
      if (change == 'multiple-people') {
        (payload['people'] as List).add({'id': personId, 'name': 'duplicate'});
      }
      if (change == 'wrong-month') {
        payload['tasks'] = [
          {
            'id': 'x',
            'title': 'x',
            'status': 'В работе',
            'dueDate': '2026-12-01',
          },
        ];
      }
      if (change == 'invalid-day') {
        payload['calendar'] = [
          {'personId': personId, 'date': '2026-11-31', 'isWorking': true},
        ];
      }
      if (change == 'duplicate-task') {
        (payload['tasks'] as List).add((payload['tasks'] as List).first);
      }
      if (change == 'malformed-time') {
        ((payload['plans'] as List).first as Map)['workStart'] = '25:90';
      }
      if (change == 'malformed-envelope') payload['tasks'] = null;
      expect(
        () =>
            CalendarSnapshot.parse(payload, CalendarMonth('2026-11'), personId),
        throwsA(isA<ApiFailure>()),
      );
    });
  }
  test('task targets use whitelist and cannot redirect or create a task', () {
    final user = SessionUser.parse(f.userJson('A'));
    expect(
      const CalendarTask('task1', 't', 'В работе').target(user),
      '/work/tasks/task1',
    );
    for (final id in [
      'new',
      '..',
      'x&redirect=evil',
      'x#secret',
      '%2fsecret',
      'https://evil',
    ]) {
      expect(CalendarTask(id, 't', 'new').target(user), isNull);
    }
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
      '$role requests personal calendar only, without directory scope',
      () async {
        final h = Harness(role: role);
        final m = await h.controller();
        expect(m.snapshot!.personName, 'Әлия Қасымова');
        expect(h.reads, 1);
        expect(h.paths, [
          'GET /api/auth/me',
          'GET /api/operations/my-calendar?month=2026-11',
        ]);
      },
    );
  }
  test('no personId means no calendar request', () async {
    final h = Harness(person: null);
    final m = await h.controller();
    expect(h.reads, 0);
    expect(m.hasPerson, false);
  });
  test(
    'default company month crosses UTC year while date-days do not shift',
    () async {
      final h = Harness();
      final m = await h.controller(now: DateTime.parse('2026-12-31T20:30:00Z'));
      expect(m.month.key, '2027-01');
      expect(m.selected, '2027-01-01');
    },
  );
  test(
    'month change clamps selected day for leap and non-leap February',
    () async {
      final h = Harness();
      final m = await h.controller(now: DateTime.utc(2024, 1, 31));
      await m.selectMonth(CalendarMonth('2024-02'));
      expect(m.selected, '2024-02-29');
      await m.selectMonth(CalendarMonth('2025-02'));
      expect(m.selected, '2025-02-28');
    },
  );
  test(
    'weekly navigation fetches next month without losing selected weekday',
    () async {
      final h = Harness();
      final m = await h.controller(now: DateTime.utc(2026, 12, 31));
      m.setMode(CalendarMode.week);
      await m.moveWeek(1);
      expect(m.selected, '2027-01-07');
      expect(m.month.key, '2027-01');
      expect(m.mode, CalendarMode.week);
    },
  );
  test('out-of-order month responses cannot replace current month', () async {
    final h = Harness();
    final m = await h.controller();
    h.gates['2026-12'] = Completer<http.Response>();
    h.gates['2027-01'] = Completer<http.Response>();
    final december = m.selectMonth(CalendarMonth('2026-12'));
    final january = m.selectMonth(CalendarMonth('2027-01'));
    h.gates['2027-01']!.complete(json(response('2027-01')));
    await january;
    h.gates['2026-12']!.complete(json(response('2026-12')));
    await december;
    expect(m.month.key, '2027-01');
    expect(
      m.snapshot!.days.keys.every((day) => day.startsWith('2027-01')),
      true,
    );
  });
  test('duplicate GET and same-month selection are blocked', () async {
    final h = Harness();
    h.gates['2026-11'] = Completer<http.Response>();
    final m = await h.controller();
    await m.load();
    await m.selectMonth(CalendarMonth('2026-11'));
    expect(h.reads, 1);
    h.gates['2026-11']!.complete(json(response('2026-11')));
    await settle();
  });
  for (final status in [403, 404, 409, 500]) {
    test('API $status is explicit and retry is only GET', () async {
      final h = Harness()..status = status;
      final m = await h.controller();
      expect(m.failure, isNotNull);
      expect(m.snapshot, isNull);
      expect(h.reads, 1);
      h.status = 200;
      await m.load();
      expect(m.snapshot, isNotNull);
      expect(h.paths.every((p) => p.startsWith('GET ')), true);
    });
  }
  test(
    'network failure discards old snapshot without inventing shifts',
    () async {
      final h = Harness();
      final m = await h.controller();
      h.network = true;
      await m.load();
      expect(m.snapshot, isNull);
      expect(m.failure!.kind, ApiErrorKind.network);
    },
  );
  test('401 logs out and clears calendar', () async {
    final h = Harness()..status = 401;
    final m = await h.controller();
    expect(h.session.phase, SessionPhase.signedOut);
    expect(m.snapshot, isNull);
  });
  for (final mode in ['background', 'local-lock', 'logout']) {
    test('late month response after $mode is discarded', () async {
      final h = Harness();
      h.gates['2026-11'] = Completer<http.Response>();
      final m = await h.controller();
      if (mode == 'background') h.session.setActive(false);
      if (mode == 'local-lock') h.session.setLocalBlocked(true);
      if (mode == 'logout') await h.session.logout();
      h.gates['2026-11']!.complete(json(response('2026-11')));
      await settle();
      expect(m.snapshot, isNull);
      expect(m.ready, false);
    });
  }
  test('resume preserves own month/day/mode and reloads after me', () async {
    final h = Harness();
    final m = await h.controller();
    await m.selectMonth(CalendarMonth('2024-02'));
    m.selectDay('2024-02-29');
    m.setMode(CalendarMode.month);
    h.session.setActive(false);
    h.session.setActive(true);
    await settle();
    expect(m.month.key, '2024-02');
    expect(m.selected, '2024-02-29');
    expect(m.mode, CalendarMode.month);
    expect(m.snapshot, isNotNull);
  });
  test(
    'account B cannot inherit selected month, day or old calendar',
    () async {
      final h = Harness();
      final m = await h.controller();
      await m.selectMonth(CalendarMonth('2024-02'));
      m.setMode(CalendarMode.month);
      await h.session.logout();
      h.account = 'B';
      h.person = null;
      await h.session.login('B', 'fixture');
      await settle();
      expect(m.month.key, '2026-11');
      expect(m.mode, CalendarMode.agenda);
      expect(m.snapshot, isNull);
    },
  );
  test('task open blocks duplicate and refreshes only after return', () async {
    final h = Harness();
    final m = await h.controller();
    final task = m.snapshot!.days['2026-11-01']!.tasks.first;
    final gate = Completer<Object?>();
    final opened = m.openTask(task, (_) => gate.future);
    var duplicate = false;
    await m.openTask(task, (_) async {
      duplicate = true;
      return null;
    });
    expect(duplicate, false);
    expect(h.reads, 1);
    gate.complete(const ApiFailure(ApiErrorKind.notFound));
    await opened;
    expect(h.reads, 2);
    expect(m.notice, contains('не найден'));
    expect(m.snapshot!.days['2026-11-01']!.tasks.length, 3);
  });
  for (final width in [320.0, 360.0, 390.0, 430.0, 768.0]) {
    for (final scale in [1.0, 1.3, 2.0]) {
      for (final dark in [false, true]) {
        testWidgets('calendar layout $width/$scale/dark=$dark in all modes', (
          tester,
        ) async {
          final m = await mount(
            tester,
            Harness(),
            width: width,
            scale: scale,
            dark: dark,
          );
          expect(find.byType(AppRootNavigation), findsNothing);
          for (final mode in CalendarMode.values) {
            m.setMode(mode);
            await tester.pumpAndSettle();
            expect(
              m.scrollOffset,
              closeTo(0, 1),
              reason: 'Mode change should reset scroll',
            );
            expect(
              tester
                  .state<ScrollableState>(find.byType(Scrollable).first)
                  .position
                  .pixels,
              closeTo(0, 1),
              reason: 'Mode change should reset visible list: $mode',
            );
            expect(tester.takeException(), isNull);
            if (width == 320 || width == 390) {
              await capture(
                tester,
                'calendar-${mode.name}-${width.toInt()}-$scale-${dark ? 'dark' : 'light'}',
              );
            }
            await scrollTo(tester, find.byKey(const ValueKey('task:task3')));
            expect(tester.getTopLeft(find.byType(AppBar)).dy, closeTo(0, 1));
            expect(tester.takeException(), isNull);
            if (width == 320 &&
                scale == 2 &&
                dark &&
                mode != CalendarMode.agenda) {
              await capture(
                tester,
                'calendar-${mode.name}-selected-day-bottom',
              );
            }
          }
        });
      }
    }
  }
  for (final state in [
    'loading',
    'unlinked',
    'empty-people',
    'empty',
    'offline',
    '403',
    '404',
    '409',
    '500',
  ]) {
    testWidgets('calendar state $state at 320/200%/dark', (tester) async {
      final h = Harness(person: state == 'unlinked' ? null : personId);
      if (state == 'loading') h.gates['2026-11'] = Completer<http.Response>();
      if (state == 'empty-people') h.emptyPeople = true;
      if (state == 'empty') h.empty = true;
      if (state == 'offline') h.network = true;
      if (int.tryParse(state) != null) h.status = int.parse(state);
      await mount(tester, h, width: 320, scale: 2, dark: true);
      expect(tester.takeException(), isNull);
      await capture(tester, 'state-$state');
      if (state == 'loading') {
        await tester.pumpWidget(const SizedBox.shrink());
        h.gates['2026-11']!.complete(json(response('2026-11')));
        await tester.pump();
        expect(tester.takeException(), isNull);
      }
    });
  }
  testWidgets('month picker scrolls and cancellation keeps selection', (
    tester,
  ) async {
    final m = await mount(tester, Harness(), width: 320, scale: 2, dark: true);
    await tester.tap(find.text('Ноябрь 2026'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Отмена'));
    await tester.pumpAndSettle();
    await capture(tester, 'month-picker');
    await tester.tap(find.text('Отмена'));
    await tester.pumpAndSettle();
    expect(m.month.key, '2026-11');
    expect(find.text('Выбрать месяц'), findsNothing);
    expect(tester.takeException(), isNull);
  });
  testWidgets('month grid selects leap day and shows no invented data', (
    tester,
  ) async {
    final m = await mount(tester, Harness());
    await m.selectMonth(CalendarMonth('2024-02'));
    m.setMode(CalendarMode.month);
    await tester.pumpAndSettle();
    await scrollTo(tester, find.byKey(const ValueKey('grid:2024-02-29')));
    await tester.tap(find.byKey(const ValueKey('grid:2024-02-29')));
    await tester.pumpAndSettle();
    expect(m.selected, '2024-02-29');
    expect(m.selectedDay.date, '2024-02-29');
  });
  testWidgets(
    'real router calendar task placeholder return refreshes without mutation',
    (tester) async {
      final h = Harness();
      final m = await mount(tester, h, app: true);
      m.setMode(CalendarMode.month);
      m.selectDay(m.month.day(1));
      await tester.pumpAndSettle();
      await scrollTo(tester, find.byKey(const ValueKey('task:task1')));
      await tester.tap(find.byKey(const ValueKey('task:task1')));
      await tester.pumpAndSettle();
      expect(
        GoRouterState.of(tester.element(find.byType(Scaffold).last)).uri.path,
        '/work/tasks/task1',
      );
      await tester.pageBack();
      await tester.pumpAndSettle();
      expect(find.byType(CalendarView), findsOneWidget);
      expect(h.reads, 2);
      expect(h.paths.every((p) => p.startsWith('GET ')), true);
    },
  );
  testWidgets('cold calendar system Back returns to Work', (tester) async {
    await mount(tester, Harness(), app: true);
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(
      GoRouterState.of(tester.element(find.byType(Scaffold).last)).uri.path,
      '/work',
    );
  });
}
