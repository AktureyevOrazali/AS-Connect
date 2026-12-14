import 'package:as_connect_mobile/core/local_data/local_models.dart';
import 'package:as_connect_mobile/core/local_data/media_repository.dart';
import 'package:as_connect_mobile/core/theme/app_theme.dart';
import 'package:as_connect_mobile/shared/widgets/media_actions.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'support/local_data_fixtures.dart';

// Storage/crypto run in local_data_test; this suite exercises widget behavior.
class WidgetMediaRepository extends MediaRepository {
  WidgetMediaRepository(VaultFixture fixture, TestPicker picker)
    : super(
        vault: fixture.open(),
        gate: fixture.gate,
        picker: picker,
        awaitVerified: (_) async {},
      );
  @override
  Future<PreparedMedia?> pick(MediaSource source, UploadPurpose purpose) async {
    final selected = await picker.pick(source);
    return selected == null ? null : media();
  }
}

void main() {
  setUpAll(() async {
    await (FontLoader(
      'Inter',
    )..addFont(rootBundle.load('assets/fonts/InterVariable.ttf'))).load();
  });
  for (final width in [320, 390]) {
    for (final scale in [1.0, 1.3, 2.0]) {
      for (final brightness in Brightness.values) {
        testWidgets('media actions $width $scale ${brightness.name}', (
          tester,
        ) async {
          tester.view.physicalSize = Size(width.toDouble(), 844);
          tester.view.devicePixelRatio = 1;
          addTearDown(tester.view.resetPhysicalSize);
          addTearDown(tester.view.resetDevicePixelRatio);
          final f = (await tester.runAsync(localFixture))!;
          final picker = TestPicker()
            ..error = const LocalFailure(LocalError.permission);
          var prepared = 0;
          final repository = WidgetMediaRepository(f, picker);
          await tester.pumpWidget(
            MaterialApp(
              theme: brightness == Brightness.light
                  ? AppTheme.light()
                  : AppTheme.dark(),
              home: MediaQuery(
                data: MediaQueryData(
                  size: Size(width.toDouble(), 844),
                  textScaler: TextScaler.linear(scale),
                ),
                child: RepaintBoundary(
                  key: const ValueKey('capture'),
                  child: Scaffold(
                    appBar: AppBar(title: const Text('Подготовка вложения')),
                    body: SingleChildScrollView(
                      padding: const EdgeInsets.all(20),
                      child: MediaActions(
                        repository: repository,
                        purpose: UploadPurpose.receipt,
                        onPrepared: (_) {
                          prepared++;
                        },
                      ),
                    ),
                  ),
                ),
              ),
            ),
          );
          await tester.pumpAndSettle();
          expect(picker.calls, 0);
          if (const bool.fromEnvironment('CAPTURE_A07')) {
            await expectLater(
              find.byKey(const ValueKey('capture')),
              matchesGoldenFile(
                '../../outputs/mobile/A07/media-$width-$scale-${brightness.name}.png',
              ),
            );
          }
          await tester.tap(find.text('Сделать фото'));
          await tester.pumpAndSettle();
          expect(
            find.text(const LocalFailure(LocalError.permission).message),
            findsOneWidget,
          );
          expect(prepared, 0);
          expect(tester.takeException(), null);
          if (const bool.fromEnvironment('CAPTURE_A07')) {
            await expectLater(
              find.byKey(const ValueKey('capture')),
              matchesGoldenFile(
                '../../outputs/mobile/A07/denied-$width-$scale-${brightness.name}.png',
              ),
            );
          }
          picker.error = null;
          await tester.ensureVisible(find.text('Выбрать файл'));
          await tester.tap(find.text('Выбрать файл'));
          await tester.pumpAndSettle();
          expect(prepared, 1);
          expect(tester.takeException(), null);
          await tester.pumpWidget(const SizedBox());
        });
      }
    }
  }
}
