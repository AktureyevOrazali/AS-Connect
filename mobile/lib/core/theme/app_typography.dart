import 'package:flutter/material.dart';

/// Font sizes are nominal logical pixels; never clamp the user's text scaler.
class AppTypography {
  const AppTypography(this.platform);
  final TargetPlatform platform;
  bool get _apple =>
      platform == TargetPlatform.iOS || platform == TargetPlatform.macOS;
  TextStyle _style(
    double size,
    FontWeight weight,
    double height, {
    bool tabular = false,
  }) => TextStyle(
    fontFamily: _apple
        ? (size < 20 ? 'CupertinoSystemText' : 'CupertinoSystemDisplay')
        : 'Inter',
    fontFamilyFallback: _apple ? const ['Inter'] : null,
    fontSize: size,
    fontWeight: weight,
    height: height,
    fontFeatures: tabular ? const [FontFeature.tabularFigures()] : null,
  );
  TextStyle get pageTitle => _style(26, FontWeight.w600, 1.20);
  TextStyle get sectionTitle => _style(20, FontWeight.w600, 1.25);
  TextStyle get itemTitle => _style(17, FontWeight.w500, 1.30);
  TextStyle get body => _style(17, FontWeight.w400, 1.40);
  TextStyle get secondary => _style(15, FontWeight.w400, 1.35);
  TextStyle get caption => _style(13, FontWeight.w400, 1.30);
  TextStyle get status => _style(13, FontWeight.w500, 1.25);
  TextStyle get button => _style(17, FontWeight.w600, 1.20);
  TextStyle get amount => _style(32, FontWeight.w600, 1.15, tabular: true);
  TextStyle get navLabel => _style(11, FontWeight.w500, 1.20);
  TextStyle get clock =>
      caption.copyWith(fontFeatures: const [FontFeature.tabularFigures()]);
  static AppTypography of(BuildContext context) =>
      AppTypography(Theme.of(context).platform);

  TextTheme get textTheme => TextTheme(
    displayLarge: amount,
    headlineLarge: pageTitle,
    titleLarge: sectionTitle,
    titleMedium: itemTitle,
    bodyLarge: body,
    bodyMedium: body,
    bodySmall: secondary,
    labelLarge: button,
    labelMedium: status,
    labelSmall: navLabel,
  );
}

const fontControlLine =
    'Ә Ғ Қ Ң Ө Ұ Ү Һ І ә ғ қ ң ө ұ ү һ і · Ё ё · 85 000,50 ₸ · №0248';
