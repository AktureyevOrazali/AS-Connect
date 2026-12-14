import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;
import 'package:as_connect_mobile/app/app.dart';
import 'package:as_connect_mobile/app/route_policy.dart';
import 'package:as_connect_mobile/core/local_data/local_models.dart';
import 'package:as_connect_mobile/core/local_data/media_repository.dart';
import 'package:as_connect_mobile/core/network/api_client.dart';
import 'package:as_connect_mobile/core/session/auth_repository.dart';
import 'package:as_connect_mobile/core/session/session_controller.dart';
import 'package:as_connect_mobile/core/theme/app_theme.dart';
import 'package:as_connect_mobile/features/advance_form/advance_controller.dart';
import 'package:as_connect_mobile/features/advance_form/advance_model.dart';
import 'package:as_connect_mobile/features/advance_form/advance_view.dart';
import 'package:as_connect_mobile/features/document_creation/document_form_controller.dart';
import 'package:as_connect_mobile/features/document_creation/document_creation_view.dart';
import 'package:as_connect_mobile/shared/widgets/app_components.dart';
import 'package:as_connect_mobile/shared/widgets/app_root_navigation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'support/session_fixtures.dart' as f;

const id = 'b430d4f1-48ba-422d-8059-000000000001';
const person = 'b430d4f1-48ba-422d-8059-000000000002';
const department = 'b430d4f1-48ba-422d-8059-000000000003';
const version = '2026-11-30T10:00:00.000Z';
http.Response json(Object? value, [int code = 200]) => http.Response.bytes(
  utf8.encode(jsonEncode(value)),
  code,
  headers: {'content-type': 'application/json'},
);

class MemoryLocal implements DocumentFormLocalStore {
  DraftRecord? saved;
  LocalFailure? error;
  Completer<PreparedMedia?>? picker;
  @override
  Future<DraftRecord> save(DraftRecord record, String? revision) async {
    if (error != null) throw error!;
    if (revision != saved?.revision) {
      throw const LocalFailure(LocalError.conflict);
    }
    saved = DraftRecord.fromJson({
      ...jsonDecode(jsonEncode(record.toJson())) as Map,
      'revision': newLocalId(),
    });
    return saved!;
  }

  @override
  Future<PreparedMedia?> pick(MediaSource source) async => picker?.future;
}

class Harness {
  Harness() {
    session = f.sessionFor(f.MemoryTokens('token-A'), (r) async {
      requests.add(r);
      final path = r.url.path;
      if (path.endsWith('/me')) {
        return json({
          ...f.userJson(account, permissions: permissions),
          'personId': person,
          'departmentId': department,
        });
      }
      if (path.endsWith('/people')) {
        if (peopleGate != null) return peopleGate!.future;
        return json(
          emptyPeople
              ? []
              : [
                  {
                    'id': person,
                    'name': 'Әлия Тестовая',
                    'departmentId': department,
                    'department': {'name': 'Отдел сервиса'},
                  },
                  {
                    'id': 'other',
                    'name': 'Чужой сотрудник',
                    'departmentId': department,
                  },
                ],
          peopleCode,
        );
      }
      if (path.endsWith('/upload')) {
        uploads++;
        if (uploadGate != null) return uploadGate!.future;
        return json({
          'originalName': 'смета.pdf',
          'fileName': 'estimate.pdf',
          'path': uploadPath,
          'size': 4,
          'mimeType': 'application/pdf',
        });
      }
      if (path.endsWith('/preflight')) {
        checks++;
        return json({
          'ready': preflightReady,
          'issues': preflightReady
              ? []
              : [
                  {'field': 'route', 'message': 'Маршрут не настроен.'},
                ],
          'route': [
            {'id': 'manager', 'name': 'Руководитель отдела'},
          ],
          'documentUpdatedAt': preflightVersion ?? server?['updatedAt'],
        });
      }
      if (r.method == 'POST') {
        posts++;
        if (writeGate != null) return writeGate!.future;
        if (postCode >= 400) return json({}, postCode);
        server = {...base(), ...jsonDecode(r.body) as Map};
        if (loseCreate) throw StateError('private');
        return json(server, 201);
      }
      if (r.method == 'PATCH') {
        patches++;
        lastPatch = Map<String, Object?>.from(jsonDecode(r.body) as Map);
        if (patchCode >= 400) return json({}, patchCode);
        server = {
          ...server!,
          ...lastPatch!,
          'updatedAt': '2026-11-30T10:01:00.000Z',
        };
        if (losePatch) throw StateError('private');
        return json(server);
      }
      if (path == '/api/documents') return json(server == null ? [] : [server]);
      if (readGate != null) return readGate!.future;
      if (offline) throw StateError('private');
      if (path.contains('/draft-key/')) {
        return json(
          server == null
              ? null
              : {
                  for (final k in [
                    'id',
                    'authorId',
                    'type',
                    'status',
                    'updatedAt',
                  ])
                    k: server![k],
                },
          readCode,
        );
      }
      return json(server, readCode);
    });
  }
  late final SessionController session;
  final local = MemoryLocal(), requests = <http.Request>[];
  String account = 'A', uploadPath = '/uploads/estimate.pdf';
  List<String> permissions = ['dashboard:personal', 'documents:self'];
  int posts = 0,
      patches = 0,
      uploads = 0,
      checks = 0,
      readCode = 200,
      postCode = 201,
      patchCode = 200,
      peopleCode = 200;
  bool loseCreate = false,
      losePatch = false,
      offline = false,
      preflightReady = true,
      emptyPeople = false;
  String? preflightVersion;
  Map<String, Object?>? server, lastPatch;
  Completer<http.Response>? peopleGate, readGate, writeGate, uploadGate;
  Map<String, Object?> base() => {
    'id': id,
    'type': 'ADVANCE',
    'authorId': 'A',
    'author': {'id': 'A', 'name': 'Автор'},
    'personId': person,
    'departmentId': department,
    'status': 'Черновик',
    'stage': 0,
    'rejected': false,
    'createdAt': version,
    'updatedAt': version,
    'approvalSteps': [],
    'subject': 'Аванс',
    'comment': 'Рабочая поездка',
    'amount': 100.25,
    'date': null,
    'endDate': null,
    'data': {'region': ''},
    'lines': [],
    'attachments': [],
  };
  Future<AdvanceController> start({
    DraftRecord? initial,
    bool existing = false,
  }) async {
    await session.restore();
    final c = AdvanceController(
      session,
      initial: initial,
      serverId: existing ? id : null,
      local: local,
    );
    addTearDown(c.dispose);
    await c.load();
    return c;
  }
}

AdvanceData valid() => AdvanceData()
  ..personId = person
  ..departmentId = department
  ..amount = '100,25'
  ..purpose = 'Рабочая поездка';
void fill(AdvanceController c) => c.edit((d) {
  d.amount = '100,25';
  d.purpose = 'Рабочая поездка';
});
Future<void> settle() async {
  for (var i = 0; i < 8; i++) {
    await Future<void>.delayed(Duration.zero);
  }
}

Future<void> capture(WidgetTester tester, String name) async {
  if (!const bool.fromEnvironment('CAPTURE_S16')) return;
  final boundary = tester.renderObject<RenderRepaintBoundary>(
    find.byKey(const ValueKey('capture')),
  );
  await tester.runAsync(() async {
    final image = await boundary.toImage(pixelRatio: 1),
        bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    final dir = Directory('../outputs/mobile/S16')..createSync(recursive: true);
    File('${dir.path}/$name.png').writeAsBytesSync(bytes!.buffer.asUint8List());
    image.dispose();
  });
}

Future<void> mount(
  WidgetTester tester,
  Harness h, {
  double width = 390,
  double scale = 1,
  bool dark = false,
  bool pending = false,
}) async {
  await h.session.restore();
  tester.view.physicalSize = Size(width, 1000);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(
    MaterialApp(
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light(),
      darkTheme: AppTheme.dark(),
      themeMode: dark ? ThemeMode.dark : ThemeMode.light,
      builder: (c, child) => MediaQuery(
        data: MediaQuery.of(c).copyWith(textScaler: TextScaler.linear(scale)),
        child: child!,
      ),
      home: RepaintBoundary(
        key: const ValueKey('capture'),
        child: AdvanceView(session: h.session, local: h.local, onBack: () {}),
      ),
    ),
  );
  if (pending) {
    await tester.pump();
  } else {
    await tester.pumpAndSettle();
  }
}

AdvanceController model(WidgetTester tester) {
  final dynamic state = tester.state(find.byType(AdvanceView));
  return state.model as AdvanceController;
}

Future<void> reveal(WidgetTester tester, String text) async {
  await tester.scrollUntilVisible(
    find.text(text),
    200,
    scrollable: find.byType(Scrollable).first,
  );
  await Scrollable.ensureVisible(
    tester.element(find.text(text)),
    alignment: 0.5,
  );
  await tester.pumpAndSettle();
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
  for (final amount in [
    '',
    '0',
    '0,00',
    '-1',
    '-0,01',
    '1.001',
    'NaN',
    'Infinity',
    '1e3',
    '1000000000.01',
    '900719925474099100',
  ]) {
    test('amount $amount is invalid and preserves raw local input', () {
      final d = valid()..amount = amount;
      expect(d.validForSave, false);
      expect(AdvanceData.local(d.local()).amount, amount);
    });
  }
  for (final (raw, minor) in [
    ('0,01', 1),
    ('1234.56', 123456),
    ('1000000000', 100000000000),
  ]) {
    test('amount $raw accepted within actual service bound', () {
      final d = valid()..amount = raw;
      expect(d.issues, isEmpty);
      expect(d.amountMinor, minor);
      expect(d.changes()['amount'], minor / 100);
    });
  }
  test(
    'expense lines determine exact amount and manual amount returns when removed',
    () {
      final d = valid()
        ..lines = [
          DocumentLine(name: 'Билет', quantity: '3', price: '0,10'),
          DocumentLine(name: 'Сбор', total: '0,02'),
        ];
      expect(d.amountMinor, 32);
      expect(d.changes()['amount'], 0.32);
      d.lines.clear();
      expect(d.amountMinor, 10025);
      d.lines = [DocumentLine(name: 'Слишком много', total: '1000000000.01')];
      expect(d.validForSave, false);
    },
  );
  test(
    'line sum cannot exceed one billion and invalid quantity is blocked',
    () {
      final d = valid()
        ..lines = [
          DocumentLine(total: '1000000000'),
          DocumentLine(total: '0.01'),
        ];
      expect(d.validForSave, false);
      d.lines = [DocumentLine(quantity: '0', price: '100')];
      expect(d.validForSave, false);
      d.lines = [DocumentLine(name: '', lineType: 'PERSON', total: '1')];
      expect(d.validForSave, true);
      expect(d.issues, isNotEmpty);
    },
  );
  test(
    'future and optional dates follow DTO without invented past-date rule',
    () {
      final d = valid()
        ..date = '2032-02-29'
        ..dueDate = '2032-03-31';
      expect(d.validForSave, true);
      expect(d.changes()['date'], '2032-02-29T00:00:00.000Z');
      d.date = '2031-02-29';
      expect(d.validForSave, false);
      d.date = '';
      d.dueDate = '';
      expect(d.changes()['date'], null);
      expect(d.changes()['endDate'], null);
    },
  );
  test(
    'existing timestamp, custom subject, data and person lines are preserved',
    () {
      final h = Harness();
      final d = AdvanceData.server({
        ...h.base(),
        'date': '2030-12-01T19:30:00+05:00',
        'subject': 'Старый аванс',
        'data': {'region': 'Алматы', 'custom': 'сохранить'},
        'lines': [
          {
            'name': 'Сотруднику',
            'lineType': 'PERSON',
            'personId': person,
            'quantity': 1,
            'totalAmount': 100.25,
          },
        ],
      });
      expect(d.changes()['date'], '2030-12-01T19:30:00+05:00');
      expect(d.changes()['subject'], 'Старый аванс');
      expect((d.changes()['data'] as Map)['custom'], 'сохранить');
      expect(d.lines.single.personId, person);
    },
  );
  test('load does not create records, self directory is filtered', () async {
    final h = Harness();
    final c = await h.start();
    expect(h.posts, 0);
    expect(h.local.saved, null);
    expect(c.people.length, 1);
    expect(c.data.personId, person);
  });
  test('zero amount never reaches POST and can be corrected', () async {
    final h = Harness();
    final c = await h.start();
    c.edit((d) => d.amount = '0');
    await c.save();
    expect(h.posts, 0);
    expect(c.issues, isNotEmpty);
    fill(c);
    expect(await c.save(), true);
    expect(h.posts, 1);
  });
  test(
    'first save, identical repeat, PATCH, future dates and stable key',
    () async {
      final h = Harness();
      final c = await h.start();
      fill(c);
      c.edit((d) {
        d.date = '2030-12-01';
        d.dueDate = '2031-01-15';
      });
      expect(await c.save(), true);
      final key = c.record.clientDraftKey;
      expect(h.local.saved!.entityId, id);
      expect(h.server!['date'], '2030-12-01T00:00:00.000Z');
      await c.save();
      expect(h.posts, 1);
      expect(h.patches, 0);
      c.edit((d) => d.purpose = 'Исправленная цель');
      await c.save();
      expect(h.patches, 1);
      expect(c.record.clientDraftKey, key);
      expect(h.lastPatch!['expectedUpdatedAt'], version);
      for (final field in ['type', 'personId', 'departmentId', 'status']) {
        expect(h.lastPatch!.containsKey(field), false);
      }
    },
  );
  test('double save is blocked', () async {
    final h = Harness();
    final c = await h.start();
    fill(c);
    final save = c.save();
    expect(await c.save(), false);
    await save;
    expect(h.posts, 1);
  });
  test('purpose may be empty in draft but blocks preflight', () async {
    final h = Harness();
    final c = await h.start();
    c.edit((d) => d.amount = '0.01');
    expect(await c.save(continueToPreview: true), true);
    expect(h.checks, 0);
    expect(c.preview, false);
    expect(c.issues, contains('Укажите назначение аванса.'));
  });
  test(
    'preflight readiness does not submit or issue money; edit invalidates it',
    () async {
      final h = Harness();
      final c = await h.start();
      fill(c);
      await c.save(continueToPreview: true);
      expect(c.preview, true);
      expect(c.route, ['Руководитель отдела']);
      expect(
        h.requests.any(
          (r) => RegExp(
            r'/submit|/sign|/operations|/finance',
          ).hasMatch(r.url.path),
        ),
        false,
      );
      c.edit((d) => d.amount = '200');
      expect(c.preview, false);
      expect(c.route, isEmpty);
    },
  );
  test('preflight negative result and version mismatch are visible', () async {
    final h = Harness()..preflightReady = false;
    final c = await h.start();
    fill(c);
    await c.save(continueToPreview: true);
    expect(c.issues, ['Маршрут не настроен.']);
    h.preflightReady = true;
    h.preflightVersion = '2026-11-30T10:02:00Z';
    await c.save(continueToPreview: true);
    expect(c.failure!.kind, ApiErrorKind.conflict);
    expect(c.preview, false);
  });
  test(
    'lost create response resolves through GET and never replays POST',
    () async {
      final h = Harness()..loseCreate = true;
      final c = await h.start();
      fill(c);
      expect(await c.save(), false);
      h.loseCreate = false;
      expect(await c.save(), true);
      expect(h.posts, 1);
    },
  );
  test('unknown create with null reconciliation blocks replay', () async {
    final h = Harness()..loseCreate = true;
    final c = await h.start();
    fill(c);
    await c.save();
    h.server = null;
    await c.save();
    expect(h.posts, 1);
    expect(c.blocked, true);
  });
  test('lost PATCH response reconciles with GET once', () async {
    final h = Harness();
    h.server = h.base();
    final c = await h.start(existing: true);
    c.edit((d) => d.amount = '200,12');
    h.losePatch = true;
    await c.save();
    h.losePatch = false;
    expect(await c.save(), true);
    expect(h.patches, 1);
  });
  test('conflicting PATCH keeps input until explicit server reload', () async {
    final h = Harness();
    h.server = h.base();
    final c = await h.start(existing: true);
    c.edit((d) => d.purpose = 'Мои изменения');
    h.patchCode = 409;
    await c.save();
    expect(c.blocked, true);
    expect(c.data.purpose, 'Мои изменения');
    await c.save();
    expect(h.patches, 1);
    await c.reloadServer();
    expect(c.data.purpose, 'Рабочая поездка');
    expect(c.blocked, false);
  });
  test(
    'returned own ADVANCE edits; other author/type/final refusal do not',
    () async {
      final h = Harness();
      h.server = {...h.base(), 'status': 'Отклонено'};
      final c = await h.start(existing: true);
      expect(c.editable, true);
      c.edit((d) => d.purpose = 'Исправлено');
      expect(await c.save(), true);
      for (final change in [
        {'authorId': 'B'},
        {'type': 'LETTER'},
        {'status': 'Отказано'},
      ]) {
        h.server = {...h.base(), ...change};
        await c.reloadServer();
        expect(c.blocked, true);
      }
    },
  );
  test('local fields restore only with matching owner and version', () async {
    final h = Harness();
    final c = await h.start();
    fill(c);
    await c.save();
    final saved = h.local.saved!;
    final restored = await h.start(initial: saved);
    expect(restored.data.amount, '100,25');
    expect(restored.record.clientDraftKey, saved.clientDraftKey);
    h.server = {...h.server!, 'updatedAt': '2026-12-01T10:00:00Z'};
    final stale = await h.start(initial: saved);
    expect(stale.loaded, false);
    expect(stale.failure!.kind, ApiErrorKind.conflict);
    expect(stale.data.purpose, '');
  });
  for (final code in [401, 403, 404, 409, 500]) {
    test('load $code keeps unchecked local fields hidden', () async {
      final h = Harness()..readCode = code;
      final c = await h.start();
      expect(c.loaded, false);
      expect(c.editable, false);
      expect(h.posts, 0);
    });
  }
  test(
    'offline recovery hides stored fields and has safe read retry',
    () async {
      final h = Harness()..offline = true;
      final c = await h.start();
      expect(c.loaded, false);
      expect(c.failure!.kind, ApiErrorKind.network);
      h.offline = false;
      await c.load();
      expect(c.loaded, true);
      expect(h.posts, 0);
    },
  );
  test(
    'storage failure blocks mutation and preserves edits for retry',
    () async {
      final h = Harness();
      final c = await h.start();
      h.local.error = const LocalFailure(LocalError.storage);
      fill(c);
      await c.save();
      expect(h.posts, 0);
      expect(c.data.amount, '100,25');
      h.local.error = null;
      expect(await c.save(), true);
    },
  );
  test('draft of other type or owner cannot enter form', () async {
    final h = Harness();
    final c = await h.start(
      initial: DraftRecord.create(
        userId: 'B',
        scope: 'document:create:LETTER',
        payload: {'type': 'LETTER'},
      ),
    );
    expect(c.ready, false);
    expect(h.posts, 0);
  });
  test('cancel picker and upload never auto-attach a late result', () async {
    final h = Harness();
    final c = await h.start();
    await c.attach(MediaSource.file);
    expect(h.uploads, 0);
    h.local.picker = Completer()
      ..complete(
        PreparedMedia(
          id: newLocalId(),
          name: 'смета.pdf',
          mimeType: 'application/pdf',
          purpose: UploadPurpose.general,
          updatedAt: DateTime.now(),
          bytes: Uint8List.fromList([1, 2, 3, 4]),
        ),
      );
    h.uploadGate = Completer();
    final upload = c.attach(MediaSource.file);
    await settle();
    expect(h.uploads, 1);
    c.cancelUpload();
    h.uploadGate!.complete(
      json({
        'originalName': 'смета.pdf',
        'fileName': 'x.pdf',
        'path': '/uploads/x.pdf',
      }),
    );
    await upload;
    expect(c.data.attachments, isEmpty);
    expect(h.uploads, 1);
  });
  test('successful multipart and untrusted upload path handling', () async {
    final h = Harness();
    final c = await h.start();
    h.local.picker = Completer()
      ..complete(
        PreparedMedia(
          id: newLocalId(),
          name: 'смета.pdf',
          mimeType: 'application/pdf',
          purpose: UploadPurpose.general,
          updatedAt: DateTime.now(),
          bytes: Uint8List.fromList([1, 2, 3, 4]),
        ),
      );
    await c.attach(MediaSource.file);
    expect(c.data.attachments.length, 1);
    expect(
      h.requests
          .firstWhere((r) => r.url.path.endsWith('/upload'))
          .headers['Authorization'],
      'Bearer token-A',
    );
    h.uploadPath = 'https://external.invalid/x.pdf';
    await c.attach(MediaSource.file);
    expect(c.data.attachments.length, 1);
    expect(c.failure!.kind, ApiErrorKind.invalidResponse);
  });
  test(
    'background clears fields and rejects late network completion',
    () async {
      final h = Harness();
      await h.session.restore();
      h.peopleGate = Completer();
      final c = AdvanceController(h.session, local: h.local);
      addTearDown(c.dispose);
      final read = c.load();
      h.session.setActive(false);
      h.peopleGate!.complete(json([]));
      await read;
      expect(c.people, isEmpty);
      expect(c.ready, false);
      expect(c.data.purpose, '');
    },
  );
  test('permission guard denies direct entry without document access', () {
    expect(
      routeFor(
        '/work/documents/new/advance',
      )!.allows(SessionUser.parse({...f.userJson('A'), 'permissions': []})),
      false,
    );
  });
  testWidgets(
    'chooser passes stable ADVANCE identity without creating document',
    (tester) async {
      final h = Harness();
      await h.session.restore();
      await tester.pumpWidget(
        AsConnectApp(
          config: f.testConfig,
          session: h.session,
          initialLocation: '/work/documents/new',
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const ValueKey('type:ADVANCE')));
      await tester.pumpAndSettle();
      final key = tester
          .widget<DocumentCreationView>(find.byType(DocumentCreationView))
          .controller
          .selected!
          .clientDraftKey;
      await reveal(tester, 'Открыть форму');
      await tester.tap(find.text('Открыть форму'));
      await tester.pumpAndSettle();
      expect(find.byType(AdvanceView), findsOneWidget);
      expect(model(tester).record.clientDraftKey, key);
      expect(h.posts, 0);
      expect(find.byType(AppRootNavigation), findsNothing);
    },
  );
  for (final width in [320.0, 390.0]) {
    for (final scale in [1.0, 1.3, 2.0]) {
      for (final dark in [false, true]) {
        testWidgets('layout $width $scale $dark', (tester) async {
          final h = Harness();
          await mount(tester, h, width: width, scale: scale, dark: dark);
          await capture(
            tester,
            'form-${width.toInt()}-$scale-${dark ? 'dark' : 'light'}',
          );
          await reveal(tester, 'Продолжить');
          await tester.tap(find.text('Продолжить'));
          await tester.pumpAndSettle();
          expect(find.text('Проверка заявки'), findsOneWidget);
          expect(tester.takeException(), null);
          await capture(
            tester,
            'review-${width.toInt()}-$scale-${dark ? 'dark' : 'light'}',
          );
          tester.view.viewInsets = const FakeViewPadding(bottom: 320);
          await tester.pumpAndSettle();
          await reveal(tester, 'Проверить и продолжить');
          expect(
            find.text('Проверить и продолжить').hitTestable(),
            findsOneWidget,
          );
          expect(tester.takeException(), null);
          tester.view.resetViewInsets();
        });
      }
    }
  }
  testWidgets('filled amount, future dates, optional sections and readiness', (
    tester,
  ) async {
    final h = Harness();
    await mount(tester, h);
    final c = model(tester);
    for (final (label, value) in [
      ('Сумма, ₸', '100,25'),
      ('Назначение аванса', 'Рабочая поездка'),
      ('Дата документа', '2030-12-01'),
      ('Срок возврата', '2031-01-15'),
      ('Регион расходов', 'Қызылорда'),
    ]) {
      await reveal(tester, label);
      await tester.enterText(find.byKey(ValueKey('0:$label')), value);
      await tester.pumpAndSettle();
    }
    FocusManager.instance.primaryFocus?.unfocus();
    await c.persist();
    await tester.pumpAndSettle();
    expect(c.localFailure, null);
    await tester.drag(find.byType(ListView), const Offset(0, 2500));
    await tester.pumpAndSettle();
    await capture(tester, 'filled-form');
    await reveal(tester, 'Статьи расходов · 0');
    await tester.tap(find.text('Статьи расходов · 0'));
    await tester.pumpAndSettle();
    c.edit(
      (d) => d.lines.add(
        DocumentLine(name: 'Транспорт', quantity: '3', price: '1200,50'),
      ),
    );
    await c.persist();
    await tester.pumpAndSettle();
    await reveal(tester, 'Цена, ₸ 1');
    expect(tester.takeException(), null);
    await capture(tester, 'filled-lines');
    await reveal(tester, 'Продолжить');
    await tester.tap(find.text('Продолжить'));
    await tester.pumpAndSettle();
    await c.save(continueToPreview: true);
    await tester.pumpAndSettle();
    expect(c.preview, true);
    await reveal(tester, 'Подписать и отправить');
    await capture(tester, 'filled-preview');
    expect(
      tester
          .widget<AppButton>(
            find.widgetWithText(AppButton, 'Подписать и отправить'),
          )
          .onPressed,
      null,
    );
    await reveal(tester, 'Вернуться к исправлению');
    await tester.tap(find.text('Вернуться к исправлению'));
    await tester.pumpAndSettle();
    expect(c.data.amountMinor, 360150);
  });
  for (final state in [
    'loading',
    'empty',
    'offline',
    '403',
    '404',
    '409',
    'storage',
    'denied',
  ]) {
    testWidgets('state $state', (tester) async {
      final h = Harness();
      if (state == 'loading') h.peopleGate = Completer();
      if (state == 'empty') h.emptyPeople = true;
      if (state == 'offline') h.offline = true;
      if (['403', '404', '409'].contains(state)) h.readCode = int.parse(state);
      if (state == 'denied') h.permissions = [];
      await mount(
        tester,
        h,
        width: 320,
        scale: 2,
        dark: true,
        pending: state == 'loading',
      );
      if (state == 'storage') {
        h.local.error = const LocalFailure(LocalError.storage);
        fill(model(tester));
        await model(tester).persist();
        await tester.pumpAndSettle();
      }
      expect(tester.takeException(), null);
      await capture(tester, 'state-$state');
      if (state == 'loading') {
        h.peopleGate!.complete(json([]));
        await tester.pumpAndSettle();
      }
    });
  }
}
