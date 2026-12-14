import 'dart:convert';
import 'package:flutter/material.dart';
import '../../core/network/api_client.dart';
import '../../core/session/session_controller.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/theme/app_typography.dart';
import '../../shared/widgets/app_components.dart';

abstract final class PasswordChangeRules {
  static String? current(String text) {
    if (text.isEmpty) return 'Введите текущий пароль.';
    if (text.runes.length > 72) return 'Не более 72 символов.';
    return null;
  }

  static String? next(String text, String current) {
    if (text.runes.length < 12 || text.runes.length > 72) {
      return 'От 12 до 72 символов.';
    }
    if (utf8.encode(text).length > 72) {
      return 'Не более 72 байт UTF-8. Сократите пароль.';
    }
    if (text == current) return 'Новый пароль должен отличаться от текущего.';
    return null;
  }

  static String? confirmation(String text, String next) =>
      text.isEmpty || text != next ? 'Новые пароли не совпадают.' : null;
}

class PasswordChangeView extends StatefulWidget {
  const PasswordChangeView({
    required this.session,
    required this.onContinue,
    required this.onBack,
    required this.onLogout,
    super.key,
  });
  final SessionController session;
  final VoidCallback onContinue, onBack, onLogout;
  @override
  State<PasswordChangeView> createState() => _PasswordChangeViewState();
}

class _PasswordChangeViewState extends State<PasswordChangeView>
    with WidgetsBindingObserver {
  final _form = GlobalKey<FormState>();
  final _fields = List.generate(3, (_) => TextEditingController());
  final _visible = List.filled(3, false);
  SessionController get session => widget.session;
  bool get busy => session.passwordChangeState == PasswordChangeState.sending;
  bool get succeeded =>
      session.passwordChangeState == PasswordChangeState.succeeded &&
      session.authorized;
  bool get uncertain =>
      session.passwordChangeState == PasswordChangeState.uncertain;
  bool get requiredChange => session.user?.mustChangePassword == true;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    session.addListener(_changed);
  }

  void _clear() {
    for (var i = 0; i < _fields.length; i++) {
      _fields[i].clear();
      _visible[i] = false;
    }
  }

  void _changed() {
    if (succeeded || uncertain || session.phase != SessionPhase.ready) _clear();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed) setState(_clear);
  }

  Future<void> _submit() async {
    if (!session.authorized ||
        busy ||
        succeeded ||
        uncertain ||
        !(_form.currentState?.validate() ?? false)) {
      return;
    }
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      for (var i = 0; i < _visible.length; i++) {
        _visible[i] = false;
      }
    });
    await session.changePassword(_fields[0].text, _fields[1].text);
  }

  String? get _failure => switch (session.passwordFailure?.kind) {
    ApiErrorKind.validation =>
      'Не удалось сменить пароль: проверьте текущий пароль и требования к новому. При одновременной смене на другом устройстве войдите заново.',
    _ => session.passwordFailure?.message,
  };

  Widget _field(int index, String label) => Padding(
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
            key: ValueKey('password-$index'),
            controller: _fields[index],
            enabled: !busy && session.authorized,
            obscureText: !_visible[index],
            autocorrect: false,
            enableSuggestions: false,
            enableIMEPersonalizedLearning: false,
            keyboardType: TextInputType.visiblePassword,
            textInputAction: index == 2
                ? TextInputAction.done
                : TextInputAction.next,
            onFieldSubmitted: index == 2 ? (_) => _submit() : null,
            style: AppTypography.of(context).body,
            validator: (value) => switch (index) {
              0 => PasswordChangeRules.current(value ?? ''),
              1 => PasswordChangeRules.next(value ?? '', _fields[0].text),
              _ => PasswordChangeRules.confirmation(
                value ?? '',
                _fields[1].text,
              ),
            },
            decoration: InputDecoration(
              errorMaxLines: 5,
              helperText: index == 1
                  ? 'От 12 до 72 символов, не более 72 байт UTF-8. Новый пароль должен отличаться от текущего.'
                  : null,
              helperMaxLines: 8,
              suffixIcon: IconButton(
                tooltip:
                    '${_visible[index] ? 'Скрыть' : 'Показать'} пароль ${index + 1}',
                constraints: const BoxConstraints(minWidth: 48, minHeight: 48),
                onPressed: busy
                    ? null
                    : () => setState(() => _visible[index] = !_visible[index]),
                icon: Icon(
                  _visible[index]
                      ? Icons.visibility_off_outlined
                      : Icons.visibility_outlined,
                ),
              ),
            ),
          ),
        ),
      ],
    ),
  );

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: session,
    builder: (context, _) {
      final t = AppTypography.of(context);
      return PopScope(
        canPop: !requiredChange && !busy && !uncertain && !succeeded,
        onPopInvokedWithResult: (didPop, _) {
          if (!didPop && succeeded) widget.onContinue();
        },
        child: Scaffold(
          appBar: AppBar(
            toolbarHeight:
                64 * MediaQuery.textScalerOf(context).scale(1).clamp(1, 3),
            automaticallyImplyLeading: false,
            leading: requiredChange || busy || uncertain || succeeded
                ? null
                : BackButton(onPressed: widget.onBack),
            title: Text(
              succeeded ? 'Пароль изменён' : 'Смена пароля',
              maxLines: 3,
            ),
          ),
          body: SafeArea(
            child: Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 560),
                child: ListView(
                  key: ValueKey((succeeded, uncertain)),
                  padding: EdgeInsets.all(
                    AppSpacing.pageInset(MediaQuery.sizeOf(context).width),
                  ),
                  children: [
                    if (succeeded) ...[
                      Semantics(
                        liveRegion: true,
                        child: Text(
                          'Новый пароль сохранён. Можно продолжить работу.',
                          style: t.body,
                        ),
                      ),
                      const SizedBox(height: 24),
                      AppButton(
                        label: 'Продолжить',
                        onPressed: widget.onContinue,
                      ),
                    ] else if (uncertain) ...[
                      Semantics(
                        liveRegion: true,
                        child: Text(
                          'Результат смены пароля неизвестен. Войдите заново: если смена завершилась, используйте новый пароль. Повторная отправка автоматически не выполняется.',
                          style: t.body,
                        ),
                      ),
                      const SizedBox(height: 24),
                      AppButton(
                        label: 'Войти заново',
                        onPressed: widget.onLogout,
                      ),
                    ] else ...[
                      if (requiredChange) ...[
                        Text(
                          'Вы вошли с временным паролем. Установите свой пароль перед началом работы.',
                          style: t.body,
                        ),
                        const SizedBox(height: 24),
                      ],
                      Form(
                        key: _form,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            _field(0, 'Текущий пароль'),
                            _field(1, 'Новый пароль'),
                            _field(2, 'Подтверждение пароля'),
                            AppButton(
                              label: 'Сохранить пароль',
                              loading: busy,
                              onPressed: session.authorized ? _submit : null,
                              errorText: _failure,
                            ),
                            if (busy) ...[
                              const SizedBox(height: 12),
                              Semantics(
                                liveRegion: true,
                                child: Text(
                                  'Сохраняем пароль и проверяем сеанс…',
                                  style: t.secondary,
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
                      const SizedBox(height: 16),
                      TextButton(
                        onPressed: busy ? null : widget.onLogout,
                        child: const Text('Выйти'),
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
    session.removeListener(_changed);
    _clear();
    for (final controller in _fields) {
      controller.dispose();
    }
    super.dispose();
  }
}
