import 'dart:convert';
import 'dart:io';
import 'package:as_connect_mobile/core/theme/app_theme.dart';
import 'package:as_connect_mobile/core/theme/app_tokens.dart';
import 'package:as_connect_mobile/core/theme/app_typography.dart';
import 'package:as_connect_mobile/features/design_catalog/design_catalog.dart';
import 'package:as_connect_mobile/shared/widgets/app_components.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

const capture = bool.fromEnvironment('CAPTURE_A05');

Future<void> loadInter() async {
  await (FontLoader(
    'Inter',
  )..addFont(rootBundle.load('assets/fonts/InterVariable.ttf'))).load();
}

Widget fixture(
  Widget child, {
  Brightness brightness = Brightness.light,
  double scale = 1,
  bool bold = false,
}) => MaterialApp(
  theme: brightness == Brightness.light
      ? AppTheme.light(platform: TargetPlatform.android)
      : AppTheme.dark(platform: TargetPlatform.android),
  home: MediaQuery(
    data: MediaQueryData(
      textScaler: TextScaler.linear(scale),
      boldText: bold,
      disableAnimations: true,
    ),
    child: Scaffold(
      body: SingleChildScrollView(
        child: RepaintBoundary(
          key: const ValueKey('capture'),
          child: ColoredBox(
            color: brightness == Brightness.light
                ? AppColors.light.background
                : AppColors.dark.background,
            child: child,
          ),
        ),
      ),
    ),
  ),
);

void main() {
  setUpAll(loadInter);

  test(
    'Apple typography uses system proxies with a verified Inter fallback',
    () {
      for (final platform in [TargetPlatform.iOS, TargetPlatform.macOS]) {
        final t = AppTypography(platform);
        expect(t.body.fontFamily, 'CupertinoSystemText');
        expect(t.sectionTitle.fontFamily, 'CupertinoSystemDisplay');
        expect(t.pageTitle.fontFamily, 'CupertinoSystemDisplay');
        expect(t.amount.fontFamilyFallback, contains('Inter'));
      }
      final android = AppTypography(TargetPlatform.android);
      expect(android.body.fontFamily, 'Inter');
      expect(
        android.amount.fontFeatures,
        contains(const FontFeature.tabularFigures()),
      );
      expect(
        android.clock.fontFeatures,
        contains(const FontFeature.tabularFigures()),
      );
      expect(android.body.letterSpacing, isNull);
    },
  );

  test('text/status/brand pairs meet AA; focused border meets 3 to 1', () {
    final results = <Map<String, Object>>[];
    for (final (name, c) in [
      ('light', AppColors.light),
      ('dark', AppColors.dark),
    ]) {
      final pairs = <(String, Color, Color, double)>[
        ('primary/background', c.textPrimary, c.background, 4.5),
        ('primary/surface', c.textPrimary, c.surface, 4.5),
        ('secondary/background', c.textSecondary, c.background, 4.5),
        ('secondary/surfaceSoft', c.textSecondary, c.surfaceSoft, 4.5),
        ('brand/button', AppColors.onBrand, c.brand, 4.5),
        ('brandPressed/button', AppColors.onBrand, c.brandPressed, 4.5),
        ('focus/surface', c.brand, c.surface, 3),
        ('brandSoft/text', c.danger.foreground, c.brandSoft, 4.5),
        for (final (label, pair) in [
          ('success', c.success),
          ('pending', c.pending),
          ('neutral', c.neutral),
          ('danger', c.danger),
        ])
          (label, pair.foreground, pair.background, 4.5),
        ('attention', AppColors.onAttention, AppColors.attention, 4.5),
      ];
      for (final (label, fg, bg, min) in pairs) {
        final a = fg.computeLuminance(), b = bg.computeLuminance();
        final ratio = ((a > b ? a : b) + 0.05) / ((a > b ? b : a) + 0.05);
        results.add({
          'theme': name,
          'pair': label,
          'ratio': ratio,
          'minimum': min,
        });
        expect(ratio, greaterThanOrEqualTo(min), reason: '$name $label');
      }
    }
    if (capture) {
      File(
        '../outputs/mobile/A05/contrast.json',
      ).writeAsStringSync(const JsonEncoder.withIndent('  ').convert(results));
    }
  });

  testWidgets(
    'buttons distinguish loading, error and disabled without firing actions',
    (tester) async {
      var calls = 0;
      await tester.pumpWidget(
        fixture(
          Column(
            children: [
              AppButton(label: 'Сохранить', onPressed: () => calls++),
              AppButton(
                label: 'Загрузка',
                onPressed: () => calls++,
                loading: true,
              ),
              const AppButton(label: 'Недоступно', onPressed: null),
              AppButton(
                label: 'Повторить',
                onPressed: () => calls++,
                errorText: 'Не удалось сохранить.',
              ),
            ],
          ),
        ),
      );
      await tester.tap(find.text('Сохранить'));
      await tester.tap(find.text('Загрузка…'));
      await tester.tap(find.text('Недоступно'));
      expect(calls, 1);
      expect(find.text('Не удалось сохранить.'), findsOneWidget);
      expect(
        tester
            .widget<CircularProgressIndicator>(
              find.byType(CircularProgressIndicator),
            )
            .value,
        0.6,
      );
      expect(
        tester.getSize(find.byType(FilledButton).first).height,
        greaterThanOrEqualTo(50),
      );
    },
  );

  testWidgets(
    'form labels persist, errors recover and disabled fields cannot gain focus',
    (tester) async {
      final focus = FocusNode();
      addTearDown(focus.dispose);
      await tester.pumpWidget(
        fixture(
          AppTextField(
            label: 'Недоступное поле',
            focusNode: focus,
            enabled: false,
          ),
        ),
      );
      await tester.tap(find.byType(TextField));
      expect(focus.hasFocus, false);
      await tester.pumpWidget(fixture(const DesignCatalogBody()));
      await tester.ensureVisible(find.text('Проверить форму'));
      await tester.tap(find.text('Проверить форму'));
      await tester.pump();
      expect(find.text('Введите название.'), findsOneWidget);
      await tester.enterText(find.byType(TextField).first, 'Рабочий пример');
      await tester.ensureVisible(find.text('Проверить форму'));
      await tester.tap(find.text('Проверить форму'));
      await tester.pump();
      expect(find.text('Введите название.'), findsNothing);
      expect(find.text('Название'), findsOneWidget);
      expect(
        find.text('Пример заполнен. Данные не отправлялись.'),
        findsOneWidget,
      );
      await tester.pumpWidget(const SizedBox());
    },
  );

  testWidgets(
    'permission denied and default failure never promise unsafe retry',
    (tester) async {
      var calls = 0;
      await tester.pumpWidget(
        fixture(
          Column(
            children: [
              AppStatePanel(
                ContentState.permissionDenied,
                onRetry: () => calls++,
              ),
              const AppStatePanel(ContentState.error),
            ],
          ),
        ),
      );
      expect(find.byType(TextButton), findsNothing);
      await tester.pumpWidget(
        fixture(
          AppStatePanel(ContentState.versionConflict, onRetry: () => calls++),
        ),
      );
      await tester.tap(find.text('Обновить данные'));
      expect(calls, 1);
    },
  );

  testWidgets(
    'return and rejection are distinct spoken labels, not color alone',
    (tester) async {
      final handle = tester.ensureSemantics();
      await tester.pumpWidget(
        fixture(
          const Column(
            children: [
              StatusBadge(BadgeStatus.returned),
              StatusBadge(BadgeStatus.rejected),
            ],
          ),
        ),
      );
      expect(find.bySemanticsLabel('Возвращён'), findsOneWidget);
      expect(find.bySemanticsLabel('Отказано'), findsOneWidget);
      handle.dispose();
    },
  );

  for (final brightness in Brightness.values) {
    testWidgets('four field states with large labels / ${brightness.name}', (
      tester,
    ) async {
      tester.view.physicalSize = const Size(320, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final node = FocusNode();
      final controller = TextEditingController(text: 'Ә Ғ Қ · №0248');
      await tester.pumpWidget(
        fixture(
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const AppTextField(label: 'Обычное поле'),
                const SizedBox(height: 16),
                AppTextField(
                  label: 'Поле для проверки фокуса',
                  focusNode: node,
                  controller: controller,
                ),
                const SizedBox(height: 16),
                const AppTextField(
                  label: 'Ошибка',
                  errorText: 'Укажите название документа.',
                ),
                const SizedBox(height: 16),
                const AppTextField(label: 'Недоступное поле', enabled: false),
              ],
            ),
          ),
          brightness: brightness,
          scale: 2,
        ),
      );
      node.requestFocus();
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 220));
      expect(node.hasFocus, true);
      expect(
        tester
            .widgetList<InputDecorator>(find.byType(InputDecorator))
            .where((field) => field.isFocused),
        hasLength(1),
      );
      expect(find.text('Поле для проверки фокуса'), findsOneWidget);
      expect(tester.takeException(), isNull);
      if (capture) {
        await expectLater(
          find.byKey(const ValueKey('capture')),
          matchesGoldenFile(
            '../../outputs/mobile/A05/form-states-320-2.0-${brightness.name}.png',
          ),
        );
      }
      await tester.pumpWidget(const SizedBox());
      node.dispose();
      controller.dispose();
    });
  }

  for (final width in [320, 360, 390, 430, 768]) {
    for (final scale in [1.0, 1.3, 2.0]) {
      for (final brightness in Brightness.values) {
        for (final bold in [false, true]) {
          testWidgets(
            'catalog $width / $scale / ${brightness.name} / bold=$bold',
            (tester) async {
              tester.view.physicalSize = Size(width.toDouble(), 844);
              tester.view.devicePixelRatio = 1;
              addTearDown(tester.view.resetPhysicalSize);
              addTearDown(tester.view.resetDevicePixelRatio);
              for (final section in ['Обзор', 'Типографика', 'Состояния']) {
                await tester.pumpWidget(
                  fixture(
                    DesignCatalogBody(key: ValueKey(section), section: section),
                    brightness: brightness,
                    scale: scale,
                    bold: bold,
                  ),
                );
                await tester.pump(const Duration(milliseconds: 220));
                expect(tester.takeException(), isNull, reason: section);
                if (capture && {320, 390}.contains(width) && !bold) {
                  final name = {
                    'Обзор': 'overview',
                    'Типографика': 'type',
                    'Состояния': 'states',
                  }[section];
                  await expectLater(
                    find.byKey(const ValueKey('capture')),
                    matchesGoldenFile(
                      '../../outputs/mobile/A05/$name-$width-$scale-${brightness.name}.png',
                    ),
                  );
                }
              }
              await tester.pumpWidget(const SizedBox());
            },
          );
        }
      }
    }
  }
}
