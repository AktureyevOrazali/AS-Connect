import 'package:flutter/material.dart';

abstract final class AppSpacing {
  static const small = 8.0;
  static const medium = 12.0;
  static const large = 16.0;
  static const section = 24.0;
  static const cardRadius = 14.0;
  static const buttonRadius = 10.0;
  static const buttonHeight = 50.0;
  static const touchTarget = 48.0;
  static const line = 1.0;
  static double pageInset(double width) => width < 360 ? 16 : 20;
  static Duration motion(BuildContext context) =>
      MediaQuery.disableAnimationsOf(context)
      ? Duration.zero
      : const Duration(milliseconds: 180);
}

@immutable
class StatusColors {
  const StatusColors(this.foreground, this.background);
  final Color foreground;
  final Color background;
}

@immutable
class AppColors {
  const AppColors({
    required this.background,
    required this.surface,
    required this.surfaceSoft,
    required this.textPrimary,
    required this.textSecondary,
    required this.border,
    required this.brand,
    required this.brandPressed,
    required this.brandSoft,
    required this.success,
    required this.pending,
    required this.neutral,
    required this.danger,
  });

  final Color background,
      surface,
      surfaceSoft,
      textPrimary,
      textSecondary,
      border,
      brand,
      brandPressed,
      brandSoft;
  final StatusColors success, pending, neutral, danger;
  static const onBrand = Colors.white;
  static const attention = Color(0xFF282A2D);
  static const onAttention = Color(0xFFF1F0ED);

  static const light = AppColors(
    background: Color(0xFFF7F6F3),
    surface: Color(0xFFFFFFFF),
    surfaceSoft: Color(0xFFF1F0ED),
    textPrimary: Color(0xFF282A2D),
    textSecondary: Color(0xFF686B70),
    border: Color(0xFFE7E5E1),
    brand: Color(0xFFCE1730),
    brandPressed: Color(0xFFAE1227),
    brandSoft: Color(0xFFFCEEF0),
    success: StatusColors(Color(0xFF277348), Color(0xFFEAF4ED)),
    pending: StatusColors(Color(0xFF94611E), Color(0xFFFBF1DE)),
    neutral: StatusColors(Color(0xFF53667B), Color(0xFFEEF1F5)),
    danger: StatusColors(Color(0xFFA91930), Color(0xFFFCEEF0)),
  );
  static const dark = AppColors(
    background: Color(0xFF191A1C),
    surface: Color(0xFF222426),
    surfaceSoft: Color(0xFF2B2D30),
    textPrimary: Color(0xFFF1F0ED),
    textSecondary: Color(0xFFB0B1B4),
    border: Color(0xFF383A3D),
    brand: Color(0xFFD12C45),
    brandPressed: Color(0xFFB91D35),
    brandSoft: Color(0xFF38262B),
    success: StatusColors(Color(0xFFA2D8B2), Color(0xFF20392A)),
    pending: StatusColors(Color(0xFFEFC78A), Color(0xFF3B3021)),
    neutral: StatusColors(Color(0xFFB6C6D9), Color(0xFF28313D)),
    danger: StatusColors(Color(0xFFFFACBA), Color(0xFF442830)),
  );
  static AppColors of(BuildContext context) =>
      Theme.of(context).brightness == Brightness.dark ? dark : light;
}
