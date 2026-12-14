import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'app_tokens.dart';
import 'app_typography.dart';

abstract final class AppTheme {
  static ThemeData light({TargetPlatform? platform}) =>
      _build(Brightness.light, platform);
  static ThemeData dark({TargetPlatform? platform}) =>
      _build(Brightness.dark, platform);

  static ThemeData _build(Brightness brightness, TargetPlatform? target) {
    final c = brightness == Brightness.dark ? AppColors.dark : AppColors.light;
    final platform = target ?? defaultTargetPlatform;
    final t = AppTypography(platform);
    final scheme = ColorScheme(
      brightness: brightness,
      secondary: c.textSecondary,
      onSecondary: c.surface,
      secondaryContainer: c.surfaceSoft,
      onSecondaryContainer: c.textPrimary,
      tertiary: c.neutral.foreground,
      onTertiary: c.neutral.background,
      tertiaryContainer: c.neutral.background,
      onTertiaryContainer: c.neutral.foreground,
      primary: c.brand,
      onPrimary: AppColors.onBrand,
      primaryContainer: c.brandSoft,
      onPrimaryContainer: c.danger.foreground,
      surface: c.surface,
      onSurface: c.textPrimary,
      surfaceContainerHighest: c.surfaceSoft,
      surfaceContainer: c.surface,
      surfaceContainerLow: c.surface,
      surfaceContainerHigh: c.surfaceSoft,
      surfaceContainerLowest: c.background,
      onSurfaceVariant: c.textSecondary,
      outline: c.border,
      outlineVariant: c.border,
      error: c.danger.foreground,
      onError: c.danger.background,
      errorContainer: c.danger.background,
    );
    OutlineInputBorder fieldBorder(Color color, [double width = 1]) =>
        OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppSpacing.buttonRadius),
          borderSide: BorderSide(color: color, width: width),
        );
    return ThemeData(
      useMaterial3: true,
      platform: platform,
      brightness: brightness,
      colorScheme: scheme,
      scaffoldBackgroundColor: c.background,
      textTheme: t.textTheme.apply(
        bodyColor: c.textPrimary,
        displayColor: c.textPrimary,
      ),
      visualDensity: VisualDensity.standard,
      materialTapTargetSize: MaterialTapTargetSize.padded,
      appBarTheme: AppBarTheme(
        backgroundColor: c.background,
        foregroundColor: c.textPrimary,
        surfaceTintColor: Colors.transparent,
        titleTextStyle: t.pageTitle.copyWith(color: c.textPrimary),
      ),
      dividerTheme: DividerThemeData(
        color: c.border,
        thickness: AppSpacing.line,
        space: 1,
      ),
      iconTheme: IconThemeData(color: c.textSecondary, size: 24),
      filledButtonTheme: FilledButtonThemeData(
        style: ButtonStyle(
          minimumSize: const WidgetStatePropertyAll(
            Size(48, AppSpacing.buttonHeight),
          ),
          padding: const WidgetStatePropertyAll(
            EdgeInsets.symmetric(horizontal: 16, vertical: 14),
          ),
          shape: WidgetStatePropertyAll(
            RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(AppSpacing.buttonRadius),
            ),
          ),
          textStyle: WidgetStatePropertyAll(t.button),
          backgroundColor: WidgetStateProperty.resolveWith(
            (states) => states.contains(WidgetState.disabled)
                ? c.surfaceSoft
                : states.contains(WidgetState.pressed)
                ? c.brandPressed
                : c.brand,
          ),
          foregroundColor: WidgetStateProperty.resolveWith(
            (states) => states.contains(WidgetState.disabled)
                ? c.textSecondary
                : AppColors.onBrand,
          ),
          overlayColor: const WidgetStatePropertyAll(Colors.transparent),
          side: WidgetStateProperty.resolveWith(
            (states) => states.contains(WidgetState.focused)
                ? BorderSide(color: c.textPrimary, width: 2)
                : BorderSide.none,
          ),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: c.danger.foreground,
          textStyle: t.button,
          minimumSize: const Size(48, 48),
          padding: const EdgeInsets.all(12),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: c.surface,
        alignLabelWithHint: true,
        labelStyle: t.secondary.copyWith(color: c.textSecondary),
        floatingLabelStyle: t.secondary.copyWith(color: c.textSecondary),
        floatingLabelBehavior: FloatingLabelBehavior.always,
        helperStyle: t.caption.copyWith(color: c.textSecondary),
        errorStyle: t.caption.copyWith(color: c.danger.foreground),
        errorMaxLines: 6,
        contentPadding: const EdgeInsets.all(16),
        border: fieldBorder(c.border),
        enabledBorder: fieldBorder(c.border),
        focusedBorder: fieldBorder(c.brand, 2),
        errorBorder: fieldBorder(c.danger.foreground),
        focusedErrorBorder: fieldBorder(c.danger.foreground, 2),
        disabledBorder: fieldBorder(c.border),
      ),
      progressIndicatorTheme: ProgressIndicatorThemeData(color: c.brand),
    );
  }
}
