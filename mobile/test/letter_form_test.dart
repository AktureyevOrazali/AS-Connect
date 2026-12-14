import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;
import 'package:as_connect_mobile/app/route_policy.dart';
import 'package:as_connect_mobile/core/local_data/local_models.dart';
import 'package:as_connect_mobile/core/local_data/media_repository.dart';
import 'package:as_connect_mobile/core/network/api_client.dart';
import 'package:as_connect_mobile/core/session/session_controller.dart';
import 'package:as_connect_mobile/core/session/auth_repository.dart';
import 'package:as_connect_mobile/core/theme/app_theme.dart';
import 'package:as_connect_mobile/features/letter_form/letter_controller.dart';
import 'package:as_connect_mobile/features/letter_form/letter_model.dart';
import 'package:as_connect_mobile/features/letter_form/letter_templates.dart';
import 'package:as_connect_mobile/features/letter_form/letter_view.dart';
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
http.Response json(Object? v, [int code = 200]) => http.Response.bytes(
  utf8.encode(jsonEncode(v)),
  code,
  headers: {'content-type': 'application/json'},
);

class Local implements LetterLocalStore {
  final revisions = <String>[];
  DraftRecord? saved;
  LocalFailure? failure;
  Completer<PreparedMedia?>? picker;
  @override
  Future<DraftRecord> save(DraftRecord r, String? revision) async {
    if (failure != null) throw failure!;
    revisions.add('$revision == ${saved?.revision}');
    expect(revision, saved?.revision);
    saved = DraftRecord.fromJson({
      ...jsonDecode(jsonEncode(r.toJson())) as Map,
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
      if (r.url.path.endsWith('/me')) {
        return json({
          ...f.userJson(account),
          'personId': person,
          'departmentId': department,
        });
      }
      if (r.url.path.endsWith('/people')) {
        if (peopleGate != null) return peopleGate!.future;
        return json([
          {
            'id': person,
            'name': 'Әлия Тестовая',
            'departmentId': department,
            'department': {'name': 'Отдел сервиса'},
          },
        ], peopleCode);
      }
      if (r.url.path.endsWith('/upload')) {
        uploads++;
        if (uploadGate != null) return uploadGate!.future;
        return json({
          'originalName': 'чек.txt',
          'fileName': 'file.txt',
          'path': '/uploads/file.txt',
          'size': 4,
          'mimeType': 'text/plain',
        });
      }
      if (r.url.path.endsWith('/preflight')) {
        preflights++;
        return json({
          'ready': preflightReady,
          'issues': preflightReady
              ? []
              : [
                  {
                    'code': 'route',
                    'field': 'route',
                    'message': 'Маршрут не настроен.',
                  },
                ],
          'route': [
            {'id': 'manager', 'name': 'Руководитель'},
          ],
          'documentUpdatedAt': server?['updatedAt'],
        });
      }
      if (r.method == 'POST') {
        posts++;
        if (postCode >= 400) return json({}, postCode);
        server = {...base(), ...jsonDecode(r.body) as Map};
        if (loseCreate) throw StateError('private');
        return json(server, 201);
      }
      if (r.method == 'PATCH') {
        patches++;
        expect(
          (jsonDecode(r.body) as Map)['expectedUpdatedAt'],
          server!['updatedAt'],
        );
        if (patchCode >= 400) return json({}, patchCode);
        server = {
          ...server!,
          ...jsonDecode(r.body) as Map,
          'updatedAt': '2026-11-30T10:01:00.000Z',
        };
        if (losePatch) throw StateError('private');
        return json(server);
      }
      if (readFailure) throw StateError('private');
      return json(server, readCode);
    });
  }
  late final SessionController session;
  final local = Local(), requests = <http.Request>[];
  String account = 'A';
  Map<String, Object?>? server;
  int peopleCode = 200,
      readCode = 200,
      patchCode = 200,
      postCode = 201,
      posts = 0,
      patches = 0,
      uploads = 0,
      preflights = 0;
  bool loseCreate = false,
      losePatch = false,
      readFailure = false,
      preflightReady = true;
  Completer<http.Response>? peopleGate, uploadGate;
  Map<String, Object?> base() => {
    'id': id,
    'authorId': 'A',
    'type': 'LETTER',
    'status': 'Черновик',
    'updatedAt': version,
    'personId': person,
    'departmentId': department,
    'subject': 'Тема',
    'comment': 'Содержание',
    'data': {'region': ''},
    'lines': [],
    'attachments': [],
  };
  Future<LetterController> start({
    bool existing = false,
    DraftRecord? initial,
  }) async {
    await session.restore();
    final c = LetterController(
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

void complete(LetterController c) {
  c.edit((d) {
    d.subject = 'Проверка';
    d.extra = 'Содержание обращения';
  });
}

Future<void> settle() async {
  for (var i = 0; i < 8; i++) {
    await Future<void>.delayed(Duration.zero);
  }
}

Future<void> capture(WidgetTester tester, String name) async {
  if (!const bool.fromEnvironment('CAPTURE_S15')) return;
  final boundary = tester.renderObject<RenderRepaintBoundary>(
    find.byKey(const ValueKey('capture')),
  );
  await tester.runAsync(() async {
    final image = await boundary.toImage(pixelRatio: 1);
    final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    final dir = Directory('../outputs/mobile/S15')..createSync(recursive: true);
    File('${dir.path}/$name.png').writeAsBytesSync(bytes!.buffer.asUint8List());
    image.dispose();
  });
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
  for (final t in letterTemplates) {
    test(
      'template ${t['id']} renders and missing fields block continuation',
      () {
        final d = LetterData()
          ..templateId = t['id'] as String
          ..subject = t['subject'] as String
          ..personId = person
          ..departmentId = department;
        expect(d.content, contains('{{'));
        expect(d.issues, isNotEmpty);
        for (final field in d.fields) {
          d.values[field['key'] as String] = 'Әлия';
        }
        if (d.templateId == 'payment') {
          d.attachments.add({'originalName': 'счёт.pdf'});
        }
        expect(d.issues, isEmpty);
        expect(d.content, isNot(contains('{{')));
        expect(LetterData.local(d.local()).content, d.content);
      },
    );
  }
  test('decimal multiplication and sum use integer minor units', () {
    final d = LetterData()
      ..lines = [
        LetterLine(quantity: '3', price: '0,10'),
        LetterLine(quantity: '0,5', price: '0,01'),
      ];
    expect(d.totalMinor, 31);
    expect(minorText(d.totalMinor), '0,31');
    expect(d.lines.first.dto()['totalAmount'], 0.30);
    for (final bad in [
      '-1',
      'NaN',
      '1e2',
      '0.001',
      '1,234',
      '900719925474099100',
    ]) {
      expect(decimalMinor(bad), null);
    }
    expect(LetterLine(quantity: '0', price: '1').minor, null);
  });
  test('unknown template placeholder even empty token blocks continuation', () {
    expect(
      (LetterData()..subject = '{{}}').issues,
      contains('В тексте остались незаполненные поля шаблона.'),
    );
  });
  test('first save, repeated save and edit keep one server identity', () async {
    final h = Harness();
    final c = await h.start();
    expect(h.local.saved, null);
    expect(h.posts, 0);
    complete(c);
    expect(await c.save(), true);
    final key = c.record.clientDraftKey;
    expect(c.record.entityId, id);
    expect(h.local.saved!.entityId, id);
    expect(await c.save(), true);
    expect(h.posts, 1);
    expect(h.patches, 0);
    c.edit((d) => d.extra = 'Исправление');
    expect(await c.save(), true);
    expect(h.posts, 1);
    expect(h.patches, 1);
    expect(c.record.clientDraftKey, key);
    expect(h.server!['comment'], 'Исправление');
  });
  test('double save is blocked while first save is running', () async {
    final h = Harness();
    final c = await h.start();
    complete(c);
    final first = c.save();
    expect(await c.save(), false);
    await first;
    expect(h.posts, 1);
  });
  test(
    'incomplete placeholders are saved as draft, preflight is blocked',
    () async {
      final h = Harness();
      final c = await h.start();
      c.edit((d) {
        d.templateId = 'purchase';
        d.subject = 'Закупка';
      });
      await c.persist();
      expect(c.localFailure, isNull, reason: h.local.revisions.toString());
      expect(await c.save(continueToPreview: true), true);
      expect(h.server!['comment'], contains('{{'));
      expect(c.issues, isNotEmpty);
      expect(c.preview, false);
      expect(h.preflights, 0);
    },
  );
  test(
    'preflight preview and return to correction invalidate readiness',
    () async {
      final h = Harness();
      final c = await h.start();
      complete(c);
      expect(await c.save(continueToPreview: true), true);
      expect(c.preview, true);
      expect(c.route, ['Руководитель']);
      c.edit((d) => d.extra = 'Правка');
      expect(c.preview, false);
      expect(c.route, isEmpty);
    },
  );
  test('server preflight issues remain visible without submit', () async {
    final h = Harness()..preflightReady = false;
    final c = await h.start();
    complete(c);
    await c.save(continueToPreview: true);
    expect(c.preview, false);
    expect(c.issues, ['Маршрут не настроен.']);
    expect(h.requests.any((r) => r.url.path.endsWith('/submit')), false);
  });
  test('unknown create is reconciled with GET without POST replay', () async {
    final h = Harness()..loseCreate = true;
    final c = await h.start();
    complete(c);
    expect(await c.save(), false);
    expect(c.failure!.kind, ApiErrorKind.network);
    h.loseCreate = false;
    expect(await c.save(), true);
    expect(h.posts, 1);
  });
  test('unknown create with no record blocks replay', () async {
    final h = Harness()..loseCreate = true;
    final c = await h.start();
    complete(c);
    await c.save();
    h.server = null;
    await c.save();
    expect(h.posts, 1);
    expect(c.blocked, true);
  });
  test('unknown PATCH confirmed by GET, never blindly replayed', () async {
    final h = Harness();
    h.server = h.base();
    final c = await h.start(existing: true);
    c.edit((d) => d.extra = 'Новая версия');
    h.losePatch = true;
    expect(await c.save(), false);
    h.losePatch = false;
    expect(await c.save(), true);
    expect(h.patches, 1);
  });
  test('PATCH conflict preserves input until explicit reload', () async {
    final h = Harness();
    h.server = h.base();
    final c = await h.start(existing: true);
    c.edit((d) => d.extra = 'Моя правка');
    h.patchCode = 409;
    expect(await c.save(), false);
    expect(c.data.extra, 'Моя правка');
    expect(c.blocked, true);
    expect(await c.save(), false);
    expect(h.patches, 1);
    await c.reloadServer();
    expect(c.blocked, false);
    expect(c.data.extra, 'Содержание');
  });
  test('returned letter can be edited, final refusal cannot', () async {
    final h = Harness();
    h.server = {
      ...h.base(),
      'status': 'Отклонено',
      'data': {'template': 'purchase'},
    };
    final c = await h.start(existing: true);
    expect(c.editable, true);
    expect(c.data.content, 'Содержание');
    expect(c.data.template, isNull);
    c.edit((d) => d.extra = 'Исправлено');
    expect(await c.save(), true);
    h.server = {...h.base(), 'status': 'Отказано'};
    await c.reloadServer();
    expect(c.failure!.kind, ApiErrorKind.conflict);
  });
  for (final status in [401, 403, 404, 409, 500]) {
    test('load $status keeps fields inaccessible and does not write', () async {
      final h = Harness()..readCode = status;
      final c = await h.start();
      expect(c.loaded, false);
      expect(c.editable, false);
      expect(h.posts, 0);
    });
  }
  test('offline local recovery does not expose unchecked fields', () async {
    final h = Harness()..readFailure = true;
    final d = DraftRecord.create(
      userId: 'A',
      scope: 'document:create:LETTER',
      payload: (LetterData()..subject = 'private').local(),
    );
    final c = await h.start(initial: d);
    expect(c.loaded, false);
    expect(c.data.subject, '');
  });
  test('owner/version changes block local recovery', () async {
    final h = Harness();
    h.server = {...h.base(), 'authorId': 'B'};
    final d = DraftRecord.create(
      userId: 'A',
      scope: 'document:create:LETTER',
      payload: {'type': 'LETTER'},
      entityId: id,
      baseVersion: version,
    );
    final c = await h.start(initial: d);
    expect(c.loaded, false);
    expect(c.failure!.kind, ApiErrorKind.forbidden);
    h.server = {...h.base(), 'updatedAt': '2026-11-30'};
    await c.reloadServer();
    expect(c.failure!.kind, ApiErrorKind.invalidResponse);
  });
  test(
    'storage error preserves input and prevents server write; retry works',
    () async {
      final h = Harness();
      final c = await h.start();
      h.local.failure = const LocalFailure(LocalError.storage);
      complete(c);
      expect(await c.save(), false);
      expect(h.posts, 0);
      expect(c.data.subject, 'Проверка');
      h.local.failure = null;
      expect(await c.save(), true);
    },
  );
  test('cancel picker leaves attachments untouched', () async {
    final h = Harness();
    final c = await h.start();
    await c.attach(MediaSource.file);
    expect(c.data.attachments, isEmpty);
    expect(h.uploads, 0);
    expect(c.notice, contains('отменён'));
  });
  test(
    'cancel in-flight upload ignores late response and does not replay',
    () async {
      final h = Harness();
      final c = await h.start();
      h.local.picker = Completer()
        ..complete(
          PreparedMedia(
            id: newLocalId(),
            name: 'чек.txt',
            mimeType: 'text/plain',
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
          'originalName': 'чек.txt',
          'fileName': 'file.txt',
          'path': '/uploads/file.txt',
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
    final c = LetterController(h.session, local: h.local);
    addTearDown(c.dispose);
    final load = c.load();
    h.session.setActive(false);
    h.peopleGate!.complete(json([]));
    await load;
    expect(c.ready, false);
    expect(c.people, isEmpty);
    expect(c.data.subject, '');
  });
  test('route denies missing document permission', () async {
    expect(
      routeFor('/work/documents/new/letter')!.allows(
        SessionUser.parse({...f.userJson('A'), 'permissions': <String>[]}),
      ),
      false,
    );
  });
  test(
    'successful upload uses authenticated multipart and persists attachment',
    () async {
      final h = Harness();
      final c = await h.start();
      h.local.picker = Completer()
        ..complete(
          PreparedMedia(
            id: newLocalId(),
            name: 'чек.txt',
            mimeType: 'text/plain',
            purpose: UploadPurpose.general,
            updatedAt: DateTime.now(),
            bytes: Uint8List.fromList([1, 2, 3, 4]),
          ),
        );
      await c.attach(MediaSource.file);
      expect(c.data.attachments.single['path'], '/uploads/file.txt');
      expect(h.local.saved!.payload['letter'], isNotNull);
      final request = h.requests.firstWhere(
        (r) => r.url.path.endsWith('/upload'),
      );
      expect(request.headers['Authorization'], 'Bearer token-A');
      expect(
        request.headers['content-type'],
        startsWith('multipart/form-data;'),
      );
      expect(request.body, contains('name="file"'));
      c.edit((d) => d.attachments.clear());
      await c.persist();
      expect(c.data.attachments, isEmpty);
    },
  );
  test(
    'saved form restores fields and key after controller recreation',
    () async {
      final h = Harness();
      final c = await h.start();
      complete(c);
      await c.save();
      final saved = h.local.saved!;
      final restored = await h.start(initial: saved);
      expect(restored.loaded, true);
      expect(restored.data.subject, 'Проверка');
      expect(restored.record.clientDraftKey, saved.clientDraftKey);
      expect(await restored.save(), true);
      expect(h.posts, 1);
    },
  );
  test('other document type cannot enter letter controller', () async {
    final h = Harness();
    final c = await h.start(
      initial: DraftRecord.create(
        userId: 'A',
        scope: 'document:create:ADVANCE',
        payload: {'type': 'ADVANCE'},
      ),
    );
    expect(c.ready, false);
    expect(h.posts, 0);
  });
  testWidgets('filled template, decimal expense and preview remain editable', (
    tester,
  ) async {
    final h = Harness();
    await h.session.restore();
    tester.view.physicalSize = const Size(390, 1000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        home: RepaintBoundary(
          key: const ValueKey('capture'),
          child: LetterView(session: h.session, local: h.local, onBack: () {}),
        ),
      ),
    );
    await tester.pumpAndSettle();
    final dynamic state = tester.state(find.byType(LetterView));
    final c = state.model as LetterController;
    c.edit((d) {
      d.templateId = 'purchase';
      d.subject = 'Согласование закупки';
      d.values = {
        for (final field in d.fields)
          field['key'] as String: 'Рабочие материалы',
      };
      d.lines = [
        LetterLine(
          name: 'Канцелярские материалы',
          quantity: '3',
          price: '1200,50',
        ),
      ];
    });
    await c.persist();
    expect(c.localFailure, isNull, reason: h.local.revisions.toString());
    await tester.pumpAndSettle();
    await capture(tester, 'filled-basis');
    await tester.tap(find.text('2. Расходы и файлы'));
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(
      find.text('Итого: 3601,50 ₸'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(tester.takeException(), null);
    await capture(tester, 'filled-expenses');
    await tester.drag(find.byType(ListView), const Offset(0, 2500));
    await tester.pumpAndSettle();
    await tester.tap(find.text('3. Проверка'));
    await tester.pumpAndSettle();
    await c.save(continueToPreview: true);
    await tester.pumpAndSettle();
    expect(c.preview, true);
    await capture(tester, 'filled-preview');
    await tester.scrollUntilVisible(
      find.text('Вернуться к исправлению'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(find.text('Вернуться к исправлению'));
    await tester.pumpAndSettle();
    expect(find.text('Шаблон письма'), findsOneWidget);
    expect(tester.takeException(), null);
  });
  for (final width in [320.0, 390.0]) {
    for (final scale in [1.0, 1.3, 2.0]) {
      for (final dark in [false, true]) {
        testWidgets('layout $width $scale $dark', (tester) async {
          final h = Harness();
          await h.session.restore();
          tester.view.physicalSize = Size(width, 1000);
          tester.view.devicePixelRatio = 1;
          addTearDown(tester.view.resetPhysicalSize);
          addTearDown(tester.view.resetDevicePixelRatio);
          await tester.pumpWidget(
            MaterialApp(
              theme: AppTheme.light(),
              darkTheme: AppTheme.dark(),
              themeMode: dark ? ThemeMode.dark : ThemeMode.light,
              builder: (c, child) => MediaQuery(
                data: MediaQuery.of(
                  c,
                ).copyWith(textScaler: TextScaler.linear(scale)),
                child: child!,
              ),
              home: RepaintBoundary(
                key: const ValueKey('capture'),
                child: LetterView(
                  session: h.session,
                  local: h.local,
                  onBack: () {},
                ),
              ),
            ),
          );
          await tester.pumpAndSettle();
          expect(tester.takeException(), null);
          for (final (i, label) in [
            '1. Основание',
            '2. Расходы и файлы',
            '3. Проверка',
          ].indexed) {
            await tester.ensureVisible(find.text(label));
            await tester.tap(find.text(label));
            await tester.pumpAndSettle();
            expect(tester.takeException(), null);
            await capture(
              tester,
              'section-$i-${width.toInt()}-$scale-${dark ? 'dark' : 'light'}',
            );
          }
          tester.view.viewInsets = const FakeViewPadding(bottom: 320);
          await tester.pumpAndSettle();
          await tester.scrollUntilVisible(
            find.text('Проверить и продолжить'),
            200,
            scrollable: find.byType(Scrollable).first,
          );
          await Scrollable.ensureVisible(
            tester.element(find.text('Проверить и продолжить')),
            alignment: 0.5,
          );
          await tester.pumpAndSettle();
          expect(
            find.text('Проверить и продолжить').hitTestable(),
            findsOneWidget,
          );
          tester.view.resetViewInsets();
        });
      }
    }
  }
}
