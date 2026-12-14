import 'dart:async';
import 'dart:convert';
import 'package:as_connect_mobile/app/app.dart';
import 'package:as_connect_mobile/core/network/api_client.dart';
import 'package:as_connect_mobile/core/session/auth_repository.dart';
import 'package:as_connect_mobile/core/session/session_controller.dart';
import 'package:as_connect_mobile/core/theme/app_theme.dart';
import 'package:as_connect_mobile/features/tasks/tasks_controller.dart';
import 'package:as_connect_mobile/features/tasks/tasks_model.dart';
import 'package:as_connect_mobile/features/tasks/tasks_view.dart';
import 'package:as_connect_mobile/features/attention/attention_controller.dart';
import 'package:as_connect_mobile/features/calendar/calendar_controller.dart';
import 'package:as_connect_mobile/shared/widgets/app_root_navigation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;
import 'support/session_fixtures.dart' as f;

const personId = 'b430d4f1-48ba-422d-8059-04ef4cbbdbf1';
String taskId(int i) =>
    'b430d4f1-48ba-422d-8059-${i.toString().padLeft(12, '0')}';
Map<String, Object?> task(
  int i, {
  String status = 'Назначено',
  String? due = '2026-11-27T00:00:00Z',
  bool self = false,
  String creator = 'A',
}) => {
  'id': taskId(i),
  'title': 'Задача $i',
  'text': 'Әлия Қасымова · Проверить рабочие данные и подготовить материалы.',
  'priority': i == 1 ? 'Высокий' : 'Средний',
  'dueDate': due,
  'status': 'В работе',
  'selfAssigned': self,
  'creatorId': creator,
  'creator': {'id': creator, 'name': 'Постановщик'},
  'assignments': self
      ? []
      : [
          {
            'id': 'a$i',
            'personId': personId,
            'status': status,
            'person': {'id': personId, 'name': 'Әлия Қасымова'},
          },
          {
            'id': 'b$i',
            'personId': 'other',
            'status': 'Назначено',
            'person': {'id': 'other', 'name': 'Другой исполнитель'},
          },
        ],
};
List<Map<String, Object?>> samples() => [
  task(1, due: '2026-11-26T23:00:00Z'),
  task(2, status: 'В работе'),
  task(3, due: '2026-11-30T00:00:00Z'),
  task(4, due: null),
  task(5, status: 'Выполнено'),
  task(6, status: 'Новый статус'),
];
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
      requests.add(
        '${r.method} ${r.url.path}${r.url.hasQuery ? '?${r.url.query}' : ''}',
      );
      final user = {...f.userJson(account, role: role), 'personId': person};
      if (r.url.path.endsWith('/me')) return json(user);
      if (r.url.path.endsWith('/login')) {
        return json({'access_token': 'token-$account', 'user': user}, 201);
      }
      if (r.method == 'PATCH') {
        patches++;
        body = jsonDecode(r.body) as Map;
        if (patchGate != null) return patchGate!.future;
        if (patchNetwork) throw StateError('private transport');
        if (patchStatus != 200) return json({}, patchStatus);
        final id = r.url.pathSegments[r.url.pathSegments.length - 2];
        final row = items.firstWhere((t) => t['id'] == id);
        if (row['selfAssigned'] == true) {
          row['status'] = body!['status'];
        } else {
          for (final raw in row['assignments'] as List) {
            if ((raw as Map)['personId'] == person) {
              raw['status'] = body!['status'];
            }
          }
        }
        return json(badPatch ? {'unexpected': true} : row);
      }
      if (r.url.path.endsWith('/attention')) {
        attentionReads++;
        return json({'items': [], 'checkedAt': '2026-11-27T12:00:00Z'});
      }
      if (r.url.path.endsWith('/my-calendar')) {
        calendarReads++;
        return json({
          'people': [],
          'plans': [],
          'calendar': [],
          'absences': [],
          'tasks': [],
        });
      }
      if (!r.url.path.endsWith('/global-tasks')) {
        return json({'id': person, 'position': 'Специалист'});
      }
      reads++;
      if (readGate != null) return readGate!.future;
      if (network) throw StateError('private transport');
      return json(items, readStatus);
    });
  }
  final String role;
  String account = 'A';
  String? person;
  late final SessionController session;
  final requests = <String>[];
  int reads = 0,
      patches = 0,
      readStatus = 200,
      patchStatus = 200,
      attentionReads = 0,
      calendarReads = 0,
      invalidations = 0;
  bool network = false, patchNetwork = false, badPatch = false;
  Map? body;
  Completer<http.Response>? readGate, patchGate;
  List<Map<String, Object?>> items = samples();
  Future<TasksController> controller({
    bool activate = true,
    VoidCallback? onChanged,
  }) async {
    await session.restore();
    final model = TasksController(
      session,
      now: () => DateTime.utc(2026, 11, 27, 12),
      onDataChanged: () {
        invalidations++;
        onChanged?.call();
      },
    );
    addTearDown(model.dispose);
    if (activate) {
      model.activate();
      await settle();
    }
    return model;
  }
}

Future<TasksController> mount(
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
  TasksController? model;
  if (!app) model = await h.controller(activate: false);
  await tester.pumpWidget(
    RepaintBoundary(
      key: const ValueKey('capture'),
      child: app
          ? AsConnectApp(
              config: f.testConfig,
              session: h.session,
              initialLocation: '/work/tasks',
            )
          : MaterialApp(
              debugShowCheckedModeBanner: false,
              theme: AppTheme.light(),
              darkTheme: AppTheme.dark(),
              home: TasksView(
                controller: model!,
                onBack: () {},
                onNavigate: (_) async => null,
              ),
            ),
    ),
  );
  await tester.pumpAndSettle();
  return model ?? tester.widget<TasksView>(find.byType(TasksView)).controller;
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
  if (const bool.fromEnvironment('CAPTURE_S22')) {
    await expectLater(
      find.byKey(const ValueKey('capture')),
      matchesGoldenFile('../../outputs/mobile/S22/$name.png'),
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
  final user = SessionUser.parse({...f.userJson('A'), 'personId': personId});
  test(
    'personal status uses own assignment, not overall task or other assignees',
    () {
      final value = MineTask.parse(task(1, status: 'Назначено'), user)!;
      expect(value.status, 'Назначено');
      expect(value.assignments.length, 2);
      expect(value.assignments[1].status, 'Назначено');
      expect(value.nextStatus, 'В работе');
    },
  );
  test(
    'own self task works without personId and has precedence over assignment',
    () {
      final self = {...task(1, self: true), 'status': 'Выполнено'};
      final unlinked = SessionUser.parse(f.userJson('A'));
      expect(MineTask.parse(self, unlinked)!.status, 'Выполнено');
      expect(MineTask.parse({...self, 'creatorId': 'B'}, unlinked), isNull);
    },
  );
  test('mine filter never includes unrelated assignments', () {
    final raw = task(1);
    raw['assignments'] = [
      {
        'personId': 'other',
        'status': 'В работе',
        'person': {'id': 'other', 'name': 'Other'},
      },
    ];
    expect(MineTask.parseList([raw], user), isEmpty);
  });
  test(
    'day deadline never shifts at late UTC time; unknown state is not done/overdue',
    () {
      final value = MineTask.parse(task(1, due: '2026-11-27T23:59:59Z'), user)!;
      expect(value.dueDay, '2026-11-27');
      expect(value.overdue('2026-11-27'), false);
      final unknown = MineTask.parse(
        task(1, status: 'Новый статус', due: '2026-01-01'),
        user,
      )!;
      expect(unknown.nextStatus, isNull);
      expect(unknown.done, false);
      expect(unknown.group('2026-11-27'), TaskGroup.unknown);
    },
  );
  test('only forward transitions exist, completed cannot be unchecked', () {
    expect(
      MineTask.parse(task(1, status: 'В работе'), user)!.nextStatus,
      'Выполнено',
    );
    expect(
      MineTask.parse(task(1, status: 'Выполнено'), user)!.nextStatus,
      isNull,
    );
  });
  test(
    'periods have explicit day/week scope, without no-deadline in daily progress',
    () {
      final value = MineTask.parse(task(1, due: '2026-12-31'), user)!;
      expect(value.inPeriod(TaskPeriod.week, '2027-01-01'), true);
      expect(value.inPeriod(TaskPeriod.today, '2026-12-31'), true);
      expect(
        MineTask.parse(
          task(2, due: null),
          user,
        )!.inPeriod(TaskPeriod.today, '2026-12-31'),
        false,
      );
    },
  );
  for (final change in [
    'invalid-date',
    'wrong-person',
    'duplicate-person',
    'duplicate-task',
    'malformed-list',
  ]) {
    test('invalid $change fails safely', () {
      final raw = task(1);
      Object? data = [raw];
      if (change == 'invalid-date') raw['dueDate'] = '2026-02-30';
      if (change == 'wrong-person') {
        (((raw['assignments'] as List).first as Map)['person'] as Map)['id'] =
            'wrong';
      }
      if (change == 'duplicate-person') {
        (raw['assignments'] as List).add((raw['assignments'] as List).first);
      }
      if (change == 'duplicate-task') data = [raw, raw];
      if (change == 'malformed-list') data = {};
      expect(() => MineTask.parseList(data, user), throwsA(isA<ApiFailure>()));
    });
  }
  test('invalid task IDs cannot mutate or become a create route', () {
    for (final id in ['new', 'bad/id', 'x&redirect=evil']) {
      final raw = {...task(1), 'id': id};
      final value = MineTask.parse(raw, user)!;
      expect(value.nextStatus, isNull);
      expect(value.target(user), isNull);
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
      '$role always loads scope mine, without invented tasks permission',
      () async {
        final h = Harness(role: role);
        final m = await h.controller();
        expect(m.tasks!.length, 6);
        expect(h.requests, [
          'GET /api/auth/me',
          'GET /api/global-tasks?scope=mine',
        ]);
      },
    );
  }
  test(
    'progress counts real selected period and does not count others completion',
    () async {
      final h = Harness();
      final m = await h.controller();
      expect(m.visible.length, 6);
      expect(m.completed, 1);
      m.setPeriod(TaskPeriod.today);
      expect(m.visible.length, 3);
      expect(m.completed, 1);
    },
  );
  test('PATCH confirmation updates only own assignment and progress', () async {
    final h = Harness();
    final m = await h.controller();
    final active = m.tasks!.firstWhere((t) => t.id == taskId(2));
    await m.changeStatus(active);
    expect(h.patches, 1);
    expect(h.body, {'status': 'Выполнено'});
    expect(m.completed, 2);
    expect(h.reads, 2);
    expect(
      m.tasks!.firstWhere((t) => t.id == taskId(2)).assignments[1].status,
      'Назначено',
    );
    expect(h.invalidations, greaterThan(0));
  });
  test('double tap is blocked and pending PATCH is never optimistic', () async {
    final h = Harness();
    final m = await h.controller();
    h.patchGate = Completer<http.Response>();
    final row = m.tasks![0];
    final saving = m.changeStatus(row);
    await settle();
    await m.changeStatus(row);
    expect(h.patches, 1);
    expect(m.tasks![0].status, 'Назначено');
    h.patchGate!.complete(json({}, 400));
    await saving;
    expect(m.tasks![0].status, 'Назначено');
    expect(m.uncertain, isEmpty);
  });
  for (final code in [400, 403, 404, 409, 429]) {
    test(
      'definite PATCH $code failure leaves prior server status and safe retry after GET',
      () async {
        final h = Harness();
        final m = await h.controller();
        h.patchStatus = code;
        await m.changeStatus(m.tasks![0]);
        expect(h.patches, 1);
        expect(m.tasks![0].status, 'Назначено');
        expect(m.rowErrors, isNotEmpty);
        expect(m.uncertain, isEmpty);
        expect(h.reads, 2);
      },
    );
  }
  for (final mode in ['network', 'server', 'malformed']) {
    test(
      'uncertain $mode blocks replay until desired server status is observed',
      () async {
        final h = Harness();
        final m = await h.controller();
        final row = m.tasks![0];
        h.patchNetwork = mode == 'network';
        h.patchStatus = mode == 'server' ? 500 : 200;
        h.badPatch = mode == 'malformed';
        if (mode == 'malformed') h.patchGate = Completer<http.Response>();
        final saving = m.changeStatus(row);
        if (mode == 'malformed') {
          await settle();
          h.patchGate!.complete(json({'bad': true}));
        }
        await saving;
        expect(m.uncertain[row.id], 'В работе');
        await m.changeStatus(m.tasks![0]);
        expect(h.patches, 1);
        ((h.items.first['assignments'] as List).first as Map)['status'] =
            'В работе';
        await m.load();
        expect(m.uncertain, isEmpty);
        expect(h.patches, 1);
        expect(m.notice, 'Текущий статус проверен на сервере.');
      },
    );
  }
  test(
    'background abort cannot publish late success or silently resend PATCH',
    () async {
      final h = Harness();
      final m = await h.controller();
      h.patchGate = Completer<http.Response>();
      final row = m.tasks![0];
      final saving = m.changeStatus(row);
      await settle();
      h.session.setActive(false);
      expect(m.tasks, isNull);
      h.session.setActive(true);
      await settle();
      h.patchGate!.complete(json(task(1, status: 'В работе')));
      await saving;
      expect(m.tasks![0].status, 'Назначено');
      expect(m.uncertain, isNotEmpty);
      expect(h.patches, 1);
    },
  );
  test(
    'account B never receives old PATCH response or pending marker',
    () async {
      final h = Harness();
      final m = await h.controller();
      h.patchGate = Completer<http.Response>();
      final saving = m.changeStatus(m.tasks![0]);
      await settle();
      await h.session.logout();
      h.account = 'B';
      h.person = null;
      h.items = [];
      await h.session.login('B', 'fixture');
      await settle();
      h.patchGate!.complete(json(task(1, status: 'В работе')));
      await saving;
      expect(m.tasks, isEmpty);
      expect(m.uncertain, isEmpty);
      expect(m.notice, isNull);
    },
  );
  test(
    'status changes invalidate existing attention/calendar snapshots',
    () async {
      final h = Harness();
      await h.session.restore();
      final a = AttentionController(h.session),
          c = CalendarController(h.session);
      addTearDown(a.dispose);
      addTearDown(c.dispose);
      a.activate();
      c.activate();
      await settle();
      final m = TasksController(
        h.session,
        now: () => DateTime.utc(2026, 11, 27),
        onDataChanged: () {
          a.invalidate();
          c.invalidate();
        },
      );
      addTearDown(m.dispose);
      m.activate();
      await settle();
      await m.changeStatus(m.tasks![0]);
      await settle();
      expect(h.attentionReads, greaterThan(1));
      expect(h.calendarReads, greaterThan(1));
      expect(a.snapshot, isNotNull);
      expect(c.snapshot, isNotNull);
    },
  );
  for (final code in [403, 404, 409, 500]) {
    test('list $code has explicit safe GET retry', () async {
      final h = Harness()..readStatus = code;
      final m = await h.controller();
      expect(m.failure, isNotNull);
      h.readStatus = 200;
      await m.load();
      expect(m.tasks!.length, 6);
      expect(h.patches, 0);
    });
  }
  test('401 after PATCH uses common logout without success display', () async {
    final h = Harness();
    final m = await h.controller();
    h.patchStatus = 401;
    await m.changeStatus(m.tasks![0]);
    expect(h.session.phase, SessionPhase.signedOut);
    expect(m.tasks, isNull);
    expect(m.notice, isNull);
  });
  test('offline GET clears no-store snapshot', () async {
    final h = Harness();
    final m = await h.controller();
    h.network = true;
    await m.load();
    expect(m.tasks, isNull);
    expect(m.failure!.kind, ApiErrorKind.network);
  });
  for (final action in ['background', 'local-lock', 'logout']) {
    test('late list after $action is discarded', () async {
      final h = Harness();
      h.readGate = Completer<http.Response>();
      final m = await h.controller();
      if (action == 'background') h.session.setActive(false);
      if (action == 'local-lock') h.session.setLocalBlocked(true);
      if (action == 'logout') await h.session.logout();
      h.readGate!.complete(json(samples()));
      await settle();
      expect(m.tasks, isNull);
    });
  }
  test('detail return refreshes list without completing the task', () async {
    final h = Harness();
    final m = await h.controller();
    await m.open(
      m.tasks![0],
      (_) async => const ApiFailure(ApiErrorKind.notFound),
    );
    expect(h.reads, 2);
    expect(h.patches, 0);
    expect(m.notice, contains('не найден'));
  });
  for (final width in [320.0, 360.0, 390.0, 430.0, 768.0]) {
    for (final scale in [1.0, 1.3, 2.0]) {
      for (final dark in [false, true]) {
        testWidgets('tasks layout $width/$scale/dark=$dark', (tester) async {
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
              'tasks-${width.toInt()}-$scale-${dark ? 'dark' : 'light'}';
          if (width == 320 || width == 390) await capture(tester, name);
          await scrollTo(
            tester,
            find.text('Этот статус пока не поддерживает изменение.'),
          );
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
    'empty-day',
    'offline',
    '403',
    '404',
    '409',
    '500',
    'mutation-error',
    'uncertain',
  ]) {
    testWidgets('tasks state $state at 320/200%/dark', (tester) async {
      final h = Harness();
      if (state == 'loading') h.readGate = Completer<http.Response>();
      if (state == 'empty' || state == 'empty-day') h.items = [];
      if (state == 'offline') h.network = true;
      if (int.tryParse(state) != null) h.readStatus = int.parse(state);
      final m = await mount(tester, h, width: 320, scale: 2, dark: true);
      if (state == 'empty-day') {
        m.setPeriod(TaskPeriod.today);
        await tester.pumpAndSettle();
      }
      if (state == 'mutation-error' || state == 'uncertain') {
        h.patchStatus = state == 'mutation-error' ? 400 : 500;
        await m.changeStatus(m.tasks![0]);
        await tester.pumpAndSettle();
      }
      expect(tester.takeException(), isNull);
      await capture(tester, 'state-$state');
      if (state == 'loading') {
        await tester.pumpWidget(const SizedBox.shrink());
        h.readGate!.complete(json(samples()));
        await tester.pump();
        expect(tester.takeException(), isNull);
      }
    });
  }
  testWidgets('failed checkbox does not remain checked or increase progress', (
    tester,
  ) async {
    final h = Harness();
    final m = await mount(tester, h);
    h.patchStatus = 400;
    final checkbox = find.byKey(ValueKey('complete:${taskId(2)}'));
    await scrollTo(tester, checkbox);
    await tester.tap(checkbox);
    await tester.pumpAndSettle();
    expect(m.completed, 1);
    await scrollTo(tester, checkbox);
    expect(tester.widget<Checkbox>(checkbox).value, false);
    expect(h.patches, 1);
  });
  testWidgets('real router task -> S23 placeholder -> Back refreshes', (
    tester,
  ) async {
    final h = Harness();
    await mount(tester, h, app: true);
    await tester.tap(find.byKey(ValueKey('task:${taskId(1)}')));
    await tester.pumpAndSettle();
    expect(
      GoRouterState.of(tester.element(find.byType(Scaffold).last)).uri.path,
      '/work/tasks/${taskId(1)}',
    );
    await tester.pageBack();
    await tester.pumpAndSettle();
    expect(find.byType(TasksView), findsOneWidget);
    expect(h.reads, 2);
    expect(h.patches, 0);
  });
  testWidgets('cold tasks system Back returns to Work', (tester) async {
    await mount(tester, Harness(), app: true);
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(
      GoRouterState.of(tester.element(find.byType(Scaffold).last)).uri.path,
      '/work',
    );
  });
}
