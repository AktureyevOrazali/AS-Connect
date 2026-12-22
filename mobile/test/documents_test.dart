import 'dart:async';
import 'dart:convert';
import 'package:as_connect_mobile/app/app.dart';
import 'package:as_connect_mobile/core/network/api_client.dart';
import 'package:as_connect_mobile/core/session/session_controller.dart';
import 'package:as_connect_mobile/core/theme/app_theme.dart';
import 'package:as_connect_mobile/features/documents/documents_model.dart';
import 'package:as_connect_mobile/features/documents/documents_controller.dart';
import 'package:as_connect_mobile/features/documents/documents_view.dart';
import 'package:as_connect_mobile/shared/widgets/app_root_navigation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'support/session_fixtures.dart' as f;

String id(int n) => 'b430d4f1-48ba-422d-8059-${n.toString().padLeft(12, '0')}';
http.Response json(Object? value, [int status = 200]) => http.Response.bytes(
  utf8.encode(jsonEncode(value)),
  status,
  headers: {'content-type': 'application/json'},
);
Map<String, Object?> doc(
  int n, {
  String author = 'A',
  String status = 'Черновик',
  String type = 'LETTER',
  bool canAct = false,
  bool rejected = false,
}) => {
  'id': id(n),
  'authorId': author,
  'author': {
    'id': author,
    'name': author == 'A' ? 'Әлия Қасымова' : 'Басқа автор',
  },
  'personId': 'person-$author',
  'departmentId': 'department-1',
  'type': type,
  'status': status,
  'rejected': rejected,
  'stage': 0,
  'subject': 'Рабочие материалы №$n',
  'number': '024$n',
  'date': '2026-11-27T00:00:00Z',
  'amount': 85000.50,
  'createdAt': '2026-11-27T00:00:00Z',
  'updatedAt': '2026-11-27T01:00:00Z',
  'approverId': 'principal',
  'approvalAccess': {
    'canAct': canAct,
    if (canAct) 'actingFor': {'id': 'principal', 'name': 'Руководитель'},
  },
  'approvalSteps': [
    {
      'position': 2,
      'userId': 'principal',
      'state': 'pending',
      'user': {'name': 'Согласующий', 'role': 'MANAGER'},
    },
    {
      'position': 1,
      'userId': 'earlier',
      'state': 'signed',
      'user': {'name': 'Автор', 'role': 'NONE'},
    },
  ],
};
Future<void> settle() async {
  for (var i = 0; i < 6; i++) {
    await Future<void>.delayed(Duration.zero);
  }
}

class Harness {
  Harness() {
    session = f.sessionFor(f.MemoryTokens('token-A'), (r) async {
      requests.add(r);
      final user = {
        ...f.userJson(account, role: role, permissions: permissions),
        'personId': person,
      };
      if (r.url.path.endsWith('/me')) return json(user);
      if (r.url.path.endsWith('/login')) {
        return json({'access_token': 'token-$account', 'user': user}, 201);
      }
      gets++;
      if (gate != null) return gate!.future;
      if (offline) throw StateError('private transport error');
      final q = r.url.queryParameters;
      return json(
        payload ??
            rows
                .where(
                  (d) =>
                      (!q.containsKey('type') || d['type'] == q['type']) &&
                      (!q.containsKey('status') || d['status'] == q['status']),
                )
                .toList(),
        code,
      );
    });
  }
  late final SessionController session;
  String account = 'A', role = 'NONE';
  String? person = 'person-A';
  List<String> permissions = ['documents:self', 'dashboard:personal'];
  final requests = <http.Request>[];
  List<Map<String, Object?>> rows = [
    doc(1),
    doc(2, author: 'other', status: 'На подпись', canAct: true),
    doc(3, status: 'Подписан'),
    doc(4, author: 'other', status: 'Новый статус', type: 'NEW_TYPE'),
  ];
  int gets = 0, code = 200;
  bool offline = false;
  Object? payload;
  Completer<http.Response>? gate;
  Future<DocumentsController> controller({bool activate = true}) async {
    await session.restore();
    final m = DocumentsController(session);
    addTearDown(m.dispose);
    if (activate) {
      m.activate();
      await settle();
    }
    return m;
  }
}

Future<DocumentsController> mount(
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
  final m = await h.controller(activate: false);
  await tester.pumpWidget(
    RepaintBoundary(
      key: const ValueKey('capture'),
      child: app
          ? AsConnectApp(
              config: f.testConfig,
              session: h.session,
              initialLocation: '/work/documents',
            )
          : MaterialApp(
              debugShowCheckedModeBanner: false,
              theme: AppTheme.light(),
              darkTheme: AppTheme.dark(),
              home: DocumentsView(controller: m, onBack: () {}),
            ),
    ),
  );
  if (pending) {
    await tester.pump();
  } else {
    await tester.pumpAndSettle();
  }
  return app
      ? tester.widget<DocumentsView>(find.byType(DocumentsView)).controller
      : m;
}

Future<void> capture(WidgetTester tester, String name) async {
  if (const bool.fromEnvironment('CAPTURE_S13')) {
    await expectLater(
      find.byKey(const ValueKey('capture')),
      matchesGoldenFile('../../outputs/mobile/S13/$name.png'),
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
    test(
      '$role requests server access array without analytics or inferred company scope',
      () async {
        final h = Harness()..role = role;
        final m = await h.controller();
        expect(m.items, hasLength(4));
        expect(m.visible.map((d) => d.id), [id(1), id(3)]);
        expect(h.requests.last.url.path, '/api/documents');
        expect(h.requests.last.url.hasQuery, false);
        expect(h.requests.last.method, 'GET');
      },
    );
  }
  test(
    'queue uses canAct delegation and never falls back to approver or role',
    () async {
      final h = Harness()
        ..rows = [
          doc(1, status: 'На подпись', canAct: true),
          {...doc(2, status: 'На подпись'), 'approverId': 'A'},
          doc(3, status: 'На согласовании', canAct: true),
          doc(4, status: 'На подпись', canAct: true, rejected: true),
        ];
      final m = await h.controller();
      m.setScope(DocumentScope.queue);
      expect(m.visible.map((d) => d.id), [id(1)]);
      expect(m.visible.single.actingFor, 'Руководитель');
    },
  );
  test(
    'mine includes employee beneficiary even when author is another user',
    () async {
      final h = Harness()
        ..rows = [
          {...doc(1, author: 'other'), 'personId': 'person-A'},
          doc(2, author: 'other'),
        ];
      final m = await h.controller();
      expect(m.visible.single.id, id(1));
      m.setScope(DocumentScope.all);
      expect(m.visible, hasLength(2));
    },
  );
  test('without person link mine uses author only', () async {
    final h = Harness()..person = null;
    final m = await h.controller();
    expect(m.visible, hasLength(2));
  });
  test(
    'own drafts and returns exclude foreign draft and final refusal',
    () async {
      final h = Harness()
        ..rows = [
          doc(1),
          doc(2, status: 'Отклонено', rejected: true),
          doc(3, status: 'Отказано', rejected: true),
          doc(4, author: 'other'),
          doc(5, status: 'Создано'),
        ];
      final m = await h.controller();
      m.setScope(DocumentScope.drafts);
      expect(m.visible.map((d) => d.id), [id(1), id(2), id(5)]);
    },
  );
  test(
    'paired order suppressed while source is also waiting; preparation actor remains visible',
    () async {
      final h = Harness()
        ..rows = [
          {
            ...doc(1, status: 'На подпись', canAct: true),
            'sourceDocument': {'status': 'На подпись'},
          },
          {
            ...doc(2, status: 'Подготовка приказа'),
            'approvalSteps': [
              {
                'position': 1,
                'userId': 'author',
                'state': 'signed',
                'user': {'name': 'Автор'},
              },
              {
                'position': 2,
                'userId': 'principal',
                'actedById': 'A',
                'state': 'signed',
                'user': {'name': 'Кадровик'},
              },
              {
                'position': 3,
                'userId': 'director',
                'state': 'pending',
                'user': {'name': 'Директор'},
              },
            ],
          },
        ];
      final m = await h.controller();
      m.setScope(DocumentScope.queue);
      expect(m.visible.single.id, id(2));
    },
  );
  test(
    'server type and exact status encoded; scope/search stay local',
    () async {
      final h = Harness();
      final m = await h.controller();
      await m.setFilter(
        const DocumentFilter(type: 'LETTER', status: 'На подпись'),
      );
      expect(h.requests.last.url.queryParameters, {
        'type': 'LETTER',
        'status': 'На подпись',
      });
      m.setScope(DocumentScope.queue);
      m.setSearch('МАТЕРИАЛЫ');
      expect(m.visible.single.id, id(2));
      expect(h.gets, 2);
      m.setSearch('нет совпадений');
      expect(m.visible, isEmpty);
      expect(h.gets, 2);
      await m.reset();
      expect(m.filter.active, false);
      expect(m.search, '');
      expect(m.scope, DocumentScope.mine);
    },
  );
  test('overlapping server filters discard old GET', () async {
    final h = Harness();
    final m = await h.controller();
    final gate = Completer<http.Response>();
    h.gate = gate;
    final first = m.setFilter(const DocumentFilter(type: 'ADVANCE'));
    await settle();
    h.gate = null;
    await m.setFilter(const DocumentFilter(type: 'LETTER'));
    gate.complete(json([doc(9, type: 'ADVANCE')]));
    await first;
    expect(
      m.items!.every((d) => d.type == 'LETTER' || d.type == 'NEW_TYPE'),
      true,
    );
    expect(m.filter.type, 'LETTER');
  });
  for (final status in [403, 404, 409, 500]) {
    test('GET $status local failure, retry and no me-loop', () async {
      final h = Harness()..code = status;
      final m = await h.controller();
      expect(m.items, isNull);
      expect(m.failure, isNotNull);
      expect(h.requests.where((r) => r.url.path.endsWith('/me')), hasLength(1));
      h.code = 200;
      await m.load();
      expect(m.items, hasLength(4));
      expect(m.failure, isNull);
    });
  }
  test('401 clears session', () async {
    final h = Harness()..code = 401;
    final m = await h.controller();
    expect(h.session.authorized, false);
    expect(m.items, isNull);
  });
  test('offline does not show fake empty and never mutates', () async {
    final h = Harness();
    final m = await h.controller();
    h.offline = true;
    await m.load();
    expect(m.items, isNull);
    expect(m.failure!.kind, ApiErrorKind.network);
    expect(h.requests.every((r) => r.method == 'GET'), true);
  });
  for (final state in ['background', 'lock', 'logout', 'dispose']) {
    test('late GET discarded after $state', () async {
      final h = Harness()..gate = Completer();
      final m = await h.controller();
      if (state == 'background') h.session.setActive(false);
      if (state == 'lock') h.session.setLocalBlocked(true);
      if (state == 'logout') await h.session.logout();
      if (state == 'dispose') m.dispose();
      h.gate!.complete(json([doc(9)]));
      await settle();
      expect(m.items, isNull);
    });
  }
  test('checked resume loads current server snapshot', () async {
    final h = Harness();
    final m = await h.controller();
    h.session.setActive(false);
    expect(m.items, isNull);
    h.rows = [doc(9)];
    h.session.setActive(true);
    await settle();
    expect(m.items!.single.id, id(9));
  });
  test(
    'account B cannot inherit A filters, search, scroll or late answer',
    () async {
      final h = Harness();
      final m = await h.controller();
      m.setSearch('материалы');
      m.scrollOffset = 200;
      h.gate = Completer();
      final old = m.load();
      await settle();
      await h.session.logout();
      h.account = 'B';
      h.rows = [doc(9, author: 'B')];
      final gate = h.gate!;
      h.gate = null;
      await h.session.login('B', 'secret');
      await settle();
      gate.complete(json([doc(1)]));
      await old;
      expect(m.items!.single.id, id(9));
      expect(m.search, '');
      expect(m.scrollOffset, 0);
    },
  );
  test('permission loss clears and no permissions forbids requests', () async {
    final h = Harness();
    final m = await h.controller();
    h.permissions = [];
    await h.session.revalidate();
    expect(m.items, isNull);
    expect(m.ready, false);
    final gets = h.gets;
    await m.load();
    expect(h.gets, gets);
  });
  test(
    'return after signing callback refreshes signed status without mutation',
    () async {
      final h = Harness()..rows = [doc(1, status: 'На подпись', canAct: true)];
      final m = await h.controller();
      m.setScope(DocumentScope.queue);
      await m.open(m.items!.first, (path) async {
        expect(path, '/work/documents/${id(1)}');
        h.rows = [doc(1, status: 'Подписан')];
        return null;
      });
      expect(m.visible, isEmpty);
      expect(m.items!.single.complete, true);
      expect(h.gets, 2);
      expect(h.requests.every((r) => r.method == 'GET'), true);
    },
  );
  test('double open blocked and missing target explained on return', () async {
    final h = Harness();
    final m = await h.controller();
    final gate = Completer<Object?>();
    var opened = 0;
    final first = m.open(m.items!.first, (_) async {
      opened++;
      return gate.future;
    });
    await settle();
    await m.open(m.items!.first, (_) async {
      opened++;
      return null;
    });
    expect(opened, 1);
    gate.completeError(const ApiFailure(ApiErrorKind.notFound));
    await first;
    expect(m.notice, contains('не найден'));
    expect(m.opening, false);
  });
  test('invalidation removes stale snapshot then reads active page', () async {
    final h = Harness();
    final m = await h.controller();
    h.rows = [];
    m.invalidate();
    await settle();
    expect(m.items, isEmpty);
    expect(h.gets, 2);
  });
  for (final value in [0, 0.1, 0.29, 85000.5, 1000000000, 1e3]) {
    test('decimal money $value displays exact cents', () {
      final d = RegisterDocument.parseList([
        {...doc(1), 'amount': value},
      ]).single;
      expect(d.amountLabel, isNotNull);
      if (value == 85000.5) expect(d.amountLabel, '85\u00a0000,50 ₸');
    });
  }
  test('actual pending step sorted by position, not stage guess', () {
    final d = RegisterDocument.parseList([doc(1, status: 'На подпись')]).single;
    expect(d.steps.first.position, 1);
    expect(d.current!.position, 2);
    expect(d.progressLabel, 'Этап 2 · Согласующий');
  });
  test('unknown status and type preserve source text and no sign action', () {
    final d = RegisterDocument.parseList([
      doc(1, status: 'Новый статус', type: 'FUTURE', canAct: true),
    ]).single;
    expect(d.statusLabel, 'Новый статус');
    expect(d.typeLabel, 'FUTURE');
    expect(d.knownStatus, false);
    expect(d.signable, false);
  });
  test('return and final refusal remain distinct', () {
    final rows = RegisterDocument.parseList([
      doc(1, status: 'Отклонено', rejected: true),
      doc(2, status: 'Отказано', rejected: true),
    ]);
    expect(rows.first.statusLabel, 'Возвращён на исправление');
    expect(rows.last.statusLabel, 'Отказано');
  });
  for (final bad in [
    null,
    {},
    [doc(1), doc(1)],
    [
      {...doc(1), 'id': '../unsafe'},
    ],
    [
      {...doc(1), 'amount': 0.001},
    ],
    [
      {...doc(1), 'amount': '1.00'},
    ],
    [
      {...doc(1), 'date': '2026-02-30'},
    ],
    [
      {
        ...doc(1),
        'approvalAccess': {'canAct': 'yes'},
      },
    ],
  ]) {
    test('invalid payload ${jsonEncode(bad).length}', () {
      expect(() => RegisterDocument.parseList(bad), throwsA(isA<ApiFailure>()));
    });
  }
  for (final width in [320.0, 360.0, 390.0, 430.0, 768.0]) {
    for (final scale in [1.0, 1.3, 2.0]) {
      for (final dark in [false, true]) {
        testWidgets('layout $width/$scale/dark=$dark', (tester) async {
          final h = Harness();
          await mount(tester, h, width: width, scale: scale, dark: dark);
          expect(find.byType(AppRootNavigation), findsNothing);
          expect(tester.takeException(), isNull);
          final name =
              'documents-${width.toInt()}-$scale-${dark ? 'dark' : 'light'}';
          if (width == 320 || width == 390) await capture(tester, name);
          await tester.drag(find.byType(ListView), const Offset(0, -2000));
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
    'filtered-empty',
    'queue',
    'drafts',
    'unknown',
    'offline',
    '403',
    '404',
    '409',
    'denied',
  ]) {
    testWidgets('state $state', (tester) async {
      final h = Harness();
      if (state == 'loading') h.gate = Completer();
      if (state == 'zero') h.rows = [];
      if (state == 'offline') h.offline = true;
      if (['403', '404', '409'].contains(state)) h.code = int.parse(state);
      if (state == 'denied') h.permissions = [];
      final m = await mount(
        tester,
        h,
        width: 320,
        scale: 2,
        dark: true,
        pending: state == 'loading',
      );
      if (state == 'filtered-empty') m.setSearch('нет совпадений');
      if (state == 'queue') m.setScope(DocumentScope.queue);
      if (state == 'drafts') m.setScope(DocumentScope.drafts);
      if (state == 'unknown') {
        m.setScope(DocumentScope.all);
        m.setSearch('№4');
      }
      if (state != 'loading') await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      await capture(tester, 'state-$state');
      if (state == 'loading') {
        h.gate!.complete(json([]));
        await tester.pumpAndSettle();
      }
    });
  }
  testWidgets('local search sheet does not request server; keyboard safe', (
    tester,
  ) async {
    final h = Harness();
    final m = await mount(tester, h);
    await tester.tap(find.text('Поиск'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), '№3');
    await tester.tap(find.text('Найти'));
    await tester.pumpAndSettle();
    expect(m.visible.single.id, id(3));
    expect(h.gets, 1);
    expect(find.text('Открыть документ'), findsNothing);
    expect(find.text('Подписать'), findsNothing);
  });
  testWidgets('server filter panel and all available documents', (
    tester,
  ) async {
    final h = Harness();
    final m = await mount(tester, h);
    await tester.tap(find.text('Фильтры'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Все доступные'));
    await tester.tap(find.widgetWithText(ChoiceChip, 'Аванс'));
    await tester.ensureVisible(find.text('Применить'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Применить'));
    await tester.pumpAndSettle();
    expect(m.scope, DocumentScope.all);
    expect(h.requests.last.url.queryParameters, {'type': 'ADVANCE'});
    expect(m.visible, isEmpty);
  });
  testWidgets('sheet closes on local lock, no stale search applied', (
    tester,
  ) async {
    final h = Harness();
    final m = await mount(tester, h);
    await tester.tap(find.text('Поиск'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'private');
    h.session.setLocalBlocked(true);
    await tester.pumpAndSettle();
    expect(find.byType(TextField), findsNothing);
    expect(m.items, isNull);
    expect(m.search, '');
  });
  testWidgets('pull refresh reads once and router Back restores Work', (
    tester,
  ) async {
    final h = Harness();
    await mount(tester, h, app: true);
    expect(find.byType(AppRootNavigation), findsNothing);
    final gets = h.gets;
    await tester.drag(find.byType(ListView), const Offset(0, 500));
    await tester.pumpAndSettle();
    expect(h.gets, gets + 1);
    await tester.tap(find.byTooltip('Back'));
    await tester.pumpAndSettle();
    expect(find.byType(DocumentsView), findsNothing);
    expect(find.byType(AppRootNavigation), findsOneWidget);
  });
}
