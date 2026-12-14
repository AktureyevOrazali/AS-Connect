import 'package:flutter/material.dart';
import 'foundation_view_model.dart' as foundation;
import '../../../core/theme/app_tokens.dart';
import '../../../shared/widgets/app_components.dart';

/// Temporary A04 smoke surface, replaced by the planned screens later.
class FoundationView extends StatelessWidget {
  const FoundationView({required this.viewModel, super.key});
  final foundation.FoundationViewModel viewModel;

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('AS Connect')),
    body: SafeArea(
      child: SingleChildScrollView(
        padding: EdgeInsets.all(
          AppSpacing.pageInset(MediaQuery.sizeOf(context).width),
        ),
        child: ListenableBuilder(
          listenable: viewModel,
          builder: (context, _) => Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text('Приложение готовится к работе.'),
              const SizedBox(height: 24),
              Semantics(
                liveRegion: true,
                child: Text(switch (viewModel.state) {
                  foundation.ConnectionState.idle =>
                    'Можно проверить подключение к серверу.',
                  foundation.ConnectionState.checking =>
                    'Проверяем подключение…',
                  foundation.ConnectionState.available => 'Сервер доступен.',
                  foundation.ConnectionState.unavailable =>
                    'Не удалось подключиться. Повторите попытку.',
                }),
              ),
              const SizedBox(height: 16),
              AppButton(
                label: 'Проверить подключение',
                loading: viewModel.state == foundation.ConnectionState.checking,
                onPressed:
                    viewModel.state == foundation.ConnectionState.checking
                    ? null
                    : viewModel.checkConnection,
              ),
            ],
          ),
        ),
      ),
    ),
  );
}
