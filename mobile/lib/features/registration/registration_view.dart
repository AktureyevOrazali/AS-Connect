import 'package:flutter/material.dart';
import '../../core/session/session_controller.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/theme/app_typography.dart';
import '../../shared/widgets/app_components.dart';
import 'registration_controller.dart';

class RegistrationView extends StatefulWidget {
  const RegistrationView({
    required this.session,
    required this.onLogin,
    required this.onBack,
    super.key,
  });
  final SessionController session;
  final VoidCallback onLogin, onBack;
  @override
  State<RegistrationView> createState() => _RegistrationViewState();
}

class _RegistrationViewState extends State<RegistrationView>
    with WidgetsBindingObserver {
  late final RegistrationController _model;
  final _form = GlobalKey<FormState>();
  final _fields = {
    for (final name in ['name', 'email', 'position', 'password', 'confirm'])
      name: TextEditingController(),
  };
  bool _visible = false;
  bool get _allowed =>
      widget.session.active && widget.session.phase == SessionPhase.signedOut;

  @override
  void initState() {
    super.initState();
    _model = RegistrationController(
      RegistrationRepository(widget.session.auth.api),
    );
    WidgetsBinding.instance.addObserver(this);
    _model.load();
  }

  void _clearPasswords() {
    _fields['password']!.clear();
    _fields['confirm']!.clear();
    _visible = false;
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    final active = state == AppLifecycleState.resumed;
    if (!active) _clearPasswords();
    _model.setActive(active);
  }

  Future<void> _submit() async {
    if (!_allowed ||
        _model.sending ||
        _model.uncertain ||
        _model.pending ||
        !(_form.currentState?.validate() ?? false)) {
      return;
    }
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() => _visible = false);
    await _model.submit(
      name: _fields['name']!.text,
      email: _fields['email']!.text,
      password: _fields['password']!.text,
      position: _fields['position']!.text,
    );
    if (!mounted) return;
    if (_model.pending || _model.uncertain) setState(_clearPasswords);
  }

  Widget _field(String id, String label, bool enabled, {String? hint}) {
    final secret = id == 'password' || id == 'confirm';
    return Padding(
      padding: const EdgeInsets.only(bottom: 24),
      child: Column(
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
            child: TextFormField(
              key: ValueKey(id),
              controller: _fields[id],
              enabled: enabled,
              obscureText: secret && !_visible,
              autocorrect: false,
              enableSuggestions: false,
              enableIMEPersonalizedLearning: false,
              keyboardType: secret
                  ? TextInputType.visiblePassword
                  : id == 'email'
                  ? TextInputType.emailAddress
                  : TextInputType.text,
              textInputAction: TextInputAction.next,
              style: AppTypography.of(context).body,
              decoration: InputDecoration(
                helperText: hint,
                helperMaxLines: 5,
                errorMaxLines: 5,
                suffixIcon: id == 'password'
                    ? IconButton(
                        tooltip: _visible ? 'Скрыть пароль' : 'Показать пароль',
                        constraints: const BoxConstraints(
                          minWidth: 48,
                          minHeight: 48,
                        ),
                        onPressed: enabled
                            ? () => setState(() => _visible = !_visible)
                            : null,
                        icon: Icon(
                          _visible
                              ? Icons.visibility_off_outlined
                              : Icons.visibility_outlined,
                        ),
                      )
                    : null,
              ),
              validator: (raw) {
                final text = raw ?? '';
                if (id == 'position') {
                  return text.trim().runes.length > 200
                      ? 'Не более 200 символов.'
                      : null;
                }
                if ((secret ? text : text.trim()).isEmpty) {
                  return 'Заполните поле «$label».';
                }
                if (id == 'name' && text.trim().runes.length > 200) {
                  return 'Не более 200 символов.';
                }
                if (id == 'email' &&
                    !RegExp(
                      r'^[^\s@]+@[^\s@]+\.[^\s@]+$',
                    ).hasMatch(text.trim())) {
                  return 'Введите корректный email.';
                }
                if (id == 'password' && text.runes.length < 6) {
                  return 'Не менее 6 символов.';
                }
                if (id == 'confirm' && text != _fields['password']!.text) {
                  return 'Пароли не совпадают.';
                }
                return null;
              },
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _pick() async {
    final result = await Navigator.of(context).push<RegistrationDepartment>(
      MaterialPageRoute(
        builder: (_) => _DepartmentPicker(departments: _model.departments),
      ),
    );
    if (mounted && result != null && _allowed) _model.select(result);
  }

  Widget _options(bool enabled) {
    final t = AppTypography.of(context);
    if (_model.loading) {
      return Semantics(
        label: 'Загрузка подразделений',
        liveRegion: true,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('Загрузка подразделений…', style: t.secondary),
            const SizedBox(height: 12),
            ExcludeSemantics(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: AppColors.of(context).surfaceSoft,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: const SizedBox(height: 56),
              ),
            ),
          ],
        ),
      );
    }
    if (_model.optionsFailure != null || _model.departments.isEmpty) {
      return AppCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Semantics(
              liveRegion: true,
              child: Text(
                _model.optionsFailure?.message ??
                    'Нет доступных подразделений. Обратитесь к администратору или обновите список.',
                style: t.secondary,
              ),
            ),
            TextButton(
              onPressed: enabled ? _model.load : null,
              child: const Text('Повторить загрузку'),
            ),
          ],
        ),
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('Подразделение', style: t.secondary),
        const SizedBox(height: 8),
        OutlinedButton(
          style: OutlinedButton.styleFrom(
            minimumSize: const Size(48, 50),
            foregroundColor: AppColors.of(context).textPrimary,
            padding: const EdgeInsets.all(12),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(AppSpacing.buttonRadius),
            ),
          ),
          onPressed: enabled ? _pick : null,
          child: Text(_model.selected?.label ?? 'Выберите подразделение'),
        ),
        TextButton(
          onPressed: enabled ? _model.load : null,
          child: const Text('Обновить список'),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: Listenable.merge([_model, widget.session]),
    builder: (context, _) {
      final enabled = _allowed && !_model.sending;
      final title = _model.pending ? 'Заявка отправлена' : 'Создать аккаунт';
      final t = AppTypography.of(context);
      return PopScope(
        canPop: !_model.pending && !_model.uncertain && !_model.sending,
        onPopInvokedWithResult: (didPop, _) {
          if (!didPop && !_model.sending) widget.onLogin();
        },
        child: Scaffold(
          appBar: AppBar(
            toolbarHeight:
                64 * MediaQuery.textScalerOf(context).scale(1).clamp(1, 3),
            title: Text(title, maxLines: 3),
            leading: BackButton(
              onPressed: _model.sending
                  ? null
                  : _model.pending || _model.uncertain
                  ? widget.onLogin
                  : widget.onBack,
            ),
          ),
          body: SafeArea(
            child: Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 560),
                child: ListView(
                  key: ValueKey((_model.pending, _model.uncertain)),
                  padding: EdgeInsets.all(
                    AppSpacing.pageInset(MediaQuery.sizeOf(context).width),
                  ),
                  children: [
                    const Align(
                      alignment: AlignmentDirectional.centerStart,
                      child: BrandMark(size: 40),
                    ),
                    const SizedBox(height: 24),
                    if (_model.pending) ...[
                      Semantics(
                        liveRegion: true,
                        child: Text(
                          'Доступ появится после активации администратором.',
                          style: t.body,
                        ),
                      ),
                      const SizedBox(height: 16),
                      Text(
                        'После активации войдите с указанным email и паролем.',
                        style: t.secondary,
                      ),
                      const SizedBox(height: 24),
                      AppButton(label: 'Ко входу', onPressed: widget.onLogin),
                    ] else if (_model.uncertain) ...[
                      Semantics(
                        liveRegion: true,
                        child: Text(_model.message!, style: t.body),
                      ),
                      const SizedBox(height: 24),
                      AppButton(label: 'Ко входу', onPressed: widget.onLogin),
                      TextButton(
                        onPressed: _model.returnToForm,
                        child: const Text('Вернуться к форме'),
                      ),
                    ] else ...[
                      Text(
                        'Заполните данные для доступа к рабочему порталу.',
                        style: t.secondary,
                      ),
                      const SizedBox(height: 24),
                      Form(
                        key: _form,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            _field('name', 'ФИО', enabled),
                            _options(enabled),
                            const SizedBox(height: 24),
                            _field(
                              'position',
                              'Должность',
                              enabled,
                              hint: 'Необязательно',
                            ),
                            _field('email', 'Email', enabled),
                            _field(
                              'password',
                              'Пароль',
                              enabled,
                              hint: 'Не менее 6 символов.',
                            ),
                            _field('confirm', 'Подтверждение пароля', enabled),
                            AppButton(
                              label: 'Отправить заявку',
                              loading: _model.sending,
                              onPressed:
                                  enabled &&
                                      !_model.loading &&
                                      _model.optionsFailure == null &&
                                      _model.selected != null
                                  ? _submit
                                  : null,
                              errorText: _model.message,
                            ),
                            TextButton(
                              onPressed: enabled ? widget.onLogin : null,
                              child: const Text('Уже есть аккаунт? Войти'),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ),
        ),
      );
    },
  );

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _model.dispose();
    _clearPasswords();
    for (final controller in _fields.values) {
      controller.dispose();
    }
    super.dispose();
  }
}

class _DepartmentPicker extends StatefulWidget {
  const _DepartmentPicker({required this.departments});
  final List<RegistrationDepartment> departments;
  @override
  State<_DepartmentPicker> createState() => _DepartmentPickerState();
}

class _DepartmentPickerState extends State<_DepartmentPicker> {
  String _query = '';
  @override
  Widget build(BuildContext context) {
    final items = widget.departments
        .where(
          (d) => d.label.toLowerCase().contains(_query.trim().toLowerCase()),
        )
        .toList();
    return Scaffold(
      appBar: AppBar(
        toolbarHeight:
            64 * MediaQuery.textScalerOf(context).scale(1).clamp(1, 3),
        title: const Text('Подразделение', maxLines: 3),
      ),
      body: SafeArea(
        child: Padding(
          padding: EdgeInsets.all(
            AppSpacing.pageInset(MediaQuery.sizeOf(context).width),
          ),
          child: Column(
            children: [
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: Text(
                  'Поиск',
                  style: AppTypography.of(context).secondary,
                ),
              ),
              const SizedBox(height: 8),
              Semantics(
                label: 'Поиск подразделения или организации',
                child: TextField(
                  autocorrect: false,
                  onChanged: (value) => setState(() => _query = value),
                ),
              ),
              const SizedBox(height: 16),
              Expanded(
                child: items.isEmpty
                    ? const Center(
                        child: Text('Ничего не найдено. Измените поиск.'),
                      )
                    : ListView.separated(
                        itemCount: items.length,
                        separatorBuilder: (_, _) => const Divider(),
                        itemBuilder: (context, index) => ListTile(
                          title: Text(items[index].name),
                          subtitle: Text(items[index].organization),
                          onTap: () => Navigator.of(context).pop(items[index]),
                        ),
                      ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
