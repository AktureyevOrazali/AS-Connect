import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:as_connect_mobile/app/app.dart';
import 'package:as_connect_mobile/app/route_policy.dart';
import 'package:as_connect_mobile/core/local_data/local_models.dart';
import 'package:as_connect_mobile/core/network/api_client.dart';
import 'package:as_connect_mobile/core/session/session_controller.dart';
import 'package:as_connect_mobile/core/theme/app_theme.dart';
import 'package:as_connect_mobile/features/document_creation/document_creation_controller.dart';
import 'package:as_connect_mobile/features/document_creation/document_creation_view.dart';
import 'package:as_connect_mobile/features/document_creation/document_drafts.dart';
import 'package:as_connect_mobile/shared/widgets/app_components.dart';
import 'package:as_connect_mobile/shared/widgets/app_root_navigation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'support/session_fixtures.dart' as f;

const entityId = 'b430d4f1-48ba-422d-8059-000000000001';
const version = '2026-11-27T12:00:00Z';
final rolePermissions =
    jsonDecode(
          File('../outputs/mobile/A01/permissions.json').readAsStringSync(),
        )
        as Map;
http.Response json(Object? v, [int status = 200]) => http.Response.bytes(
  utf8.encode(jsonEncode(v)),
  status,
  headers: {'content-type': 'application/json'},
);
Future<void> settle() async {
  for (var i = 0; i < 6; i++) {
    await Future<void>.delayed(Duration.zero);
  }
}

DraftRecord draft({
  String owner = 'A',
  String type = 'LETTER',
  bool bound = false,
}) => DraftRecord.create(
  userId: owner,
  scope: documentDraftScope(type),
  payload: {'type': type},
  entityId: bound ? entityId : null,
  baseVersion: bound ? version : null,
);

class MemoryDrafts implements DocumentDraftStore {
  List<DraftRecord> records = [];
  Completer<List<DraftRecord>>? gate;
  LocalFailure? failure;
  int reads = 0;
  @override
  Future<List<DraftRecord>> list() async {
    reads++;
    if (gate != null) return gate!.future;
    if (failure != null) throw failure!;
    return records;
  }
}

class Harness {
  Harness() {
    session = f.sessionFor(f.MemoryTokens('token-A'), (r) async {
      requests.add(r);
      final user = f.userJson(
        account,
        role: role,
        permissions:
            permissions ?? (rolePermissions[role] as List).cast<String>(),
      );
      if (r.url.path.endsWith('/me')) return json(user);
      if (r.url.path.endsWith('/login')) {
        return json({'access_token': 'token-$account', 'user': user}, 201);
      }
      if (r.method == 'POST') {
        posts++;
        if (postGate != null) return postGate!.future;
        if (networkPost) throw StateError('private');
        if (postCode >= 400) return json({}, postCode);
        server = {
          ...serverDraft(),
          'type': (jsonDecode(r.body) as Map)['type'],
        };
        return json(malformed ? {} : server, 201);
      }
      gets++;
      if (getGate != null) return getGate!.future;
      if (networkGet) throw StateError('private');
      return json(server, getCode);
    });
  }
  String account = 'A', role = 'NONE';
  List<String>? permissions;
  late final SessionController session;
  final store = MemoryDrafts(), requests = <http.Request>[];
  Map<String, Object?>? server;
  int posts = 0, gets = 0, getCode = 200, postCode = 201;
  bool networkPost = false, networkGet = false, malformed = false;
  Completer<http.Response>? getGate, postGate;
  Map<String, Object?> serverDraft() => {
    'id': entityId,
    'authorId': account,
    'type': 'LETTER',
    'status': 'Черновик',
    'updatedAt': version,
  };
  Future<DocumentCreationController> controller({
    bool activate = true,
    bool withStore = true,
  }) async {
    await session.restore();
    final m = DocumentCreationController(
      session,
      store: withStore ? store : null,
    );
    addTearDown(m.dispose);
    if (activate) {
      m.activate();
      await settle();
    }
    return m;
  }
}

Future<DocumentCreationController> mount(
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
              initialLocation: '/work/documents/new',
            )
          : MaterialApp(
              debugShowCheckedModeBanner: false,
              theme: AppTheme.light(),
              darkTheme: AppTheme.dark(),
              home: DocumentCreationView(controller: m, onBack: () {}),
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
            .widget<DocumentCreationView>(find.byType(DocumentCreationView))
            .controller
      : m;
}

Future<void> capture(WidgetTester tester, String name) async {
  if (const bool.fromEnvironment('CAPTURE_S14')) {
    await expectLater(
      find.byKey(const ValueKey('capture')),
      matchesGoldenFile('../../outputs/mobile/S14/$name.png'),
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
      '$role type access uses verified permissions, opening never writes',
      () async {
        final h = Harness()..role = role;
        final m = await h.controller();
        expect(m.types, containsAll(['LETTER', 'ADVANCE', 'LEAVE', 'TRIP']));
        expect(
          m.types.contains('HR_CHANGE'),
          h.session.user!.permissions.contains('documents:hr'),
        );
        for (final t in m.types) {
          m.select(t);
          expect(validLocalId(m.selected!.clientDraftKey), true);
          expect(m.selected!.userId, 'A');
        }
        expect(h.posts, 0);
        expect(h.gets, 0);
        m.deactivate();
        expect(m.selected, isNull);
        expect(h.store.records, isEmpty);
      },
    );
  }
  test(
    'same choice retains identity; new type or cancelled choice gets fresh identity',
    () async {
      final h = Harness();
      final m = await h.controller();
      m.select('LETTER');
      final key = m.selected!.clientDraftKey;
      m.select('LETTER');
      expect(m.selected!.clientDraftKey, key);
      m.select('ADVANCE');
      expect(m.selected!.clientDraftKey, isNot(key));
      m.clearSelection();
      m.select('LETTER');
      expect(m.selected!.clientDraftKey, isNot(key));
    },
  );
  test('unknown and HR types cannot bypass current permissions', () async {
    final h = Harness();
    final m = await h.controller();
    m.select('HR_CHANGE');
    expect(m.selected, isNull);
    m.select('unknown');
    expect(m.selected, isNull);
  });
  test('route denies absent document permissions and unknown role', () async {
    final h = Harness()..permissions = [];
    final m = await h.controller();
    expect(m.ready, false);
    expect(routeFor('/work/documents/new')!.allows(h.session.user!), false);
    expect(h.store.reads, 0);
  });
  test(
    'local list excludes another owner, another feature and revoked HR type',
    () async {
      final h = Harness();
      h.store.records = [
        draft(),
        draft(owner: 'B'),
        draft(type: 'HR_CHANGE'),
        DraftRecord.create(
          userId: 'A',
          scope: 'other',
          payload: {'type': 'LETTER'},
        ),
      ];
      final m = await h.controller();
      expect(m.saved, hasLength(1));
      expect(h.gets, 0);
    },
  );
  test('store failure permits type selection and retry', () async {
    final h = Harness();
    h.store.failure = const LocalFailure(LocalError.storage);
    final m = await h.controller();
    expect(m.localFailure, isNotNull);
    m.select('LETTER');
    expect(m.selected, isNotNull);
    h.store.failure = null;
    await m.load();
    expect(m.localFailure, isNull);
  });
  test('unbound local recovery checks key and creates nothing', () async {
    final h = Harness();
    final d = draft();
    h.store.records = [d];
    final m = await h.controller();
    await m.restore(d);
    expect(m.selected!.clientDraftKey, d.clientDraftKey);
    expect(
      h.requests.last.url.path,
      '/api/documents/draft-key/${d.clientDraftKey}',
    );
    expect(h.posts, 0);
  });
  test('bound recovery validates owner/type/status/version', () async {
    final h = Harness();
    final d = draft(bound: true);
    h.store.records = [d];
    h.server = h.serverDraft();
    final m = await h.controller();
    await m.restore(d);
    expect(m.selected!.entityId, entityId);
    expect(h.posts, 0);
  });
  for (final changed in [
    'owner',
    'type',
    'status',
    'version',
    'unbound-found',
  ]) {
    test('recovery blocks $changed instead of overwriting', () async {
      final h = Harness();
      final d = draft(bound: changed != 'unbound-found');
      h.store.records = [d];
      h.server = {
        ...h.serverDraft(),
        if (changed == 'owner') 'authorId': 'B',
        if (changed == 'type') 'type': 'ADVANCE',
        if (changed == 'status') 'status': 'Подписан',
        if (changed == 'version') 'updatedAt': '2026-11-27T13:00:00Z',
      };
      final m = await h.controller();
      await m.restore(d);
      expect(m.selected, isNull);
      expect(m.failure, isNotNull);
      expect(h.posts, 0);
    });
  }
  for (final status in [401, 403, 404, 409]) {
    test('restore $status never opens local fields', () async {
      final h = Harness()..getCode = status;
      final d = draft(bound: true);
      h.store.records = [d];
      final m = await h.controller();
      await m.restore(d);
      expect(m.selected, isNull);
      if (status == 401) {
        expect(h.session.authorized, false);
      } else {
        expect(m.failure, isNotNull);
      }
      expect(h.posts, 0);
    });
  }
  test(
    'offline recovery keeps record but never treats it as verified',
    () async {
      final h = Harness()..networkGet = true;
      final d = draft();
      h.store.records = [d];
      final m = await h.controller();
      await m.restore(d);
      expect(m.selected, isNull);
      expect(m.saved, [d]);
      expect(m.failure!.kind, ApiErrorKind.network);
    },
  );
  test(
    'two sequential saves resolve same draft with stable key and one POST',
    () async {
      final h = Harness();
      final m = await h.controller();
      m.select('LETTER');
      final d = m.selected!;
      final first = await m.drafts.createOnce(d, {'subject': 'fixture'});
      final second = await m.drafts.createOnce(d, {'subject': 'fixture'});
      expect(first.entityId, entityId);
      expect(second.entityId, entityId);
      expect(first.clientDraftKey, second.clientDraftKey);
      expect(h.posts, 1);
      expect(
        jsonDecode(
          h.requests.firstWhere((r) => r.method == 'POST').body,
        )['clientDraftKey'],
        d.clientDraftKey,
      );
    },
  );
  test('parallel saves coalesce to one POST', () async {
    final h = Harness()..postGate = Completer();
    final m = await h.controller();
    final d = draft();
    final a = m.drafts.createOnce(d, {}), b = m.drafts.createOnce(d, {});
    await settle();
    expect(h.posts, 1);
    h.postGate!.complete(json(h.serverDraft(), 201));
    final results = await Future.wait([a, b]);
    expect(results.map((r) => r.entityId).toSet(), {entityId});
  });
  for (final mode in ['network', 'malformed', '500']) {
    test('$mode unknown outcome only GET before any further save', () async {
      final h = Harness()
        ..networkPost = mode == 'network'
        ..malformed = mode == 'malformed'
        ..postCode = mode == '500' ? 500 : 201;
      final m = await h.controller();
      final d = draft();
      await expectLater(m.drafts.createOnce(d, {}), throwsA(isA<ApiFailure>()));
      if (mode == 'malformed') {
        expect((await m.drafts.createOnce(d, {})).entityId, entityId);
      } else {
        await expectLater(
          m.drafts.createOnce(d, {}),
          throwsA(isA<ApiFailure>()),
        );
        expect(h.posts, 1);
        h.server = h.serverDraft();
        expect((await m.drafts.createOnce(d, {})).entityId, entityId);
      }
      expect(h.posts, 1);
    });
  }
  test('body cannot replace type or client key', () async {
    final h = Harness();
    final m = await h.controller();
    final d = draft();
    await expectLater(
      m.drafts.createOnce(d, {'type': 'ADVANCE'}),
      throwsA(isA<ApiFailure>()),
    );
    await expectLater(
      m.drafts.createOnce(d, {'clientDraftKey': newLocalId()}),
      throwsA(isA<ApiFailure>()),
    );
    expect(h.posts, 0);
  });
  test('bound save never recreates deleted document', () async {
    final h = Harness();
    final m = await h.controller();
    await expectLater(
      m.drafts.createOnce(draft(bound: true), {}),
      throwsA(isA<ApiFailure>()),
    );
    expect(h.posts, 0);
  });
  for (final state in ['background', 'lock', 'logout', 'dispose']) {
    test('late recovery ignored after $state', () async {
      final h = Harness()..getGate = Completer();
      final d = draft(bound: true);
      h.store.records = [d];
      final m = await h.controller();
      final future = m.restore(d);
      await settle();
      if (state == 'background') h.session.setActive(false);
      if (state == 'lock') h.session.setLocalBlocked(true);
      if (state == 'logout') await h.session.logout();
      if (state == 'dispose') m.dispose();
      h.getGate!.complete(json(h.serverDraft()));
      await future;
      expect(m.selected, isNull);
      expect(m.saved, isEmpty);
    });
  }
  test('account B sees no A selection or local records', () async {
    final h = Harness();
    h.store.records = [draft()];
    final m = await h.controller();
    m.select('LETTER');
    await h.session.logout();
    h.account = 'B';
    await h.session.login('B', 'secret');
    await settle();
    expect(m.selected, isNull);
    expect(m.saved, isEmpty);
  });
  for (final width in [320.0, 360.0, 390.0, 430.0, 768.0]) {
    for (final scale in [1.0, 1.3, 2.0]) {
      for (final dark in [false, true]) {
        testWidgets('layout $width/$scale/dark=$dark', (tester) async {
          final h = Harness()..role = 'HR';
          await mount(tester, h, width: width, scale: scale, dark: dark);
          expect(find.byType(AppRootNavigation), findsNothing);
          expect(tester.takeException(), isNull);
          final name =
              'create-${width.toInt()}-$scale-${dark ? 'dark' : 'light'}';
          if (width == 320 || width == 390) await capture(tester, name);
          await tester.drag(find.byType(ListView), const Offset(0, -2200));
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
    'selected',
    'saved',
    'storage',
    'offline',
    '403',
    '404',
    '409',
    'denied',
  ]) {
    testWidgets('state $state', (tester) async {
      final h = Harness();
      final d = draft(bound: true);
      if (state == 'loading') h.store.gate = Completer();
      if (state == 'storage') {
        h.store.failure = const LocalFailure(LocalError.storage);
      }
      if (state == 'denied') h.permissions = [];
      if (['saved', 'offline', '403', '404', '409'].contains(state)) {
        h.store.records = [d];
        h.server = h.serverDraft();
      }
      if (state == 'offline') h.networkGet = true;
      if (['403', '404', '409'].contains(state)) h.getCode = int.parse(state);
      final m = await mount(
        tester,
        h,
        width: 320,
        scale: 2,
        dark: true,
        pending: state == 'loading',
      );
      if (state == 'selected') m.select('LETTER');
      if (['saved', 'offline', '403', '404', '409'].contains(state)) {
        await m.restore(d);
      }
      if (state != 'loading') await tester.pumpAndSettle();
      if (state != 'denied') {
        await tester.drag(find.byType(ListView), const Offset(0, -2200));
      }
      await tester.pump();
      expect(tester.takeException(), isNull);
      await capture(tester, 'state-$state');
      if (state == 'loading') {
        h.store.gate!.complete([]);
        await tester.pumpAndSettle();
      }
    });
  }
  testWidgets(
    'select type has stable identity and no active unavailable form',
    (tester) async {
      final h = Harness();
      final m = await mount(tester, h);
      await tester.tap(find.byKey(const ValueKey('type:LETTER')));
      await tester.pumpAndSettle();
      final key = m.selected!.clientDraftKey;
      await tester.tap(find.byKey(const ValueKey('type:LETTER')));
      await tester.pumpAndSettle();
      expect(m.selected!.clientDraftKey, key);
      expect(h.posts, 0);
      await tester.ensureVisible(find.text('Открыть форму'));
      expect(
        tester
            .widget<AppButton>(find.widgetWithText(AppButton, 'Открыть форму'))
            .onPressed,
        isNull,
      );
    },
  );
  testWidgets('direct route Back returns Documents without server creation', (
    tester,
  ) async {
    final h = Harness();
    await mount(tester, h, app: true);
    await tester.tap(find.byTooltip('Back'));
    await tester.pumpAndSettle();
    expect(find.byType(DocumentCreationView), findsNothing);
    expect(h.posts, 0);
    expect(find.byType(AppRootNavigation), findsNothing);
  });
}
