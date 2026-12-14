import 'package:flutter/material.dart';
import '../../../core/network/api_client.dart';
import '../../../core/session/session_controller.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../core/theme/app_typography.dart';
import '../../../shared/widgets/app_components.dart';

/// Product /boot presentation; authentication and lifecycle belong to A06.
class StartupView extends StatelessWidget {
  const StartupView({
    required this.session,
    required this.onSignOut,
    super.key,
  });
  final SessionController session;
  final VoidCallback onSignOut;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: session,
    builder: (context, _) {
      final t = AppTypography.of(context);
      final c = AppColors.of(context);
      final busy = session.phase == SessionPhase.checking;
      final kind = session.failure?.kind ?? ApiErrorKind.storage;
      final title = busy
          ? 'Проверка сеанса'
          : switch (kind) {
              ApiErrorKind.network => 'Нет подключения',
              ApiErrorKind.timeout => 'Время истекло',
              ApiErrorKind.forbidden => 'Нет доступа',
              ApiErrorKind.notFound => 'Ошибка сеанса',
              ApiErrorKind.conflict => 'Сеанс изменён',
              ApiErrorKind.storage => 'Доступ закрыт',
              _ => 'Ошибка проверки',
            };
      return Scaffold(
        body: SafeArea(
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 560),
              child: SingleChildScrollView(
                padding: EdgeInsets.symmetric(
                  horizontal: AppSpacing.pageInset(
                    MediaQuery.sizeOf(context).width,
                  ),
                  vertical: 24,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        const BrandMark(size: 40),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Text('AS Connect', style: t.sectionTitle),
                        ),
                      ],
                    ),
                    const SizedBox(height: 32),
                    Semantics(
                      header: true,
                      liveRegion: !busy,
                      child: Text(title, style: t.pageTitle),
                    ),
                    const SizedBox(height: 16),
                    if (busy) ...[
                      Text(
                        'Проверяем доступ к вашему аккаунту.',
                        style: t.secondary.copyWith(color: c.textSecondary),
                      ),
                      const SizedBox(height: 24),
                      Semantics(
                        label: 'Проверка сеанса',
                        child: Align(
                          alignment: AlignmentDirectional.centerStart,
                          child: SizedBox(
                            width: 24,
                            height: 24,
                            child: CircularProgressIndicator(
                              value: MediaQuery.disableAnimationsOf(context)
                                  ? 0.6
                                  : null,
                              strokeWidth: 2,
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(height: 24),
                      ExcludeSemantics(
                        child: AppCard(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              for (final fraction in [0.65, 1.0, 0.8])
                                Padding(
                                  padding: const EdgeInsets.symmetric(
                                    vertical: 6,
                                  ),
                                  child: FractionallySizedBox(
                                    alignment: AlignmentDirectional.centerStart,
                                    widthFactor: fraction,
                                    child: DecoratedBox(
                                      decoration: BoxDecoration(
                                        color: c.surfaceSoft,
                                        borderRadius: BorderRadius.circular(4),
                                      ),
                                      child: const SizedBox(height: 12),
                                    ),
                                  ),
                                ),
                            ],
                          ),
                        ),
                      ),
                    ] else ...[
                      AppCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            Icon(
                              kind == ApiErrorKind.network ||
                                      kind == ApiErrorKind.timeout
                                  ? Icons.wifi_off
                                  : kind == ApiErrorKind.storage ||
                                        kind == ApiErrorKind.forbidden
                                  ? Icons.lock_outline
                                  : Icons.error_outline,
                              color: c.textSecondary,
                            ),
                            const SizedBox(height: 12),
                            Text(
                              session.failure?.message ??
                                  const ApiFailure(
                                    ApiErrorKind.storage,
                                  ).message,
                              style: t.body,
                            ),
                            const SizedBox(height: 12),
                            Text(
                              kind == ApiErrorKind.storage
                                  ? 'Разблокируйте устройство и повторите попытку.'
                                  : 'Доступ к данным откроется после проверки сеанса. Офлайн-просмотр пока недоступен.',
                              style: t.secondary.copyWith(
                                color: c.textSecondary,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 24),
                      AppButton(
                        label: 'Повторить проверку',
                        onPressed: session.active
                            ? () {
                                if (session.phase != SessionPhase.checking) {
                                  session.restore();
                                }
                              }
                            : null,
                      ),
                    ],
                    const SizedBox(height: 12),
                    TextButton(
                      onPressed: session.active ? onSignOut : null,
                      child: const Text('Выйти на этом устройстве'),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      );
    },
  );
}
