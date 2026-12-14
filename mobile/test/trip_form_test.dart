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
import 'package:as_connect_mobile/features/trip_form/trip_controller.dart';
import 'package:as_connect_mobile/features/trip_form/trip_model.dart';
import 'package:as_connect_mobile/features/trip_form/trip_view.dart';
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
const otherPerson = 'b430d4f1-48ba-422d-8059-000000000004';
const thirdPerson = 'b430d4f1-48ba-422d-8059-000000000005';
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
          ...f.userJson(account, permissions: permissions, role: role),
          'personId': person,
          'departmentId': department,
        });
      }
      if (path.endsWith('/people')) {
        if (peopleGate != null) return peopleGate!.future;
        return json(emptyPeople ? [] : directory, peopleCode);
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
                  {'field': 'tripEmployees', 'message': preflightIssue},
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
  final directory = <Map<String, Object?>>[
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
      'id': otherPerson,
      'name': 'Бекзат Второй',
      'departmentId': department,
      'department': {'name': 'Отдел сервиса'},
    },
    {
      'id': thirdPerson,
      'name': 'Дина Третья',
      'departmentId': department,
      'department': {'name': 'Отдел сервиса'},
    },
  ];
  late final SessionController session;
  final local = MemoryLocal(), requests = <http.Request>[];
  String role = 'NONE';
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
  String preflightIssue = 'Маршрут не настроен.';
  Map<String, Object?>? server, lastPatch, order;
  Future<http.Response> Function(http.Request)? getOverride;
  Completer<http.Response>? peopleGate, readGate, writeGate, uploadGate;
  Map<String, Object?> base() => {
    'id': id,
    'type': 'TRIP',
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
    'subject': 'Рабочая встреча',
    'comment': 'Комментарий',
    'destination': 'Астана',
    'amount': 0,
    'startDate': '2026-12-01T00:00:00.000Z',
    'endDate': '2026-12-01T00:00:00.000Z',
    'data': {'region': ''},
    'personnelOrder': order,
    'lines': [],
    'attachments': [],
  };
  Future<TripController> start({
    DraftRecord? initial,
    bool existing = false,
  }) async {
    await session.restore();
    final c = TripController(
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

TripData valid() => TripData()
  ..personId = person
  ..departmentId = department
  ..destination = 'Астана'
  ..purpose = 'Рабочая встреча'
  ..start = '2026-12-01'
  ..end = '2026-12-02';
void fill(TripController c) => c.edit((d) {
  d.destination = 'Астана';
  d.purpose = 'Рабочая встреча';
  d.start = '2026-12-01';
  d.end = '2026-12-02';
});
Map<String, Object?> budget(String personId, {num daily = 0, num stay = 0}) => {
  'personId': personId,
  'daily': daily,
  'stay': stay,
  'transport': 0,
  'taxi': 0,
  'fuel': 0,
  'office': 0,
};
Future<void> settle() async {
  for (var i = 0; i < 8; i++) {
    await Future<void>.delayed(Duration.zero);
  }
}

Future<void> capture(WidgetTester tester, String name) async {
  if (!const bool.fromEnvironment('CAPTURE_S18')) return;
  final boundary = tester.renderObject<RenderRepaintBoundary>(
    find.byKey(const ValueKey('capture')),
  );
  await tester.runAsync(() async {
    final image = await boundary.toImage(pixelRatio: 1),
        bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    final dir = Directory('../outputs/mobile/S18')..createSync(recursive: true);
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
        child: TripView(
          session: h.session,
          local: h.local,
          serverId: serverId,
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

TripController model(WidgetTester tester) {
  final dynamic state = tester.state(find.byType(TripView));
  return state.model as TripController;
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
  for (final (start, end, days) in [
    ('2026-12-01', '2026-12-01', 1),
    ('2028-02-28', '2028-03-01', 3),
    ('2026-12-31', '2027-01-01', 2),
    ('2026-03-28', '2026-03-30', 3),
    ('2026-12-02', '2026-12-01', 0),
    ('2027-02-29', '2027-03-01', 0),
    ('', '', 0),
  ]) {
    test('inclusive period $start $end', () {
      final d = valid()
        ..start = start
        ..end = end;
      expect(d.days, days);
    });
  }
  test(
    'multiple PERSON/ITEM lines use exact minor units and keep all participants',
    () {
      final d = valid();
      d.addParticipant(otherPerson, 'Бекзат');
      d.lines.first.quantity = '3';
      d.lines.first.price = '0,10';
      d.lines.add(DocumentLine(name: 'Сбор', total: '0,02'));
      expect(d.amountMinor, 32);
      expect(d.participantIds, {person, otherPerson});
      final dto = d.changes();
      expect((dto['lines'] as List).length, 2);
      expect(dto['amount'], 0.32);
      expect((dto['data'] as Map).containsKey('employees'), false);
      expect(TripData.local(d.local()).amountMinor, 32);
    },
  );
  test(
    'participant selection is unique and removal removes participant expenses',
    () {
      final d = valid();
      d.addParticipant(otherPerson, 'Бекзат');
      d.addParticipant(otherPerson, 'Бекзат');
      expect(d.lines.length, 1);
      d.lines.add(
        DocumentLine(
          lineType: 'PERSON',
          personId: otherPerson,
          name: 'Ещё расход',
          total: '1',
        ),
      );
      d.removeParticipant(otherPerson);
      expect(d.lines, isEmpty);
      expect(d.participantIds, {person});
    },
  );
  for (final raw in ['-1', '0.001', 'NaN', '1000000000.01']) {
    test('invalid or excessive amount $raw is blocked before mutation', () {
      final d = valid()..legacyAmount = raw;
      expect(d.validForSave, false);
      expect(TripData.local(d.local()).legacyAmount, raw);
    });
  }
  test('zero cost trip and 1 billion amount follow actual service bounds', () {
    final d = valid();
    expect(d.issues, isEmpty);
    d.legacyAmount = '1000000000';
    expect(d.validForSave, true);
    expect(d.amountMinor, 100000000000);
  });
  test(
    'structured employee budgets preserve all six categories and unknown fields',
    () {
      final h = Harness();
      final d = TripData.server({
        ...h.base(),
        'amount': 0.32,
        'data': {
          'region': 'Алматы',
          'custom': 'keep',
          'employees': [
            {...budget(person, daily: 0.1, stay: 0.2), 'extra': 'keep'},
            budget(otherPerson, daily: 0.02),
          ],
        },
      });
      expect(d.employeeBudgets, true);
      expect(d.employeeMinor, 32);
      expect(d.amountMinor, 32);
      final data = d.changes()['data'] as Map;
      expect((data['employees'] as List).length, 2);
      expect(((data['employees'] as List).first as Map)['extra'], 'keep');
      expect(data['custom'], 'keep');
      expect(TripData.local(d.local()).employees.first.costs['stay'], '0.2');
    },
  );
  test(
    'mixed lines and structured budgets do not double count and must match',
    () {
      final h = Harness();
      final d = TripData.server({
        ...h.base(),
        'amount': 10,
        'data': {
          'employees': [budget(person, daily: 10)],
        },
        'lines': [
          {
            'lineType': 'ITEM',
            'name': 'Билет',
            'quantity': 1,
            'totalAmount': 10,
          },
        ],
      });
      expect(d.amountMinor, 1000);
      expect(d.issues, isEmpty);
      d.employees.first.costs['daily'] = '11';
      expect(
        d.issues,
        contains(
          'Сумма строк должна совпадать с персональными бюджетами участников.',
        ),
      );
    },
  );
  test(
    'legacy amount and original timestamps are preserved without conversion',
    () {
      final h = Harness();
      final d = TripData.server({
        ...h.base(),
        'amount': 100.25,
        'startDate': '2026-12-01T13:00:00+05:00',
      });
      expect(d.employeeBudgets, false);
      expect(d.lines, isEmpty);
      expect(d.changes()['amount'], 100.25);
      expect(d.changes()['startDate'], '2026-12-01T13:00:00+05:00');
    },
  );
  test(
    'malformed employee collection is rejected rather than silently dropped',
    () {
      final h = Harness();
      expect(
        () => TripData.server({
          ...h.base(),
          'data': {'employees': 'invalid'},
        }),
        throwsA(isA<ApiFailure>()),
      );
    },
  );
  test('missing purpose or destination blocks continuation only', () {
    final d = valid()
      ..purpose = ''
      ..destination = '';
    expect(d.validForSave, true);
    expect(d.issues, contains('Укажите цель командировки.'));
    expect(d.issues, contains('Укажите направление командировки.'));
  });
  test('read does not create records and NONE sees only self', () async {
    final h = Harness();
    final c = await h.start();
    expect(h.posts, 0);
    expect(h.local.saved, null);
    expect(c.people.length, 1);
  });
  test(
    'several participants and long destination are sent in one stable document',
    () async {
      final h = Harness()..role = 'MANAGER';
      final c = await h.start();
      fill(c);
      final long = List.filled(
        12,
        'Город, организация и подразделение',
      ).join(', ');
      c.edit((d) {
        d.destination = long;
        d.addParticipant(otherPerson, 'Бекзат');
        d.addParticipant(thirdPerson, 'Дина');
        d.lines.first.total = '100,25';
      });
      expect(await c.save(), true);
      expect(h.server!['destination'], long);
      expect((h.server!['lines'] as List).length, 2);
      expect(c.data.participantIds.length, 3);
      final key = c.record.clientDraftKey;
      await c.save();
      expect(h.posts, 1);
      expect(h.patches, 0);
      expect(c.record.clientDraftKey, key);
      c.edit((d) => d.comment = 'Исправлено');
      await c.save();
      expect(h.patches, 1);
      expect(h.lastPatch!['expectedUpdatedAt'], version);
      for (final key in ['type', 'personId', 'departmentId', 'status']) {
        expect(h.lastPatch!.containsKey(key), false);
      }
    },
  );
  test('empty purpose saves draft and does not start preflight', () async {
    final h = Harness();
    final c = await h.start();
    await c.save(continueToPreview: true);
    expect(h.posts, 1);
    expect(h.checks, 0);
    expect(c.preview, false);
  });
  test('double save is blocked', () async {
    final h = Harness();
    final c = await h.start();
    fill(c);
    final save = c.save();
    expect(await c.save(), false);
    await save;
    expect(h.posts, 1);
  });
  test('refresh detects deleted participant without losing inputs', () async {
    final h = Harness()..role = 'MANAGER';
    final c = await h.start();
    fill(c);
    c.edit((d) => d.addParticipant(otherPerson, 'Бекзат'));
    h.directory.removeWhere((p) => p['id'] == otherPerson);
    await c.refreshPeople();
    expect(c.data.unavailableIds, {otherPerson});
    expect(c.data.destination, 'Астана');
    await c.save(continueToPreview: true);
    expect(h.checks, 0);
    expect(c.preview, false);
    expect(c.data.lines.single.personId, otherPerson);
    c.edit((d) => d.removeParticipant(otherPerson));
    await c.save(continueToPreview: true);
    expect(c.preview, true);
  });
  test('directory failure preserves valid fields and retry succeeds', () async {
    final h = Harness();
    final c = await h.start();
    fill(c);
    h.peopleCode = 500;
    await c.refreshPeople();
    expect(c.failure!.kind, ApiErrorKind.server);
    expect(c.loaded, true);
    expect(c.data.purpose, 'Рабочая встреча');
    h.peopleCode = 200;
    await c.refreshPeople();
    expect(c.failure, null);
    expect(c.data.destination, 'Астана');
  });
  test(
    'authoritative preflight can reject participant deleted after directory read',
    () async {
      final h = Harness()
        ..preflightReady = false
        ..preflightIssue =
            'В командировке есть недоступные или уволенные сотрудники. Проверьте список участников.';
      final c = await h.start();
      fill(c);
      await c.save(continueToPreview: true);
      expect(c.preview, false);
      expect(c.issues, [h.preflightIssue]);
    },
  );
  test(
    'readiness resets after edit and version mismatch blocks preview',
    () async {
      final h = Harness();
      final c = await h.start();
      fill(c);
      await c.save(continueToPreview: true);
      expect(c.preview, true);
      c.edit((d) => d.purpose = 'Правка');
      expect(c.preview, false);
      h.preflightVersion = '2026-12-01T10:00:00Z';
      await c.save(continueToPreview: true);
      expect(c.failure!.kind, ApiErrorKind.conflict);
      expect(
        h.requests.any(
          (r) => RegExp(r'/submit|/sign|/booking').hasMatch(r.url.path),
        ),
        false,
      );
    },
  );
  test('unknown create reconciles with GET without replay', () async {
    final h = Harness()..loseCreate = true;
    final c = await h.start();
    fill(c);
    await c.save();
    h.loseCreate = false;
    expect(await c.save(), true);
    expect(h.posts, 1);
  });
  test('unknown create with no record blocks replay', () async {
    final h = Harness()..loseCreate = true;
    final c = await h.start();
    fill(c);
    await c.save();
    h.server = null;
    await c.save();
    expect(h.posts, 1);
    expect(c.blocked, true);
  });
  test('unknown PATCH reconciles once and retains stable identity', () async {
    final h = Harness();
    h.server = h.base();
    final c = await h.start(existing: true);
    c.edit((d) => d.purpose = 'Правка');
    h.losePatch = true;
    await c.save();
    h.losePatch = false;
    expect(await c.save(), true);
    expect(h.patches, 1);
  });
  test(
    'conflicting PATCH preserves edits until explicit server reload',
    () async {
      final h = Harness();
      h.server = h.base();
      final c = await h.start(existing: true);
      c.edit((d) => d.purpose = 'Моя правка');
      h.patchCode = 409;
      await c.save();
      expect(c.data.purpose, 'Моя правка');
      expect(c.blocked, true);
      await c.save();
      expect(h.patches, 1);
      await c.reloadServer();
      expect(c.blocked, false);
      expect(c.data.purpose, 'Рабочая встреча');
    },
  );
  test('local recovery preserves participants and checks version', () async {
    final h = Harness()..role = 'MANAGER';
    final c = await h.start();
    fill(c);
    c.edit((d) => d.addParticipant(otherPerson, 'Бекзат'));
    await c.save();
    final saved = h.local.saved!;
    final restored = await h.start(initial: saved);
    expect(restored.data.participantIds, {person, otherPerson});
    expect(restored.record.clientDraftKey, saved.clientDraftKey);
    h.server = {...h.server!, 'updatedAt': '2026-12-01T10:00:00Z'};
    final stale = await h.start(initial: saved);
    expect(stale.loaded, false);
    expect(stale.data.destination, '');
  });
  for (final code in [401, 403, 404, 409, 500]) {
    test('read $code keeps unchecked data inaccessible', () async {
      final h = Harness()..readCode = code;
      final c = await h.start();
      expect(c.loaded, false);
      expect(h.posts, 0);
    });
  }
  test('other owner/type or final refusal cannot be edited', () async {
    for (final patch in [
      {'authorId': 'B'},
      {'type': 'ADVANCE'},
      {'status': 'Отказано'},
    ]) {
      final h = Harness();
      h.server = {...h.base(), ...patch};
      final c = await h.start(existing: true);
      expect(c.loaded, false);
      expect(c.editable, false);
    }
  });
  test('offline and storage errors do not confirm mutation', () async {
    final h = Harness()..offline = true;
    final c = await h.start();
    expect(c.loaded, false);
    h.offline = false;
    await c.load();
    fill(c);
    h.local.error = const LocalFailure(LocalError.storage);
    await c.save();
    expect(h.posts, 0);
    h.local.error = null;
    expect(await c.save(), true);
  });
  test('missing permission and foreign local owner are denied', () async {
    final h = Harness();
    final c = await h.start(
      initial: DraftRecord.create(
        userId: 'B',
        scope: 'document:create:TRIP',
        payload: {'type': 'TRIP'},
      ),
    );
    expect(c.ready, false);
    expect(
      routeFor(
        '/work/documents/new/trip',
      )!.allows(SessionUser.parse({...f.userJson('A'), 'permissions': []})),
      false,
    );
  });
  test('cancel picker/upload ignores late attachment', () async {
    final h = Harness();
    final c = await h.start();
    await c.attach(MediaSource.file);
    expect(h.uploads, 0);
    h.local.picker = Completer()
      ..complete(
        PreparedMedia(
          id: newLocalId(),
          name: 'Смета.pdf',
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
        'originalName': 'Смета.pdf',
        'fileName': 'f.pdf',
        'path': '/uploads/f.pdf',
      }),
    );
    await upload;
    expect(c.data.attachments, isEmpty);
    expect(h.uploads, 1);
  });
  test(
    'late directory refresh after background cannot repopulate private fields',
    () async {
      final h = Harness();
      final c = await h.start();
      fill(c);
      h.peopleGate = Completer();
      final refresh = c.refreshPeople();
      h.session.setActive(false);
      h.peopleGate!.complete(json(h.directory));
      await refresh;
      expect(c.ready, false);
      expect(c.people, isEmpty);
      expect(c.data.destination, '');
    },
  );
  testWidgets(
    'chooser passes same TRIP identity without creating server record',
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
      await tester.tap(find.byKey(const ValueKey('type:TRIP')));
      await tester.pumpAndSettle();
      final key = tester
          .widget<DocumentCreationView>(find.byType(DocumentCreationView))
          .controller
          .selected!
          .clientDraftKey;
      await reveal(tester, 'Открыть форму');
      await tester.tap(find.text('Открыть форму'));
      await tester.pumpAndSettle();
      expect(find.byType(TripView), findsOneWidget);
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
          expect(tester.takeException(), null);
          await capture(
            tester,
            'form-${width.toInt()}-$scale-${dark ? 'dark' : 'light'}',
          );
          await reveal(tester, 'Продолжить');
          await tester.tap(find.text('Продолжить'));
          await tester.pumpAndSettle();
          expect(find.text('Проверка командировки'), findsOneWidget);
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
  testWidgets('participant search, removal, long destination, cost and preview', (
    tester,
  ) async {
    final h = Harness()..role = 'MANAGER';
    await mount(tester, h);
    final c = model(tester);
    for (final (label, value) in [
      (
        'Направление',
        'Астана, представительство компании и производственная площадка на территории промышленной зоны',
      ),
      ('Цель командировки', 'Переговоры и проверка оборудования'),
      ('Начало', '2026-12-01'),
      ('Окончание', '2026-12-02'),
    ]) {
      await reveal(tester, label);
      await tester.enterText(find.byKey(ValueKey('0:$label')), value);
      await tester.pumpAndSettle();
    }
    FocusManager.instance.primaryFocus?.unfocus();
    await c.persist();
    await tester.drag(find.byType(ListView), const Offset(0, 2500));
    await tester.pumpAndSettle();
    await capture(tester, 'filled-route');
    await reveal(tester, 'Добавить участника');
    await tester.tap(find.text('Добавить участника'));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.widgetWithText(TextField, 'Поиск сотрудников'),
      'Бекзат',
    );
    await tester.pumpAndSettle();
    expect(find.text('Дина Третья'), findsNothing);
    await capture(tester, 'participant-search');
    await tester.tap(find.text('Бекзат Второй'));
    await tester.pumpAndSettle();
    expect(c.data.participantIds, {person, otherPerson});
    await reveal(tester, 'Расходы');
    await tester.tap(find.text('Расходы'));
    await tester.pumpAndSettle();
    for (final (label, value) in [
      ('Количество 1', '3'),
      ('Цена, ₸ 1', '1200,50'),
    ]) {
      await reveal(tester, label);
      await tester.enterText(find.byKey(ValueKey('1:$label')), value);
      await tester.pumpAndSettle();
    }
    FocusManager.instance.primaryFocus?.unfocus();
    await c.persist();
    await tester.pumpAndSettle();
    await reveal(tester, 'Цена, ₸ 1');
    await capture(tester, 'filled-expenses');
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
    await reveal(tester, 'Удалить участника');
    await tester.tap(find.text('Удалить участника'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Продолжить').last);
    await tester.pumpAndSettle();
    expect(c.data.participantIds, {person});
  });
  testWidgets(
    'existing structured participant budget stays editable without conversion',
    (tester) async {
      final h = Harness()..role = 'MANAGER';
      h.server = {
        ...h.base(),
        'amount': 100,
        'data': {
          'employees': [
            budget(person, daily: 60),
            budget(otherPerson, stay: 40),
          ],
        },
      };
      await mount(tester, h, serverId: id, width: 320, scale: 2, dark: true);
      final c = model(tester);
      expect(c.data.employeeBudgets, true);
      await reveal(tester, 'Расходы');
      await tester.tap(find.text('Расходы'));
      await tester.pumpAndSettle();
      await reveal(tester, 'Суточные 1');
      await capture(tester, 'structured-budget');
      expect(tester.takeException(), null);
      expect(c.data.employeeMinor, 10000);
    },
  );
  testWidgets('deleted participant is shown until explicitly removed', (
    tester,
  ) async {
    final h = Harness()..role = 'MANAGER';
    h.server = {
      ...h.base(),
      'lines': [
        {
          'lineType': 'PERSON',
          'personId': otherPerson,
          'name': 'Проезд',
          'quantity': 1,
          'totalAmount': 10,
        },
      ],
      'amount': 10,
    };
    h.directory.removeWhere((p) => p['id'] == otherPerson);
    await mount(tester, h, serverId: id);
    expect(model(tester).data.unavailableIds, {otherPerson});
    await reveal(tester, 'Недоступный участник');
    await capture(tester, 'deleted-participant');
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
  test('confirmed save triggers invalidation, conflict does not', () async {
    final h = Harness();
    await h.session.restore();
    var invalidations = 0;
    final c = TripController(
      h.session,
      local: h.local,
      onSaved: () => invalidations++,
    );
    addTearDown(c.dispose);
    await c.load();
    fill(c);
    await c.save();
    expect(invalidations, 1);
    c.edit((d) => d.purpose = 'Правка');
    h.patchCode = 409;
    await c.save();
    expect(invalidations, 1);
    await c.refreshPeople();
    expect(c.blocked, true);
    expect(c.failure!.kind, ApiErrorKind.conflict);
  });
  testWidgets('picker search supports large text and hides names after lock', (
    tester,
  ) async {
    final h = Harness()..role = 'MANAGER';
    await mount(tester, h, width: 320, scale: 2, dark: true);
    await reveal(tester, 'Добавить участника');
    await tester.tap(find.text('Добавить участника'));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.widgetWithText(TextField, 'Поиск сотрудников'),
      'Дина',
    );
    await tester.pumpAndSettle();
    expect(find.text('Бекзат Второй'), findsNothing);
    expect(find.text('Дина Третья'), findsOneWidget);
    expect(tester.takeException(), null);
    await capture(tester, 'picker-320-2.0');
    h.session.setActive(false);
    await tester.pumpAndSettle();
    expect(find.text('Дина Третья'), findsNothing);
    expect(model(tester).people, isEmpty);
  });
  testWidgets('bound primary participant remains immutable', (tester) async {
    final h = Harness();
    h.server = h.base();
    await mount(tester, h, serverId: id);
    await reveal(tester, 'Выбрать основного участника');
    expect(
      tester
          .widget<TextButton>(
            find.widgetWithText(TextButton, 'Выбрать основного участника'),
          )
          .onPressed,
      null,
    );
  });
}
