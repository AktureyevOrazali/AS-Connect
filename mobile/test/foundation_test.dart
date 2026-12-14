import 'dart:async';
import 'dart:io';
import 'package:as_connect_mobile/core/config/app_config.dart';
import 'package:as_connect_mobile/features/foundation/data/health_repository.dart';
import 'package:as_connect_mobile/features/foundation/data/health_service.dart';
import 'package:as_connect_mobile/features/foundation/presentation/foundation_view.dart';
import 'package:as_connect_mobile/features/foundation/presentation/foundation_view_model.dart'
    as foundation;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

final config = AppConfig.parse(
  environment: 'dev',
  apiUrl: 'http://localhost:3001/api',
);

class ControlledHealth implements HealthRepository {
  final requests = <Completer<bool>>[];
  @override
  Future<bool> check() {
    final request = Completer<bool>();
    requests.add(request);
    return request.future;
  }
}

void main() {
  setUpAll(() async {
    // Read an installed font for local QA only; no font is bundled in the app.
    if (Platform.isWindows) {
      final bytes = await File(
        '${Platform.environment['WINDIR']}/Fonts/segoeui.ttf',
      ).readAsBytes();
      await (FontLoader(
        'LocalQaFont',
      )..addFont(Future.value(ByteData.sublistView(bytes)))).load();
    }
  });
  test(
    'configuration rejects missing, unsafe and ambiguous deployment URLs',
    () {
      for (final env in ['staging', 'prod']) {
        for (final url in [
          '',
          'http://host/api',
          'https://user:secret@host/api',
          'https://host/api?token=x',
          'https://host/api#fragment',
          'https://host',
        ]) {
          expect(
            () => AppConfig.parse(environment: env, apiUrl: url),
            throwsFormatException,
          );
        }
        expect(
          AppConfig.parse(
            environment: env,
            apiUrl: 'https://portal.example/api',
          ).apiBaseUrl.scheme,
          'https',
        );
      }
      expect(
        () => AppConfig.parse(
          environment: 'production',
          apiUrl: 'https://host/api',
        ),
        throwsFormatException,
      );
    },
  );

  test(
    'public probe sends one GET to /api/health without credentials',
    () async {
      var calls = 0;
      final client = MockClient((request) async {
        calls++;
        expect(request.method, 'GET');
        expect(request.url.toString(), 'http://localhost:3001/api/health');
        expect(request.headers.containsKey('authorization'), false);
        return http.Response('{"status":"ok","database":"up"}', 200);
      });
      addTearDown(client.close);
      expect(await HealthService(client, config).check(), true);
      expect(calls, 1);
    },
  );

  test(
    'non-200 and unexpected health payload never imply availability',
    () async {
      for (final response in [
        http.Response('{}', 200),
        http.Response('{"status":"ok","database":"down"}', 200),
        http.Response('{"status":"ok","database":"up"}', 503),
      ]) {
        final client = MockClient((_) async => response);
        expect(await HealthService(client, config).check(), false);
        client.close();
      }
    },
  );

  test(
    'transport failure allows explicit retry; no background auto retry',
    () async {
      final repo = ControlledHealth();
      final vm = foundation.FoundationViewModel(repo);
      addTearDown(vm.dispose);
      final first = vm.checkConnection();
      await vm.checkConnection();
      expect(repo.requests.length, 1);
      repo.requests.first.completeError(
        TimeoutException('private transport detail'),
      );
      await first;
      expect(vm.state, foundation.ConnectionState.unavailable);
      final second = vm.checkConnection();
      repo.requests.last.complete(true);
      await second;
      expect(vm.state, foundation.ConnectionState.available);
    },
  );

  test(
    'late response after background or dispose cannot update state',
    () async {
      final repo = ControlledHealth();
      final vm = foundation.FoundationViewModel(repo);
      final oldRequest = vm.checkConnection();
      vm.setActive(false);
      await vm.checkConnection();
      expect(repo.requests.length, 1);
      vm.setActive(true);
      final current = vm.checkConnection();
      repo.requests.first.complete(true);
      await oldRequest;
      expect(vm.state, foundation.ConnectionState.checking);
      vm.dispose();
      repo.requests.last.complete(false);
      await current;
      expect(vm.state, foundation.ConnectionState.checking);
    },
  );

  testWidgets(
    'foundation probe starts and retries a failed connectivity probe',
    (tester) async {
      final repo = ControlledHealth();
      await tester.pumpWidget(
        MaterialApp(
          home: FoundationView(viewModel: foundation.FoundationViewModel(repo)),
        ),
      );
      expect(find.text('AS Connect'), findsOneWidget);
      expect(repo.requests, isEmpty);
      await tester.tap(find.text('Проверить подключение'));
      await tester.pump();
      expect(find.text('Проверяем подключение…'), findsOneWidget);
      repo.requests.first.complete(false);
      await tester.pumpAndSettle();
      expect(find.textContaining('Не удалось подключиться.'), findsOneWidget);
      await tester.tap(find.text('Проверить подключение'));
      repo.requests.last.complete(true);
      await tester.pumpAndSettle();
      expect(find.text('Сервер доступен.'), findsOneWidget);
      await tester.pumpWidget(const SizedBox());
      expect(tester.takeException(), isNull);
    },
  );

  for (final width in [320, 360, 390]) {
    for (final scale in [1.0, 1.3, 2.0]) {
      for (final brightness in Brightness.values) {
        testWidgets('layout $width / $scale / ${brightness.name}', (
          tester,
        ) async {
          tester.view.physicalSize = Size(width.toDouble(), 844);
          tester.view.devicePixelRatio = 1;
          addTearDown(tester.view.resetPhysicalSize);
          addTearDown(tester.view.resetDevicePixelRatio);
          final vm = foundation.FoundationViewModel(ControlledHealth());
          addTearDown(vm.dispose);
          await tester.pumpWidget(
            MaterialApp(
              theme: ThemeData(
                brightness: brightness,
                fontFamily: Platform.isWindows ? 'LocalQaFont' : null,
              ),
              home: MediaQuery(
                data: MediaQueryData(
                  size: Size(width.toDouble(), 844),
                  textScaler: TextScaler.linear(scale),
                ),
                child: RepaintBoundary(
                  key: const ValueKey('smoke'),
                  child: FoundationView(viewModel: vm),
                ),
              ),
            ),
          );
          await tester.pumpAndSettle();
          expect(tester.takeException(), isNull);
          expect(find.text('Проверить подключение'), findsOneWidget);
          if (const bool.fromEnvironment('CAPTURE_A04') &&
              (scale == 1 || scale == 2)) {
            await expectLater(
              find.byKey(const ValueKey('smoke')),
              matchesGoldenFile(
                '../../outputs/mobile/A04/layout-$width-$scale-${brightness.name}.png',
              ),
            );
          }
        });
      }
    }
  }
}
