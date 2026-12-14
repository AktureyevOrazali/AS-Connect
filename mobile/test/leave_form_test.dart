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
import 'package:as_connect_mobile/features/leave_form/leave_controller.dart';
import 'package:as_connect_mobile/features/leave_form/leave_model.dart';
import 'package:as_connect_mobile/features/leave_form/leave_view.dart';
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
                    'department': {
                      'name': 'Отдел сервиса',
                      'organization': {'name': 'Организация А'},
                    },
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
      if (getOverride != null) return getOverride!(r);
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
  Map<String, Object?>? server, lastPatch, order;
  Future<http.Response> Function(http.Request)? getOverride;
  Completer<http.Response>? peopleGate, readGate, writeGate, uploadGate;
  Map<String, Object?> base() => {
    'id': id,
    'type': 'LEAVE',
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
    'subject': 'Заявление на отпуск',
    'comment': leaveRequestText('отпуск', '2026-12-01', '2026-12-01', ''),
    'startDate': '2026-12-01T00:00:00.000Z',
    'endDate': '2026-12-01T00:00:00.000Z',
    'data': {
      'kind': 'отпуск',
      'requestExtra': '',
      'requestTemplateVersion': '1',
      'organizationName': 'Организация А',
    },
    'personnelOrder': order,
    'lines': [],
    'attachments': [],
  };
  Future<LeaveController> start({
    DraftRecord? initial,
    bool existing = false,
  }) async {
    await session.restore();
    final c = LeaveController(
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

const orderId = 'b430d4f1-48ba-422d-8059-000000000004';
Map<String, Object?> linked([String status = 'Отклонено']) => {
  'id': orderId,
  'status': status,
  'subject': 'Приказ об отпуске',
  'number': 'К-17',
  'authorId': 'HR',
};
LeaveData valid() => LeaveData()
  ..personId = person
  ..departmentId = department
  ..start = '2026-12-01'
  ..end = '2026-12-01';
void fill(LeaveController c) => c.edit((d) {
  d.start = '2026-12-01';
  d.end = '2026-12-01';
});
Future<void> settle() async {
  for (var i = 0; i < 8; i++) {
    await Future<void>.delayed(Duration.zero);
  }
}

Future<void> capture(WidgetTester tester, String name) async {
  if (!const bool.fromEnvironment('CAPTURE_S17')) return;
  final boundary = tester.renderObject<RenderRepaintBoundary>(
    find.byKey(const ValueKey('capture')),
  );
  await tester.runAsync(() async {
    final image = await boundary.toImage(pixelRatio: 1),
        bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    final dir = Directory('../outputs/mobile/S17')..createSync(recursive: true);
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
  String? serverId,
  DraftRecord? initial,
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
        child: LeaveView(
          session: h.session,
          local: h.local,
          serverId: serverId,
          initial: initial,
          onBack: () {},
        ),
      ),
    ),
  );
  if (pending) {
    await tester.pump();
  } else {
    await tester.pumpAndSettle();
  }
}

LeaveController model(WidgetTester tester) {
  final dynamic state = tester.state(find.byType(LeaveView));
  return state.model as LeaveController;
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
  final templates =
      jsonDecode(
            File(
              'test/support/leave_template_fixtures.json',
            ).readAsStringSync(),
          )
          as List;
  for (final v in templates) {
    test('text matches current TS source for ${v['kind']}', () {
      expect(
        leaveRequestText(v['kind'], v['start'], v['end'], v['extra']),
        v['content'],
      );
    });
  }
  for (final (start, end, days) in [
    ('2026-12-01', '2026-12-01', 1),
    ('2028-02-28', '2028-03-01', 3),
    ('2027-02-28', '2027-03-01', 2),
    ('2026-03-28', '2026-03-30', 3),
    ('2026-12-31', '2027-01-01', 2),
    ('2026-12-02', '2026-12-01', 0),
    ('2027-02-29', '2027-03-01', 0),
    ('', '', 0),
  ]) {
    test('inclusive calendar days $start $end', () {
      expect(inclusiveLeaveDays(start, end), days);
    });
  }
  test('dismissal clears end date, never requires vacation end', () {
    final d = valid()..end = '2026-11-01';
    d.chooseKind('увольнение');
    expect(d.end, '');
    expect(d.issues, isEmpty);
    expect(d.changes()['endDate'], null);
    expect(d.content, contains('по моей инициативе'));
    expect(d.changes()['subject'], 'Заявление на увольнение');
  });
  test(
    'reverse and malformed dates block server save but preserve raw draft',
    () {
      final d = valid()..end = '2026-11-01';
      expect(d.validForSave, false);
      expect(LeaveData.local(d.local()).end, '2026-11-01');
      d.end = '31.12.2026';
      expect(d.validForSave, false);
    },
  );
  test('missing dates can save draft but block continuation', () {
    final d = LeaveData()
      ..personId = person
      ..departmentId = department;
    expect(d.validForSave, true);
    expect(d.issues, isNotEmpty);
    expect(d.content, contains('__________'));
  });
  test('paid and unpaid use distinct server kind and generated text', () {
    final d = valid();
    expect(d.content, contains('ежегодный оплачиваемый'));
    d.chooseKind('без содержания');
    expect(d.content, contains('без сохранения заработной платы'));
    expect(d.changes()['subject'], 'Без содержания');
    expect((d.changes()['data'] as Map)['kind'], 'без содержания');
  });
  test('legacy custom text is preserved until deliberate regeneration', () {
    final h = Harness();
    final d = LeaveData.server({
      ...h.base(),
      'comment': 'Исходный нестандартный текст',
      'data': {'kind': 'отпуск'},
    });
    expect(d.legacyText, 'Исходный нестандартный текст');
    d.start = '2027-01-01';
    expect(d.content, 'Исходный нестандартный текст');
    d.legacyText = null;
    expect(d.content, contains('01.01.2027'));
  });
  test('legacy rendered template is not duplicated and extra remains', () {
    final h = Harness();
    final text = leaveRequestText(
      'отпуск',
      '2026-12-01',
      '2026-12-01',
      'Дополнение',
    );
    final d = LeaveData.server({
      ...h.base(),
      'comment': text,
      'data': {'kind': 'отпуск'},
    });
    expect(d.legacyText, null);
    expect(d.extra, 'Дополнение');
    expect(d.content, text);
  });
  test('unknown kind remains unsupported rather than becoming paid leave', () {
    final h = Harness();
    final d = LeaveData.server({
      ...h.base(),
      'data': {'kind': 'отгул'},
      'comment': 'Исходное заявление',
    });
    expect(d.kind, 'отгул');
    expect(d.validForSave, false);
    expect(d.content, 'Исходное заявление');
  });
  test('existing timestamps, lines and attachments remain intact', () {
    final h = Harness();
    final d = LeaveData.server({
      ...h.base(),
      'startDate': '2026-12-01T13:00:00+05:00',
      'attachments': [
        {
          'originalName': 'Основание.pdf',
          'fileName': 'f.pdf',
          'path': '/uploads/f.pdf',
        },
      ],
    });
    expect(d.changes()['startDate'], '2026-12-01T13:00:00+05:00');
    expect(d.attachments.length, 1);
  });
  test('load has no empty record and directory remains self-scoped', () async {
    final h = Harness();
    final c = await h.start();
    expect(h.posts, 0);
    expect(h.local.saved, null);
    expect(c.people.length, 1);
    expect(c.people.single['organization'], 'Организация А');
  });
  for (final kind in leaveKinds.keys) {
    test('create $kind, repeated save and typed dates', () async {
      final h = Harness();
      final c = await h.start();
      fill(c);
      c.edit((d) => d.chooseKind(kind));
      expect(await c.save(), true);
      final key = c.record.clientDraftKey;
      expect(h.server!['type'], 'LEAVE');
      expect((h.server!['data'] as Map)['kind'], kind);
      if (kind == 'увольнение') expect(h.server!['endDate'], null);
      await c.save();
      expect(h.posts, 1);
      expect(h.patches, 0);
      expect(c.record.clientDraftKey, key);
    });
  }
  test('invalid range never mutates server and correction succeeds', () async {
    final h = Harness();
    final c = await h.start();
    fill(c);
    c.edit((d) => d.end = '2026-11-01');
    expect(await c.save(), false);
    expect(h.posts, 0);
    c.edit((d) => d.end = d.start);
    expect(await c.save(), true);
  });
  test(
    'double save is blocked and missing date preflight is blocked',
    () async {
      final h = Harness();
      final c = await h.start();
      final first = c.save(continueToPreview: true);
      expect(await c.save(), false);
      await first;
      expect(h.posts, 1);
      expect(h.checks, 0);
      expect(c.issues, isNotEmpty);
    },
  );
  test(
    'preflight checks version, edit resets ready, no signature/order creation',
    () async {
      final h = Harness();
      final c = await h.start();
      fill(c);
      await c.save(continueToPreview: true);
      expect(c.preview, true);
      expect(
        h.requests.any(
          (r) => RegExp(r'/submit|/sign|/personnel-order').hasMatch(r.url.path),
        ),
        false,
      );
      c.edit((d) => d.extra = 'Правка');
      expect(c.preview, false);
      expect(c.route, isEmpty);
      h.preflightVersion = '2026-12-01T10:00:00Z';
      await c.save(continueToPreview: true);
      expect(c.failure!.kind, ApiErrorKind.conflict);
    },
  );
  test('server preflight issues remain visible', () async {
    final h = Harness()..preflightReady = false;
    final c = await h.start();
    fill(c);
    await c.save(continueToPreview: true);
    expect(c.preview, false);
    expect(c.issues, ['Маршрут не настроен.']);
  });
  test('unknown create outcome resolves with GET, not POST replay', () async {
    final h = Harness()..loseCreate = true;
    final c = await h.start();
    fill(c);
    await c.save();
    h.loseCreate = false;
    expect(await c.save(), true);
    expect(h.posts, 1);
  });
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
  test('returned statement with existing order edits only statement', () async {
    final h = Harness()..order = linked();
    h.server = {
      ...h.base(),
      'status': 'Отклонено',
      'data': {
        'kind': 'отпуск',
        'requestExtra': '',
        'reason': 'Исправьте дату',
      },
    };
    final c = await h.start(existing: true);
    expect(c.data.personnelOrder!.id, orderId);
    expect(c.data.returnedReason, 'Исправьте дату');
    c.edit((d) {
      d.start = '2027-01-01';
      d.end = '2027-01-02';
    });
    expect(await c.save(), true);
    expect(h.patches, 1);
    expect(
      h.requests.where((r) => r.method == 'PATCH').single.url.path,
      '/api/documents/$id',
    );
    expect(h.lastPatch!.containsKey('personnelOrder'), false);
    expect(h.lastPatch!['expectedUpdatedAt'], version);
    expect(c.data.personnelOrder!.status, 'Отклонено');
    expect(jsonEncode(h.local.saved!.payload), isNot(contains(orderId)));
  });
  test('linked order metadata is refreshed on local draft recovery', () async {
    final h = Harness();
    final c = await h.start();
    fill(c);
    await c.save();
    final saved = h.local.saved!;
    h.server = {...h.server!, 'personnelOrder': linked('Черновик')};
    final restored = await h.start(initial: saved);
    expect(restored.loaded, true);
    expect(restored.data.personnelOrder!.status, 'Черновик');
    expect(restored.data.start, '2026-12-01');
    expect(restored.record.clientDraftKey, saved.clientDraftKey);
  });
  test('lost PATCH outcome is reconciled without replay', () async {
    final h = Harness();
    h.server = h.base();
    final c = await h.start(existing: true);
    c.edit((d) => d.extra = 'Исправлено');
    h.losePatch = true;
    await c.save();
    h.losePatch = false;
    expect(await c.save(), true);
    expect(h.patches, 1);
  });
  test('PATCH conflict retains input until explicit reload', () async {
    final h = Harness();
    h.server = h.base();
    final c = await h.start(existing: true);
    c.edit((d) => d.extra = 'Моя правка');
    h.patchCode = 409;
    await c.save();
    expect(c.blocked, true);
    expect(c.data.extra, 'Моя правка');
    await c.save();
    expect(h.patches, 1);
    await c.reloadServer();
    expect(c.blocked, false);
    expect(c.data.extra, '');
  });
  test(
    'another author, type and final refusal never enter editable form',
    () async {
      for (final change in [
        {'authorId': 'B'},
        {'type': 'HR_CHANGE'},
        {'status': 'Отказано'},
      ]) {
        final h = Harness();
        h.server = {...h.base(), ...change};
        final c = await h.start(existing: true);
        expect(c.loaded, false);
        expect(h.posts, 0);
      }
    },
  );
  test('changed base version prevents local payload opening', () async {
    final h = Harness();
    final c = await h.start();
    fill(c);
    await c.save();
    final saved = h.local.saved!;
    h.server = {...h.server!, 'updatedAt': '2026-12-01T10:00:00Z'};
    final restored = await h.start(initial: saved);
    expect(restored.loaded, false);
    expect(restored.data.start, '');
    expect(restored.failure!.kind, ApiErrorKind.conflict);
  });
  test('bad linked order response is not shown as valid', () async {
    final h = Harness()..order = {'id': '../../secret', 'status': 'Подписан'};
    h.server = h.base();
    final c = await h.start(existing: true);
    expect(c.loaded, false);
    expect(c.failure!.kind, ApiErrorKind.invalidResponse);
  });
  for (final code in [401, 403, 404, 409, 500]) {
    test('read $code prevents edit and can be retried safely', () async {
      final h = Harness()..readCode = code;
      final c = await h.start();
      expect(c.loaded, false);
      expect(h.posts, 0);
      if (code != 401) {
        h.readCode = 200;
        await c.load();
        expect(c.loaded, true);
      }
    });
  }
  test('offline recovery and storage failure never confirm save', () async {
    final h = Harness()..offline = true;
    final c = await h.start();
    expect(c.loaded, false);
    h.offline = false;
    await c.load();
    fill(c);
    h.local.error = const LocalFailure(LocalError.storage);
    await c.save();
    expect(h.posts, 0);
    expect(c.data.start, '2026-12-01');
    h.local.error = null;
    expect(await c.save(), true);
  });
  test(
    'foreign local identity and missing route permission are denied',
    () async {
      final h = Harness();
      final c = await h.start(
        initial: DraftRecord.create(
          userId: 'B',
          scope: 'document:create:LEAVE',
          payload: {'type': 'LEAVE'},
        ),
      );
      expect(c.ready, false);
      expect(
        routeFor(
          '/work/documents/new/leave',
        )!.allows(SessionUser.parse({...f.userJson('A'), 'permissions': []})),
        false,
      );
    },
  );
  test(
    'cancel picker and in-flight upload do not attach late result',
    () async {
      final h = Harness();
      final c = await h.start();
      await c.attach(MediaSource.file);
      expect(h.uploads, 0);
      h.local.picker = Completer()
        ..complete(
          PreparedMedia(
            id: newLocalId(),
            name: 'Основание.pdf',
            mimeType: 'application/pdf',
            purpose: UploadPurpose.general,
            updatedAt: DateTime.now(),
            bytes: Uint8List.fromList([1, 2, 3, 4]),
          ),
        );
      h.uploadGate = Completer();
      final upload = c.attach(MediaSource.file);
      await settle();
      c.cancelUpload();
      h.uploadGate!.complete(
        json({
          'originalName': 'Основание.pdf',
          'fileName': 'f.pdf',
          'path': '/uploads/f.pdf',
        }),
      );
      await upload;
      expect(c.data.attachments, isEmpty);
      expect(h.uploads, 1);
    },
  );
  test('background clears private fields and rejects late read', () async {
    final h = Harness();
    await h.session.restore();
    h.peopleGate = Completer();
    final c = LeaveController(h.session, local: h.local);
    addTearDown(c.dispose);
    final load = c.load();
    h.session.setActive(false);
    h.peopleGate!.complete(json([]));
    await load;
    expect(c.ready, false);
    expect(c.data.personId, '');
    expect(c.people, isEmpty);
  });
  testWidgets(
    'chooser passes stable LEAVE identity without empty server record',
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
      await tester.tap(find.byKey(const ValueKey('type:LEAVE')));
      await tester.pumpAndSettle();
      final key = tester
          .widget<DocumentCreationView>(find.byType(DocumentCreationView))
          .controller
          .selected!
          .clientDraftKey;
      await reveal(tester, 'Открыть форму');
      await tester.tap(find.text('Открыть форму'));
      await tester.pumpAndSettle();
      expect(find.byType(LeaveView), findsOneWidget);
      expect(model(tester).record.clientDraftKey, key);
      expect(find.byType(AppRootNavigation), findsNothing);
      expect(h.posts, 0);
    },
  );
  for (final width in [320.0, 390.0]) {
    for (final scale in [1.0, 1.3, 2.0]) {
      for (final dark in [false, true]) {
        testWidgets('layout $width $scale $dark', (tester) async {
          final h = Harness();
          await mount(tester, h, width: width, scale: scale, dark: dark);
          expect(tester.takeException(), null);
          await capture(
            tester,
            'form-${width.toInt()}-$scale-${dark ? 'dark' : 'light'}',
          );
          await reveal(tester, 'Продолжить');
          await tester.tap(find.text('Продолжить'));
          await tester.pumpAndSettle();
          expect(find.text('Проверка заявления'), findsOneWidget);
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
  testWidgets('paid/unpaid/dismissal fields and generated preview', (
    tester,
  ) async {
    final h = Harness();
    await mount(tester, h);
    final c = model(tester);
    for (final (label, value) in [
      ('Начало', '2026-12-01'),
      ('Окончание', '2026-12-01'),
      ('Основание и дополнительные сведения', 'Семейные обстоятельства'),
    ]) {
      await reveal(tester, label);
      await tester.enterText(find.byKey(ValueKey('0:$label')), value);
      await tester.pumpAndSettle();
    }
    FocusManager.instance.primaryFocus?.unfocus();
    await c.persist();
    await tester.drag(find.byType(ListView), const Offset(0, 2500));
    await tester.pumpAndSettle();
    await capture(tester, 'filled-paid');
    for (final (kind, label, name) in [
      ('без содержания', 'Отпуск без содержания', 'filled-unpaid'),
      ('увольнение', 'Увольнение', 'filled-dismissal'),
    ]) {
      await tester.drag(find.byType(ListView), const Offset(0, 2500));
      await tester.pumpAndSettle();
      await tester.tap(find.byType(DropdownButtonFormField<String>).first);
      await tester.pumpAndSettle();
      await tester.tap(find.text(label).last);
      await tester.pumpAndSettle();
      expect(c.data.kind, kind);
      if (kind == 'увольнение') {
        expect(find.text('Окончание'), findsNothing);
        expect(c.data.end, '');
      }
      await capture(tester, name);
    }
    await reveal(tester, 'Продолжить');
    await tester.tap(find.text('Продолжить'));
    await tester.pumpAndSettle();
    await reveal(tester, 'Проверить и продолжить');
    await tester.tap(find.text('Проверить и продолжить'));
    await tester.pumpAndSettle();
    expect(c.preview, true);
    await reveal(tester, 'Подписать и отправить');
    expect(
      tester
          .widget<AppButton>(
            find.widgetWithText(AppButton, 'Подписать и отправить'),
          )
          .onPressed,
      null,
    );
    await capture(tester, 'filled-preview');
    await reveal(tester, 'Вернуться к исправлению');
    await tester.tap(find.text('Вернуться к исправлению'));
    await tester.pumpAndSettle();
    expect(find.text('Дата увольнения'), findsOneWidget);
  });
  testWidgets('returned statement shows linked order and return reason', (
    tester,
  ) async {
    final h = Harness()..order = linked();
    h.server = {
      ...h.base(),
      'status': 'Отклонено',
      'data': {
        'kind': 'отпуск',
        'requestExtra': '',
        'reason': 'Исправьте дату',
      },
    };
    await mount(tester, h, serverId: id);
    expect(find.text('Причина возврата: Исправьте дату'), findsOneWidget);
    await reveal(tester, 'Связанный приказ');
    expect(find.text('Статус сервера: Отклонено'), findsOneWidget);
    await capture(tester, 'returned-order');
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
    'unsupported',
  ]) {
    testWidgets('state $state', (tester) async {
      final h = Harness();
      if (state == 'loading') h.peopleGate = Completer();
      if (state == 'empty') h.emptyPeople = true;
      if (state == 'offline') h.offline = true;
      if (['403', '404', '409'].contains(state)) h.readCode = int.parse(state);
      if (state == 'denied') h.permissions = [];
      if (state == 'unsupported') {
        h.server = {
          ...h.base(),
          'data': {'kind': 'больничный'},
          'comment': 'Существующее заявление',
        };
      }
      await mount(
        tester,
        h,
        width: 320,
        scale: 2,
        dark: true,
        pending: state == 'loading',
        serverId: state == 'unsupported' ? id : null,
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
  test(
    'second metadata GET conflict cannot expose recovered local fields',
    () async {
      final h = Harness();
      final c = await h.start();
      fill(c);
      await c.save();
      final saved = h.local.saved!;
      var reads = 0;
      h.getOverride = (r) async => json({
        ...h.server!,
        if (++reads == 2) 'updatedAt': '2026-12-01T10:00:00Z',
      });
      final restored = await h.start(initial: saved);
      expect(reads, 2);
      expect(restored.loaded, false);
      expect(restored.data.start, '');
      expect(restored.failure!.kind, ApiErrorKind.conflict);
    },
  );
  test(
    'second metadata GET forbidden does not fall back to stale order',
    () async {
      final h = Harness()..order = linked();
      final c = await h.start();
      fill(c);
      await c.save();
      final saved = h.local.saved!;
      var reads = 0;
      h.getOverride = (r) async =>
          ++reads == 2 ? json({}, 403) : json(h.server);
      final restored = await h.start(initial: saved);
      expect(restored.loaded, false);
      expect(restored.data.personnelOrder, null);
      expect(restored.data.start, '');
    },
  );
  test('background during metadata GET rejects late owner data', () async {
    final h = Harness();
    final c = await h.start();
    fill(c);
    await c.save();
    final saved = h.local.saved!;
    var reads = 0;
    final gate = Completer<http.Response>();
    h.getOverride = (r) async => ++reads == 2 ? gate.future : json(h.server);
    final restored = LeaveController(h.session, initial: saved, local: h.local);
    addTearDown(restored.dispose);
    final load = restored.load();
    await settle();
    expect(reads, 2);
    h.session.setActive(false);
    gate.complete(json({...h.server!, 'personnelOrder': linked()}));
    await load;
    expect(restored.ready, false);
    expect(restored.data.start, '');
    expect(restored.data.personnelOrder, null);
  });
  testWidgets('legacy text replacement requires explicit confirmation', (
    tester,
  ) async {
    final h = Harness();
    h.server = {
      ...h.base(),
      'comment': 'Исходный нестандартный текст',
      'data': {'kind': 'отпуск'},
    };
    await mount(tester, h, serverId: id);
    final c = model(tester);
    await reveal(tester, 'Собрать текст по датам');
    await capture(tester, 'legacy-text');
    await tester.tap(find.text('Собрать текст по датам'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Отмена'));
    await tester.pumpAndSettle();
    expect(c.data.content, 'Исходный нестандартный текст');
    await tester.tap(find.text('Собрать текст по датам'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Продолжить').last);
    await tester.pumpAndSettle();
    expect(c.data.legacyText, null);
    expect(c.data.content, contains('01.12.2026'));
  });
}
