import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/theme/app_typography.dart';

class BrandMark extends StatelessWidget {
  const BrandMark({this.size = 40, super.key});
  final double size;
  @override
  Widget build(BuildContext context) => SvgPicture.asset(
    'assets/brand/as-connect-mark.svg',
    width: size,
    height: size,
    semanticsLabel: 'AS Connect',
  );
}

enum BadgeStatus { signed, pending, draft, returned, rejected }

class StatusBadge extends StatelessWidget {
  const StatusBadge(this.status, {super.key});
  final BadgeStatus status;
  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final (label, colors) = switch (status) {
      BadgeStatus.signed => ('Подписан', c.success),
      BadgeStatus.pending => ('На согласовании', c.pending),
      BadgeStatus.draft => ('Черновик', c.neutral),
      BadgeStatus.returned => ('Возвращён', c.danger),
      BadgeStatus.rejected => ('Отказано', c.danger),
    };
    return DecoratedBox(
      decoration: BoxDecoration(
        color: colors.background,
        borderRadius: BorderRadius.circular(6),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
        child: Text(
          label,
          style: AppTypography.of(
            context,
          ).status.copyWith(color: colors.foreground),
        ),
      ),
    );
  }
}

class AppCard extends StatelessWidget {
  const AppCard({required this.child, this.attention = false, super.key});
  final Widget child;
  final bool attention;
  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final content = Padding(
      padding: const EdgeInsets.all(AppSpacing.large),
      child: child,
    );
    return DecoratedBox(
      decoration: BoxDecoration(
        color: attention ? AppColors.attention : c.surface,
        border: Border.all(color: attention ? AppColors.attention : c.border),
        borderRadius: BorderRadius.circular(AppSpacing.cardRadius),
      ),
      child: attention
          ? DefaultTextStyle.merge(
              style: const TextStyle(color: AppColors.onAttention),
              child: IconTheme(
                data: const IconThemeData(color: AppColors.onAttention),
                child: content,
              ),
            )
          : content,
    );
  }
}

class AppRow extends StatelessWidget {
  const AppRow({
    required this.title,
    this.subtitle,
    this.onTap,
    this.trailing,
    super.key,
  });
  final String title;
  final String? subtitle;
  final VoidCallback? onTap;
  final Widget? trailing;
  @override
  Widget build(BuildContext context) {
    final t = AppTypography.of(context);
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: AppSpacing.touchTarget),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(title, style: t.itemTitle),
                if (subtitle != null)
                  Text(
                    subtitle!,
                    style: t.secondary.copyWith(
                      color: AppColors.of(context).textSecondary,
                    ),
                  ),
                if (trailing != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Align(
                      alignment: AlignmentDirectional.centerStart,
                      child: trailing,
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class AppButton extends StatelessWidget {
  const AppButton({
    required this.label,
    required this.onPressed,
    this.loading = false,
    this.errorText,
    super.key,
  });
  final String label;
  final VoidCallback? onPressed;
  final bool loading;
  final String? errorText;
  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Semantics(
        liveRegion: loading,
        child: FilledButton(
          onPressed: loading ? null : onPressed,
          child: loading
              ? Wrap(
                  alignment: WrapAlignment.center,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    SizedBox(
                      width: 20,
                      height: 20,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        value: MediaQuery.disableAnimationsOf(context)
                            ? 0.6
                            : null,
                        color: AppColors.of(context).textSecondary,
                      ),
                    ),
                    Text('$label…'),
                  ],
                )
              : Text(label),
        ),
      ),
      if (errorText != null)
        Padding(
          padding: const EdgeInsets.only(top: 8),
          child: Semantics(
            liveRegion: true,
            child: Text(
              errorText!,
              style: AppTypography.of(context).caption.copyWith(
                color: AppColors.of(context).danger.foreground,
              ),
            ),
          ),
        ),
    ],
  );
}

class AppTextField extends StatelessWidget {
  const AppTextField({
    required this.label,
    this.controller,
    this.focusNode,
    this.errorText,
    this.helperText,
    this.enabled = true,
    this.obscureText = false,
    super.key,
  });
  final String label;
  final TextEditingController? controller;
  final FocusNode? focusNode;
  final String? errorText, helperText;
  final bool enabled;
  final bool obscureText;
  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      ExcludeSemantics(
        child: Text(
          label,
          style: AppTypography.of(
            context,
          ).secondary.copyWith(color: AppColors.of(context).textSecondary),
        ),
      ),
      const SizedBox(height: 8),
      Semantics(
        label: label,
        child: TextField(
          obscureText: obscureText,
          autocorrect: !obscureText,
          enableSuggestions: !obscureText,
          controller: controller,
          focusNode: focusNode,
          enabled: enabled,
          style: AppTypography.of(context).body.copyWith(
            color: enabled
                ? AppColors.of(context).textPrimary
                : AppColors.of(context).textSecondary,
          ),
          decoration: InputDecoration(
            errorText: errorText,
            helperText: helperText,
            helperMaxLines: 6,
          ),
        ),
      ),
    ],
  );
}

enum ContentState {
  loading,
  empty,
  error,
  offline,
  permissionDenied,
  versionConflict,
}

/// Retry is opt-in for safe reads; permission denial never offers a retry.
class AppStatePanel extends StatelessWidget {
  const AppStatePanel(this.state, {this.onRetry, super.key});
  final ContentState state;
  final VoidCallback? onRetry;
  @override
  Widget build(BuildContext context) {
    final t = AppTypography.of(context);
    final (title, message, icon) = switch (state) {
      ContentState.loading => (
        'Загрузка',
        'Пожалуйста, подождите.',
        Icons.hourglass_empty,
      ),
      ContentState.empty => (
        'Пока пусто',
        'Здесь появятся ваши данные.',
        Icons.inbox_outlined,
      ),
      ContentState.error => (
        'Не удалось загрузить',
        'Попробуйте ещё раз.',
        Icons.error_outline,
      ),
      ContentState.offline => (
        'Нет подключения',
        'Проверьте сеть и повторите загрузку.',
        Icons.wifi_off,
      ),
      ContentState.permissionDenied => (
        'Нет доступа',
        'Обратитесь к администратору, если доступ необходим.',
        Icons.lock_outline,
      ),
      ContentState.versionConflict => (
        'Данные изменились',
        'Загрузите актуальную версию перед изменением.',
        Icons.sync_problem,
      ),
    };
    final retry =
        onRetry != null &&
        {
          ContentState.error,
          ContentState.offline,
          ContentState.versionConflict,
        }.contains(state);
    return Semantics(
      liveRegion: state == ContentState.loading || state == ContentState.error,
      child: AppCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: Icon(icon, semanticLabel: null),
            ),
            const SizedBox(height: 8),
            Text(title, style: t.itemTitle),
            const SizedBox(height: 8),
            Text(message, style: t.secondary),
            if (retry)
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: TextButton(
                  onPressed: onRetry,
                  child: Text(
                    state == ContentState.versionConflict
                        ? 'Обновить данные'
                        : 'Повторить',
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
