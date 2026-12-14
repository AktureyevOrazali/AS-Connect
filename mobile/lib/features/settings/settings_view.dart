import 'package:flutter/material.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/theme/app_typography.dart';
import '../../shared/widgets/app_components.dart';
import 'settings_controller.dart';
import 'settings_services.dart';

class SettingsView extends StatefulWidget {
  const SettingsView({
    required this.controller,
    required this.onBack,
    super.key,
  });
  final SettingsController controller;
  final VoidCallback onBack;
  @override
  State<SettingsView> createState() => _SettingsViewState();
}

class _SettingsViewState extends State<SettingsView> {
  SettingsController get model => widget.controller;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) model.loadDrafts();
    });
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: model,
    builder: (context, _) {
      final t = AppTypography.of(context);
      return PopScope(
        canPop: Navigator.of(context).canPop(),
        onPopInvokedWithResult: (didPop, _) {
          if (!didPop) widget.onBack();
        },
        child: Scaffold(
          appBar: AppBar(
            title: const Text('Настройки приложения', maxLines: 3),
            leading: BackButton(onPressed: widget.onBack),
            toolbarHeight:
                88 * MediaQuery.textScalerOf(context).scale(1).clamp(1, 3),
          ),
          body: SafeArea(
            child: ListView(
              key: const PageStorageKey('settings-scroll'),
              padding: EdgeInsets.all(
                AppSpacing.pageInset(MediaQuery.sizeOf(context).width),
              ),
              children: [
                AppCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text('Оформление', style: t.sectionTitle),
                      RadioGroup<ThemeMode>(
                        groupValue: model.theme,
                        onChanged: (value) {
                          if (value != null && model.canChange) {
                            model.changeTheme(value);
                          }
                        },
                        child: Column(
                          children: [
                            for (final entry in const {
                              ThemeMode.system: 'Как в системе',
                              ThemeMode.light: 'Светлая',
                              ThemeMode.dark: 'Тёмная',
                            }.entries)
                              RadioListTile<ThemeMode>(
                                key: ValueKey('theme:${entry.key.name}'),
                                value: entry.key,
                                enabled: model.canChange,
                                contentPadding: EdgeInsets.zero,
                                title: Text(entry.value, style: t.body),
                              ),
                          ],
                        ),
                      ),
                      Text(
                        'Системная тема следует настройкам устройства.',
                        style: t.secondary,
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 24),
                AppCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text('Безопасность', style: t.sectionTitle),
                      SwitchListTile(
                        key: const ValueKey('settings:lock'),
                        contentPadding: EdgeInsets.zero,
                        title: Text('Локальная блокировка', style: t.body),
                        value: model.preferences.lock,
                        onChanged:
                            model.canChange &&
                                (model.preferences.lock ||
                                    model.availability ==
                                        BiometricsAvailability.available)
                            ? model.setLock
                            : null,
                      ),
                      Text(
                        'Биометрия открывает доступ к сеансу на этом устройстве. Она не заменяет вход и ЭЦП. При разблокировке можно использовать системный код устройства.',
                        style: t.secondary,
                      ),
                      if (model.availability !=
                          BiometricsAvailability.available) ...[
                        const SizedBox(height: 12),
                        Text(switch (model.availability) {
                          BiometricsAvailability.noSensor =>
                            'Датчик биометрии недоступен. Включить блокировку нельзя.',
                          BiometricsAvailability.notEnrolled =>
                            'Сначала добавьте биометрию в настройках устройства.',
                          BiometricsAvailability.unsupported =>
                            'Биометрия доступна в приложении Android и iOS.',
                          _ =>
                            'Не удалось проверить биометрию. Повторите проверку.',
                        }, style: t.secondary),
                      ],
                      TextButton(
                        onPressed: model.canChange ? model.refreshDevice : null,
                        child: const Text('Проверить доступность биометрии'),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 24),
                AppCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text('Разрешения и уведомления', style: t.sectionTitle),
                      AppRow(
                        key: const ValueKey('settings:permissions'),
                        title: 'Разрешения приложения',
                        subtitle: 'Открыть системные настройки',
                        onTap: model.canChange && NativeSettingsDevice.supported
                            ? model.openPermissions
                            : null,
                      ),
                      const Divider(),
                      Text(
                        'Категории push-уведомлений пока недоступны: серверные настройки ещё не подключены.',
                        style: t.secondary,
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 24),
                AppCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text('Локальные черновики', style: t.sectionTitle),
                      const SizedBox(height: 12),
                      if (model.draftLoading)
                        const SettingsSkeleton(
                          label: 'Проверка локальных черновиков',
                        )
                      else
                        Text(
                          model.draftError ??
                              (model.hasDrafts == null
                                  ? 'Сведения о черновиках недоступны в этой среде.'
                                  : model.hasDrafts!
                                  ? 'На устройстве есть черновики или подготовленные файлы этого аккаунта.'
                                  : 'У этого аккаунта нет локальных черновиков и подготовленных файлов.'),
                          style: t.secondary,
                        ),
                      const SizedBox(height: 12),
                      Text(
                        'Хранятся зашифрованными до 30 дней. Доступны только тому же аккаунту после входа. Выход не удаляет черновики.',
                        style: t.secondary,
                      ),
                      TextButton(
                        key: const ValueKey('settings:drafts'),
                        onPressed:
                            model.canChange &&
                                !model.draftLoading &&
                                model.readDrafts != null
                            ? model.loadDrafts
                            : null,
                        child: const Text('Проверить черновики'),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 24),
                AppCard(
                  child: AppRow(
                    title: 'Версия приложения',
                    subtitle: model.version ?? 'Не удалось определить',
                    onTap: model.canChange ? model.refreshDevice : null,
                  ),
                ),
                if (model.error != null) ...[
                  const SizedBox(height: 16),
                  Semantics(
                    liveRegion: true,
                    child: Text(model.error!, style: t.secondary),
                  ),
                ],
                if (model.busy)
                  const Padding(
                    padding: EdgeInsets.only(top: 16),
                    child: Text(
                      'Ожидаем подтверждение…',
                      semanticsLabel: 'Настройки заняты',
                    ),
                  ),
              ],
            ),
          ),
        ),
      );
    },
  );
}

class SettingsSkeleton extends StatelessWidget {
  const SettingsSkeleton({
    this.label = 'Загрузка локальных настроек',
    super.key,
  });
  final String label;
  @override
  Widget build(BuildContext context) => Semantics(
    label: label,
    liveRegion: true,
    child: ExcludeSemantics(
      child: Column(
        children: [
          for (var i = 0; i < 3; i++)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 8),
              child: ColoredBox(
                color: AppColors.of(context).surfaceSoft,
                child: const SizedBox(width: double.infinity, height: 24),
              ),
            ),
        ],
      ),
    ),
  );
}

class LocalUnlockView extends StatelessWidget {
  const LocalUnlockView({required this.controller, super.key});
  final SettingsController controller;
  @override
  Widget build(BuildContext context) {
    final t = AppTypography.of(context);
    final loading = controller.loading;
    return PopScope(
      canPop: false,
      child: Scaffold(
        body: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: EdgeInsets.all(
                AppSpacing.pageInset(MediaQuery.sizeOf(context).width),
              ),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 560),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const BrandMark(size: 48),
                    const SizedBox(height: 24),
                    Text(
                      loading ? 'Загрузка настроек' : 'Доступ заблокирован',
                      style: t.pageTitle,
                    ),
                    const SizedBox(height: 16),
                    if (loading)
                      const SettingsSkeleton()
                    else ...[
                      Text(
                        controller.error ??
                            'Подтвердите доступ биометрией или системным кодом устройства.',
                        style: t.body,
                      ),
                      const SizedBox(height: 24),
                      AppButton(
                        label: controller.preferences.lock
                            ? 'Разблокировать'
                            : 'Повторить загрузку',
                        onPressed: controller.busy
                            ? null
                            : controller.preferences.lock
                            ? controller.unlock
                            : controller.load,
                        loading: controller.busy,
                      ),
                    ],
                    const SizedBox(height: 16),
                    Text(
                      'Можно выйти и войти заново. Черновики останутся зашифрованными и будут доступны тому же аккаунту.',
                      style: t.secondary,
                    ),
                    TextButton(
                      onPressed: controller.busy
                          ? null
                          : controller.session.logout,
                      child: const Text('Выйти и войти заново'),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
