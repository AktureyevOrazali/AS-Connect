import 'package:flutter/material.dart';
import '../../app/route_policy.dart';
import '../../core/session/session_controller.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/theme/app_typography.dart';
import '../../shared/widgets/app_components.dart';
import '../more/more_controller.dart' show roleLabels;
import 'profile_controller.dart';

class ProfileView extends StatefulWidget {
  const ProfileView({
    required this.session,
    required this.onBack,
    required this.onNavigate,
    super.key,
  });
  final SessionController session;
  final VoidCallback onBack;
  final Future<void> Function(String) onNavigate;
  @override
  State<ProfileView> createState() => _ProfileViewState();
}

class _ProfileViewState extends State<ProfileView> {
  late final ProfileController model;
  bool _opening = false;
  String? _contactError;
  ImageProvider? _photo;
  EmployeeProfile? _photoOwner;
  @override
  void initState() {
    super.initState();
    model = ProfileController(widget.session);
    model.addListener(_changed);
  }

  void _changed() {
    if (identical(_photoOwner, model.employee)) return;
    _photo?.evict();
    _photoOwner = model.employee;
    final bytes = _photoOwner?.photo;
    _photo = bytes == null
        ? null
        : ResizeImage(MemoryImage(bytes), width: 128, height: 128);
  }

  Future<void> _navigate(String path) async {
    if (_opening ||
        !model.ready ||
        routeFor(path)?.allows(widget.session.user!) != true) {
      return;
    }
    setState(() => _opening = true);
    try {
      await widget.onNavigate(path);
    } finally {
      if (mounted) setState(() => _opening = false);
    }
  }

  Future<void> _email() async {
    if (_opening || !model.ready || model.email == null) return;
    final scope = widget.session.cacheScope;
    final email = model.email!;
    setState(() {
      _opening = true;
      _contactError = null;
    });
    final opened = await ProfileContact.open(email);
    if (!mounted) return;
    setState(() {
      _opening = false;
      if (!opened && model.ready && widget.session.cacheScope == scope) {
        _contactError = 'Почтовое приложение недоступно. Попробуйте ещё раз.';
      }
    });
  }

  Widget _field(String title, String? value, String empty) =>
      AppRow(title: title, subtitle: value ?? empty);

  Widget _skeleton(BuildContext context) => Semantics(
    key: const ValueKey('profile:loading'),
    label: 'Загрузка карточки сотрудника',
    liveRegion: true,
    child: ExcludeSemantics(
      child: Column(
        children: [
          for (var i = 0; i < 4; i++)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 12),
              child: ColoredBox(
                color: AppColors.of(context).surfaceSoft,
                child: const SizedBox(height: 32, width: double.infinity),
              ),
            ),
        ],
      ),
    ),
  );

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: model,
    builder: (context, _) {
      final t = AppTypography.of(context);
      final person = model.employee;
      final enabled = model.ready && !_opening;
      final initials = Text(model.initials, style: t.sectionTitle);
      return PopScope(
        canPop: Navigator.of(context).canPop(),
        onPopInvokedWithResult: (didPop, _) {
          if (!didPop) widget.onBack();
        },
        child: Scaffold(
          appBar: AppBar(
            title: const Text('Мой профиль', maxLines: 3),
            leading: BackButton(onPressed: widget.onBack),
            toolbarHeight:
                64 * MediaQuery.textScalerOf(context).scale(1).clamp(1, 3),
          ),
          body: SafeArea(
            child: !model.ready
                ? const SizedBox.shrink()
                : ListView(
                    key: const PageStorageKey('profile-scroll'),
                    padding: EdgeInsets.all(
                      AppSpacing.pageInset(MediaQuery.sizeOf(context).width),
                    ),
                    children: [
                      AppCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            Align(
                              alignment: AlignmentDirectional.centerStart,
                              child: ExcludeSemantics(
                                child: ClipOval(
                                  child: SizedBox(
                                    width: 64,
                                    height: 64,
                                    child: ColoredBox(
                                      color: AppColors.of(context).surfaceSoft,
                                      child: _photo == null
                                          ? Center(child: initials)
                                          : Image(
                                              image: _photo!,
                                              fit: BoxFit.cover,
                                              errorBuilder: (_, _, _) =>
                                                  Center(child: initials),
                                            ),
                                    ),
                                  ),
                                ),
                              ),
                            ),
                            const SizedBox(height: 16),
                            Text(model.name, style: t.sectionTitle),
                            const SizedBox(height: 8),
                            Text(
                              'Роль: ${roleLabels[widget.session.user!.role] ?? 'Не определена'}',
                              style: t.secondary,
                            ),
                            const SizedBox(height: 16),
                            Text('Учётная запись активна', style: t.secondary),
                            const SizedBox(height: 8),
                            Text(
                              widget.session.user!.personId == null
                                  ? 'Карточка сотрудника не привязана. Обратитесь к администратору.'
                                  : 'Для изменения кадровых данных обратитесь к кадровику.',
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
                            Text('Учётные данные', style: t.sectionTitle),
                            _field('Логин', model.login, 'Не указан'),
                            const Divider(),
                            _field(
                              'Электронная почта',
                              model.email,
                              'Не указана',
                            ),
                            if (model.email != null) ...[
                              TextButton.icon(
                                onPressed: enabled && ProfileContact.supported
                                    ? _email
                                    : null,
                                icon: const Icon(Icons.mail_outline),
                                label: const Text('Написать письмо'),
                              ),
                              if (!ProfileContact.supported)
                                Text(
                                  'Отправка письма доступна в приложении Android и iOS.',
                                  style: t.caption,
                                ),
                              if (_contactError != null)
                                Text(_contactError!, style: t.secondary),
                            ],
                          ],
                        ),
                      ),
                      const SizedBox(height: 24),
                      AppCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            Text('Рабочие данные', style: t.sectionTitle),
                            if (model.loading)
                              _skeleton(context)
                            else if (model.failure != null) ...[
                              const SizedBox(height: 12),
                              Semantics(
                                liveRegion: true,
                                child: Text(
                                  'Карточка сотрудника не загрузилась. ${model.failure!.message}',
                                  style: t.secondary,
                                ),
                              ),
                              TextButton(
                                onPressed: enabled ? model.load : null,
                                child: const Text('Повторить загрузку'),
                              ),
                            ] else ...[
                              _field(
                                'Должность',
                                person?.position,
                                'Не указана',
                              ),
                              const Divider(),
                              _field(
                                'Подразделение',
                                person?.department,
                                'Не указано',
                              ),
                              const Divider(),
                              _field(
                                'Организация',
                                person?.organization,
                                'Не указана',
                              ),
                            ],
                          ],
                        ),
                      ),
                      const SizedBox(height: 24),
                      AppCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            Text('Моя работа', style: t.sectionTitle),
                            for (final entry in const {
                              '/calendar': 'Мой календарь',
                              '/settings/password': 'Сменить пароль',
                              '/settings': 'Настройки приложения',
                            }.entries)
                              if (routeFor(
                                    entry.key,
                                  )?.allows(widget.session.user!) ==
                                  true)
                                AppRow(
                                  key: ValueKey('profile:${entry.key}'),
                                  title: entry.value,
                                  trailing: const Icon(Icons.chevron_right),
                                  onTap: enabled
                                      ? () => _navigate(entry.key)
                                      : null,
                                ),
                          ],
                        ),
                      ),
                    ],
                  ),
          ),
        ),
      );
    },
  );

  @override
  void dispose() {
    model.removeListener(_changed);
    _photo?.evict();
    _photo = null;
    _photoOwner = null;
    model.dispose();
    super.dispose();
  }
}
