import 'package:as_connect_mobile/core/theme/app_theme.dart';
import 'package:as_connect_mobile/features/visual_contract/visual_contract.dart';
import 'package:as_connect_mobile/shared/widgets/app_components.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

Future<void> mount(
  WidgetTester tester,
  Widget child, {
  double width = 390,
  double scale = 1,
  Brightness brightness = Brightness.light,
  bool bold = false,
}) async {
  tester.view.physicalSize = Size(width, 844);
  tester.view.devicePixelRatio = 1;
  await tester.pumpWidget(
    MaterialApp(
      theme: brightness == Brightness.light
          ? AppTheme.light()
          : AppTheme.dark(),
      home: MediaQuery(
        data: MediaQueryData(
          size: Size(width, 844),
          textScaler: TextScaler.linear(scale),
          boldText: bold,
          disableAnimations: true,
        ),
        child: RepaintBoundary(key: const ValueKey('capture'), child: child),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

Future<void> capture(WidgetTester tester, String name) async {
  if (const bool.fromEnvironment('CAPTURE_A08')) {
    await expectLater(
      find.byKey(const ValueKey('capture')),
      matchesGoldenFile('../../outputs/mobile/A08/$name.png'),
    );
  }
}

void main() {
  setUpAll(() async {
    await (FontLoader(
      'MaterialIcons',
    )..addFont(rootBundle.load('fonts/MaterialIcons-Regular.otf'))).load();
    await (FontLoader(
      'Inter',
    )..addFont(rootBundle.load('assets/fonts/InterVariable.ttf'))).load();
  });

  for (final width in [320.0, 360.0, 390.0, 430.0, 768.0]) {
    for (final scale in [1.0, 1.3, 2.0]) {
      for (final brightness in Brightness.values) {
        for (final bold in [false, true]) {
          testWidgets('layout $width $scale ${brightness.name} bold=$bold', (
            tester,
          ) async {
            addTearDown(tester.view.resetPhysicalSize);
            addTearDown(tester.view.resetDevicePixelRatio);
            for (final page in VisualPage.values) {
              await mount(
                tester,
                VisualContractScreen(page: page, key: ValueKey(page)),
                width: width,
                scale: scale,
                brightness: brightness,
                bold: bold,
              );
              expect(tester.takeException(), isNull);
              if ([320.0, 390.0].contains(width) && !bold) {
                await capture(
                  tester,
                  '${page.name}-${width.toInt()}-$scale-${brightness.name}',
                );
              }
              final scroll = find.byType(Scrollable).first;
              await tester.scrollUntilVisible(
                find.text(
                  page == VisualPage.approval
                      ? 'Подписать ЭЦП'
                      : page == VisualPage.today
                      ? 'Рабочий день'
                      : 'Командировка в Астану',
                ),
                250,
                scrollable: scroll,
                maxScrolls: 35,
              );
              await tester.pumpAndSettle();
              expect(tester.takeException(), isNull);
              if ([320.0, 390.0].contains(width) && !bold) {
                await capture(
                  tester,
                  '${page.name}-${width.toInt()}-$scale-${brightness.name}-bottom',
                );
              }
              // Details have no business tabs; root samples retain all four.
              expect(
                find.text('Чаты'),
                page == VisualPage.approval ? findsNothing : findsOneWidget,
              );
            }
          });
        }
      }
    }
  }
  for (final state in ContentState.values) {
    testWidgets('safe read state ${state.name}', (tester) async {
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      var retries = 0;
      for (final page in VisualPage.values) {
        await mount(
          tester,
          VisualContractScreen(
            key: ValueKey(page),
            page: page,
            state: state,
            onReadRetry: () => retries++,
          ),
          width: 320,
          scale: 2,
          brightness: Brightness.dark,
        );
        expect(find.text('Айдос Садыков'), findsNothing);
        expect(find.text('Подписать ЭЦП'), findsNothing);
        expect(retries, 0);
        final retry = find.text(
          state == ContentState.versionConflict
              ? 'Обновить данные'
              : 'Повторить',
        );
        if ([
          ContentState.error,
          ContentState.offline,
          ContentState.versionConflict,
        ].contains(state)) {
          await tester.ensureVisible(retry);
          await tester.tap(retry);
          await tester.pumpAndSettle();
          expect(retries, 1);
          retries = 0;
        } else {
          expect(retry, findsNothing);
        }
        expect(tester.takeException(), isNull);
        await capture(tester, '${page.name}-${state.name}-320-2.0-dark');
      }
    });
  }
  testWidgets('permission suppresses action and section failure stays local', (
    tester,
  ) async {
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await mount(
      tester,
      const VisualContractScreen(page: VisualPage.approval, canAct: false),
    );
    await tester.scrollUntilVisible(
      find.textContaining('Доступен только просмотр'),
      250,
    );
    expect(find.text('Подписать ЭЦП'), findsNothing);
    await capture(tester, 'approval-read-only');
    await mount(
      tester,
      const VisualContractScreen(
        key: ValueKey('partial'),
        page: VisualPage.today,
        partialError: true,
        hasPerson: false,
      ),
    );
    expect(find.text('2 документа на подпись'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.textContaining('сотрудник не привязан'),
      250,
    );
    expect(find.text('Не удалось загрузить'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await capture(tester, 'today-partial-no-person');
  });
  testWidgets(
    'local filtering and Back preserve source; signing has no fake success',
    (tester) async {
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await mount(
        tester,
        const VisualContractScreen(page: VisualPage.documents),
      );
      await tester.tap(find.text('Черновики'));
      await tester.pumpAndSettle();
      expect(find.text('Служебная записка'), findsOneWidget);
      expect(find.text('Заявление на отпуск'), findsNothing);
      await tester.tap(find.text('На подпись'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Заявление на отпуск'));
      await tester.pumpAndSettle();
      expect(find.text('Чаты'), findsNothing);
      await tester.scrollUntilVisible(find.text('Подписать ЭЦП'), 250);
      await tester.tap(find.text('Подписать ЭЦП'));
      await tester.pumpAndSettle();
      expect(find.textContaining('Действие не отправляется'), findsOneWidget);
      await tester.tap(find.text('Понятно'));
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip('Назад').last);
      await tester.pumpAndSettle();
      expect(find.text('Служебная записка'), findsNothing);
      expect(find.text('Заявление на отпуск'), findsOneWidget);
    },
  );
  testWidgets(
    'background hides sample; resume does not retry; disposed observer detached',
    (tester) async {
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      var retries = 0;
      await mount(
        tester,
        VisualContractScreen(
          page: VisualPage.today,
          onReadRetry: () => retries++,
        ),
      );
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      await tester.pumpAndSettle();
      expect(find.text('2 документа на подпись'), findsNothing);
      expect(find.text('Макет скрыт в фоне'), findsOneWidget);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pumpAndSettle();
      expect(find.text('2 документа на подпись'), findsOneWidget);
      expect(retries, 0);
      await tester.pumpWidget(const SizedBox());
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pump();
      expect(tester.takeException(), isNull);
    },
  );
}
