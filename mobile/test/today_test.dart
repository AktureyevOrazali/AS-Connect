import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:as_connect_mobile/app/app.dart';
import 'package:as_connect_mobile/core/session/session_controller.dart';
import 'package:as_connect_mobile/core/theme/app_theme.dart';
import 'package:as_connect_mobile/features/today/today_controller.dart';
import 'package:as_connect_mobile/features/today/today_view.dart';
import 'package:as_connect_mobile/features/tasks/tasks_view.dart';
import 'package:as_connect_mobile/shared/widgets/app_root_navigation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;
import 'support/session_fixtures.dart' as f;

const personId = 'b430d4f1-48ba-422d-8059-04ef4cbbdbf1';
const taskId = 'b430d4f1-48ba-422d-8059-000000000001';
final rolePermissions =
    jsonDecode(
          File('../outputs/mobile/A01/permissions.json').readAsStringSync(),
        )
        as Map;
http.Response json(Object? value, [int code = 200]) => http.Response.bytes(
  utf8.encode(jsonEncode(value)),
  code,
  headers: {'content-type': 'application/json'},
);
Map<String, Object?> action(String id, String kind) => {
  'id': id,
  'kind': kind,
  'title': 'Действие $id',
  'detail': 'Данные действия',
  'href': '/unknown',
  'priority': 1,
  'date': '2026-11-27T00:00:00Z',
  'overdue': false,
  'dueToday': false,
};
Future<void> settle() async {
  for (var i = 0; i < 5; i++) {
    await Future<void>.delayed(Duration.zero);
  }
}

class Harness {
  Harness({this.role = 'NONE', this.person = personId}) {
    session = f.sessionFor(f.MemoryTokens('token-A'), (r) async {
      requests.add(
        '${r.method} ${r.url.path}${r.url.hasQuery ? '?${r.url.query}' : ''}',
      );
      final user = {
        ...f.userJson(
          account,
          role: role,
          permissions:
              permissions ?? (rolePermissions[role] as List).cast<String>(),
        ),
        'personId': person,
        'name': name,
      };
      if (r.url.path.endsWith('/me')) return json(user);
      if (r.url.path.endsWith('/login')) {
        return json({'access_token': 'token-$account', 'user': user}, 201);
      }
      if (r.method == 'PATCH') {
        patches++;
        taskStatus = (jsonDecode(r.body) as Map)['status'] as String;
        return json(task());
      }
      final key = r.url.path.endsWith('/attention')
          ? 'attention'
          : r.url.path.endsWith('/global-tasks')
          ? 'tasks'
          : r.url.path.endsWith('/my-calendar')
          ? 'calendar'
          : 'profile';
      counts[key] = (counts[key] ?? 0) + 1;
      if (gates.containsKey(key)) return gates[key]!.future;
      if (offline.contains(key)) throw StateError('private transport failure');
      return json(
        payload(key, r.url.queryParameters['month']),
        statuses[key] ?? 200,
      );
    });
  }
  String role, account = 'A', name = 'Әлия Қасымова', taskStatus = 'В работе';
  String? person;
  List<String>? permissions;
  late final SessionController session;
  DateTime now = DateTime.utc(2026, 11, 27, 12);
  bool zero = false, emptyPeople = false;
  int patches = 0;
  final requests = <String>[],
      counts = <String, int>{},
      statuses = <String, int>{},
      offline = <String>{};
  final gates = <String, Completer<http.Response>>{};
  Map<String, Object?> task() => {
    'id': taskId,
    'title': 'Проверить рабочие данные',
    'text': 'Подготовить материалы',
    'priority': 'Высокий',
    'status': 'В работе',
    'dueDate': '2026-11-27T23:00:00Z',
    'selfAssigned': false,
    'creatorId': 'leader',
    'creator': {'id': 'leader', 'name': 'Постановщик'},
    'assignments': [
      {
        'personId': person ?? personId,
        'status': taskStatus,
        'person': {'id': person ?? personId, 'name': 'Әлия Қасымова'},
      },
    ],
  };
  Object payload(String key, String? month) {
    if (key == 'attention') {
      return {
        'items': zero
            ? []
            : [
                action('sign', 'signature'),
                action('return', 'returned'),
                action('task', 'task'),
                action('advance', 'advance'),
                action('unknown', 'future-kind'),
              ],
        'checkedAt': '2026-11-27T12:00:00Z',
      };
    }
    if (key == 'tasks') return zero ? [] : [task()];
    if (key == 'calendar') {
      final day = '$month-27';
      return {
        'people': emptyPeople
            ? []
            : [
                {'id': person, 'name': 'Әлия Қасымова'},
              ],
        'plans': zero
            ? []
            : [
                {
                  'personId': person,
                  'date': '${day}T00:00:00Z',
                  'isWorking': true,
                  'workStart': '09:00',
                  'workEnd': '18:00',
                  'lunchStart': '13:00',
                  'lunchEnd': '14:00',
                  'creditHours': 8,
                  'reason': '',
                },
              ],
        'calendar': zero
            ? []
            : [
                {'personId': person, 'date': day, 'isWorking': true},
              ],
        'absences': zero
            ? []
            : [
                {'personId': person, 'date': day, 'kind': 'Командировка'},
              ],
        'tasks': zero
            ? []
            : [
                {
                  'id': taskId,
                  'title': 'Проверить рабочие данные',
                  'dueDate': '${day}T00:00:00Z',
                  'status': taskStatus,
                },
              ],
      };
    }
    return {'id': person, 'name': name, 'position': 'Специалист'};
  }

  Future<TodayController> controller({bool activate = true}) async {
    await session.restore();
    final m = TodayController(session, now: () => now);
    addTearDown(m.dispose);
    if (activate) {
      m.activate();
      await settle();
    }
    return m;
  }
}

Future<TodayController> mount(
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
  TodayController? model;
  if (!app) model = await h.controller(activate: false);
  await tester.pumpWidget(
    RepaintBoundary(
      key: const ValueKey('capture'),
      child: app
          ? AsConnectApp(
              config: f.testConfig,
              session: h.session,
              initialLocation: '/today',
            )
          : MaterialApp(
              debugShowCheckedModeBanner: false,
              theme: AppTheme.light(),
              darkTheme: AppTheme.dark(),
              home: Scaffold(
                body: TodayView(
                  controller: model!,
                  onNavigate: (_) async => null,
                ),
                bottomNavigationBar: AppRootNavigation(
                  selectedIndex: 0,
                  onSelected: (_) {},
                ),
              ),
            ),
    ),
  );
  await tester.pumpAndSettle();
  return model ?? tester.widget<TodayView>(find.byType(TodayView)).controller;
}

Future<void> scrollTo(WidgetTester tester, Finder finder) async {
  await tester.scrollUntilVisible(
    finder,
    260,
    scrollable: find.byType(Scrollable).first,
  );
  await tester.ensureVisible(finder);
  await tester.pumpAndSettle();
}

Future<void> capture(WidgetTester tester, String name) async {
  if (const bool.fromEnvironment('CAPTURE_S05')) {
    await expectLater(
      find.byKey(const ValueKey('capture')),
      matchesGoldenFile('../../outputs/mobile/S05/$name.png'),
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
    'ADMIN',
    'MANAGER',
    'BRANCH_DIRECTOR',
    'HR',
    'ACCOUNTING',
    'DEPUTY',
    'DIRECTOR',
  ]) {
    test('$role only requests personal sources and current month', () async {
      final h = Harness(role: role);
      final m = await h.controller();
      expect(m.ready, true);
      expect(h.requests, [
        'GET /api/auth/me',
        'GET /api/operations/attention',
        'GET /api/global-tasks?scope=mine',
        'GET /api/operations/my-calendar?month=2026-11',
      ]);
      expect(m.attention.value!.items.length, 5);
      expect(m.tasks.value!.length, 1);
      expect(m.day!.plan!.start, '09:00');
    });
  }
  test(
    'document counter is only signature/returned actions, never total queue',
    () async {
      final h = Harness();
      final m = await h.controller();
      expect(m.documentActions, 2);
      expect(m.taskActions, 1);
      expect(m.attention.value!.items.length, 5);
    },
  );
  test('zero queue has real zero and zero tasks do not divide', () async {
    final h = Harness()..zero = true;
    final m = await h.controller();
    expect(m.documentActions, 0);
    expect(m.taskActions, 0);
    expect(m.tasks.value, isEmpty);
    expect(m.completed, 0);
  });
  for (final key in ['attention', 'tasks', 'calendar']) {
    test(
      'partial $key error leaves other sections intact, retry only failed block',
      () async {
        final h = Harness();
        h.statuses[key] = 500;
        final m = await h.controller();
        expect(
          (key == 'attention'
              ? m.attention.failure
              : key == 'tasks'
              ? m.tasks.failure
              : m.calendar.failure),
          isNotNull,
        );
        if (key != 'attention') expect(m.attention.value, isNotNull);
        if (key != 'tasks') expect(m.tasks.value, isNotNull);
        if (key != 'calendar') expect(m.calendar.value, isNotNull);
        h.statuses[key] = 200;
        await (key == 'attention'
            ? m.loadAttention()
            : key == 'tasks'
            ? m.loadTasks()
            : m.loadCalendar());
        expect(h.counts[key], 2);
        for (final other in [
          'attention',
          'tasks',
          'calendar',
        ].where((v) => v != key)) {
          expect(h.counts[other], 1);
        }
      },
    );
  }
  test(
    'unlinked employee still gets personal tasks/attention, no calendar request',
    () async {
      final h = Harness(person: null);
      final m = await h.controller();
      expect(m.hasPerson, false);
      expect(h.counts['calendar'], isNull);
      expect(m.attention.value, isNotNull);
      expect(m.tasks.value, isNotNull);
    },
  );
  test('empty people does not substitute another employee', () async {
    final h = Harness()..emptyPeople = true;
    final m = await h.controller();
    expect(m.calendar.value!.linked, false);
    expect(m.day, isNull);
  });
  test('dashboard permission denied makes no data requests', () async {
    final h = Harness()..permissions = ['documents:self'];
    final m = await h.controller();
    expect(m.ready, false);
    expect(h.requests, ['GET /api/auth/me']);
  });
  test('profile name comes from me, no extra People/company query', () async {
    final h = Harness();
    final m = await h.controller();
    expect(m.name, 'Әлия Қасымова');
    expect(h.counts['profile'], isNull);
  });
  test('company timezone determines month across UTC year boundary', () async {
    final h = Harness()..now = DateTime.parse('2026-12-31T20:30:00Z');
    final m = await h.controller();
    expect(m.today, '2027-01-01');
    expect(h.requests.last, 'GET /api/operations/my-calendar?month=2027-01');
  });
  test(
    'pending attention does not delay tasks or calendar; refresh deduplicates',
    () async {
      final h = Harness();
      h.gates['attention'] = Completer<http.Response>();
      final m = await h.controller();
      expect(m.attention.loading, true);
      expect(m.tasks.value, isNotNull);
      expect(m.calendar.value, isNotNull);
      final refresh = m.refresh();
      await settle();
      expect(h.counts['attention'], 1);
      h.gates['attention']!.complete(json(h.payload('attention', null)));
      await refresh;
      expect(m.busy, false);
    },
  );
  for (final code in [403, 404, 409]) {
    test(
      'section API $code is explicit without clearing good sections',
      () async {
        final h = Harness();
        h.statuses['attention'] = code;
        final m = await h.controller();
        expect(m.attention.failure, isNotNull);
        expect(m.documentActions, isNull);
        expect(m.tasks.value, isNotNull);
        expect(h.session.authorized, true);
      },
    );
  }
  test(
    'offline failed block clears previous snapshot without fake zero',
    () async {
      final h = Harness();
      final m = await h.controller();
      h.offline.add('attention');
      await m.loadAttention();
      expect(m.attention.value, isNull);
      expect(m.documentActions, isNull);
      expect(m.tasks.value, isNotNull);
    },
  );
  for (final key in ['attention', 'tasks', 'calendar']) {
    test('$key 401 logs out, late other sections cannot publish', () async {
      final h = Harness();
      h.statuses[key] = 401;
      final m = await h.controller();
      expect(h.session.phase, SessionPhase.signedOut);
      expect(m.attention.value, isNull);
      expect(m.tasks.value, isNull);
      expect(m.calendar.value, isNull);
    });
  }
  for (final mode in ['background', 'local-lock', 'logout']) {
    test('late sections after $mode are discarded', () async {
      final h = Harness();
      for (final key in ['attention', 'tasks', 'calendar']) {
        h.gates[key] = Completer<http.Response>();
      }
      final m = await h.controller();
      if (mode == 'background') h.session.setActive(false);
      if (mode == 'local-lock') h.session.setLocalBlocked(true);
      if (mode == 'logout') await h.session.logout();
      for (final key in ['attention', 'tasks', 'calendar']) {
        h.gates[key]!.complete(json(h.payload(key, '2026-11')));
      }
      await settle();
      expect(m.attention.value, isNull);
      expect(m.tasks.value, isNull);
      expect(m.calendar.value, isNull);
    });
  }
  test(
    'resume validates me and reloads personal blocks without POST',
    () async {
      final h = Harness();
      final m = await h.controller();
      m.scrollOffset = 120;
      h.session.setActive(false);
      h.session.setActive(true);
      await settle();
      expect(m.tasks.value, isNotNull);
      expect(h.counts['tasks'], 2);
      expect(m.scrollOffset, 120);
      expect(h.patches, 0);
    },
  );
  test('account B never receives late A snapshots/name or scroll', () async {
    final h = Harness();
    h.gates['attention'] = Completer<http.Response>();
    final m = await h.controller();
    m.scrollOffset = 100;
    await h.session.logout();
    h.account = 'B';
    h.name = 'Работник Б';
    h.person = null;
    final gate = h.gates.remove('attention')!;
    h.zero = true;
    await h.session.login('B', 'fixture');
    await settle();
    gate.complete(
      json({
        'items': [action('secret-A', 'signature')],
        'checkedAt': '2026-11-27T12:00:00Z',
      }),
    );
    await settle();
    expect(m.name, 'Работник Б');
    expect(m.attention.value!.items, isEmpty);
    expect(m.scrollOffset, 0);
    expect(m.calendar.value, isNull);
  });
  test(
    'navigation only allows implemented section routes and blocks double tap',
    () async {
      final h = Harness();
      final m = await h.controller();
      var calls = 0;
      for (final path in [
        '/work/advances/x/expenses/new',
        'https://evil',
        '/work/tasks/unknown',
      ]) {
        await m.open(path, (_) async {
          calls++;
          return null;
        });
      }
      expect(calls, 0);
      final gate = Completer<Object?>();
      final opening = m.open('/work/tasks', (_) {
        calls++;
        return gate.future;
      });
      await m.open('/calendar', (_) async {
        calls++;
        return null;
      });
      expect(calls, 1);
      gate.complete(null);
      await opening;
      expect(h.counts['tasks'], 2);
    },
  );
  test('invalidation clears stale home and reloads active blocks', () async {
    final h = Harness();
    final m = await h.controller();
    h.zero = true;
    m.invalidate();
    await settle();
    expect(m.tasks.value, isEmpty);
    expect(m.documentActions, 0);
    expect(h.counts['tasks'], 2);
  });
  for (final width in [320.0, 360.0, 390.0, 430.0, 768.0]) {
    for (final scale in [1.0, 1.3, 2.0]) {
      for (final dark in [false, true]) {
        testWidgets('today layout $width/$scale/dark=$dark', (tester) async {
          await mount(
            tester,
            Harness(),
            width: width,
            scale: scale,
            dark: dark,
          );
          expect(find.byType(AppRootNavigation), findsOneWidget);
          expect(tester.takeException(), isNull);
          final name =
              'today-${width.toInt()}-$scale-${dark ? 'dark' : 'light'}';
          if (width == 320 || width == 390) await capture(tester, name);
          await scrollTo(tester, find.byKey(const ValueKey('today:/calendar')));
          expect(tester.takeException(), isNull);
          if (width == 320 || width == 390) {
            await capture(tester, '$name-bottom');
          }
        });
      }
    }
  }
  for (final state in [
    'zero',
    'partial-attention',
    'partial-tasks',
    'partial-calendar',
    'unlinked',
    'empty-people',
    'loading',
    'offline',
    '403',
    '404',
    '409',
    'denied',
  ]) {
    testWidgets('today state $state at 320/200%/dark', (tester) async {
      final h = Harness(person: state == 'unlinked' ? null : personId);
      if (state == 'zero') h.zero = true;
      if (state == 'empty-people') h.emptyPeople = true;
      if (state.startsWith('partial-')) h.statuses[state.substring(8)] = 500;
      if (state == 'offline') h.offline.add('attention');
      if (int.tryParse(state) != null) {
        h.statuses['attention'] = int.parse(state);
      }
      if (state == 'denied') h.permissions = [];
      if (state == 'loading') {
        for (final key in ['attention', 'tasks', 'calendar']) {
          h.gates[key] = Completer<http.Response>();
        }
      }
      await mount(tester, h, width: 320, scale: 2, dark: true);
      expect(tester.takeException(), isNull);
      if (state == 'unlinked' ||
          state == 'empty-people' ||
          state == 'partial-calendar') {
        await scrollTo(tester, find.byKey(const ValueKey('today:/calendar')));
      }
      await capture(tester, 'state-$state');
      if (state == 'loading') {
        await tester.pumpWidget(const SizedBox.shrink());
        for (final key in ['attention', 'tasks', 'calendar']) {
          h.gates[key]!.complete(json(h.payload(key, '2026-11')));
        }
        await tester.pump();
        expect(tester.takeException(), isNull);
      }
    });
  }
  testWidgets(
    'document chooser is available; future expense operation remains disabled',
    (tester) async {
      await mount(tester, Harness());
      await scrollTo(tester, find.text('Создать документ'));
      expect(
        tester
            .widget<TextButton>(
              find.widgetWithText(TextButton, 'Создать документ'),
            )
            .onPressed,
        isNotNull,
      );
      expect(
        tester
            .widget<TextButton>(
              find.widgetWithText(TextButton, 'Добавить расход'),
            )
            .onPressed,
        isNull,
      );
      expect(find.text('Выберите тип будущего документа.'), findsOneWidget);
    },
  );
  testWidgets(
    'no document permission hides quick operations without broad query',
    (tester) async {
      final h = Harness()..permissions = ['dashboard:personal'];
      await mount(tester, h);
      expect(find.text('Создать документ'), findsNothing);
      expect(
        h.requests.any(
          (r) => r.contains('/documents') || r.contains('/advances'),
        ),
        false,
      );
    },
  );
  testWidgets('pull to refresh reloads independent blocks', (tester) async {
    final h = Harness();
    await mount(tester, h);
    await tester.drag(find.byType(ListView), const Offset(0, 500));
    await tester.pumpAndSettle();
    expect(h.counts['attention'], 2);
    expect(h.counts['tasks'], 2);
    expect(h.counts['calendar'], 2);
  });
  testWidgets('home -> tasks status change -> Back updates home summary', (
    tester,
  ) async {
    final h = Harness();
    final m = await mount(tester, h, app: true);
    await scrollTo(tester, find.byKey(const ValueKey('today:/work/tasks')));
    await tester.tap(find.byKey(const ValueKey('today:/work/tasks')));
    await tester.pumpAndSettle();
    final tasks = tester.widget<TasksView>(find.byType(TasksView)).controller;
    await tasks.changeStatus(tasks.tasks!.first);
    await tester.pumpAndSettle();
    expect(h.patches, 1);
    await tester.pageBack();
    await tester.pumpAndSettle();
    expect(find.byType(TodayView), findsOneWidget);
    expect(m.completed, 1);
    expect(m.tasks.value!.single.status, 'Выполнено');
    expect(find.byType(AppRootNavigation), findsOneWidget);
  });
  for (final path in ['/attention', '/calendar', '/profile']) {
    testWidgets('home opens implemented $path and returns', (tester) async {
      await mount(tester, Harness(), app: true);
      final link = find.byKey(ValueKey('today:$path'));
      await scrollTo(tester, link);
      await tester.tap(link);
      await tester.pumpAndSettle();
      expect(
        GoRouterState.of(tester.element(find.byType(Scaffold).last)).uri.path,
        path,
      );
      await tester.pageBack();
      await tester.pumpAndSettle();
      expect(find.byType(TodayView), findsOneWidget);
    });
  }
}
