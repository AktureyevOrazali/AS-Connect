import 'package:flutter/material.dart';
import '../../../core/network/api_client.dart';
import '../../../core/session/session_controller.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../core/theme/app_typography.dart';
import '../../../shared/widgets/app_components.dart';

/// Credentials stay in memory; this view never persists the password.
class LoginView extends StatefulWidget {
  const LoginView({required this.session, required this.onRegister, super.key});
  final SessionController session;
  final VoidCallback onRegister;

  @override
  State<LoginView> createState() => _LoginViewState();
}

class _LoginViewState extends State<LoginView> with WidgetsBindingObserver {
  final _login = TextEditingController(), _password = TextEditingController();
  final _passwordFocus = FocusNode();
  String? _loginError, _passwordError;
  bool _visible = false, _showFailure = true;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed) {
      _password.clear();
      if (mounted) setState(() => _visible = false);
    }
  }

  Future<void> _submit() async {
    final session = widget.session;
    if (!session.active || session.phase != SessionPhase.signedOut) return;
    setState(() {
      _loginError = _login.text.trim().isEmpty
          ? 'Введите логин или email.'
          : _login.text.trim().length > 254
          ? 'Не более 254 символов.'
          : null;
      _passwordError = _password.text.isEmpty ? 'Введите пароль.' : null;
      _showFailure = false;
    });
    if (_loginError != null || _passwordError != null) return;
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      _visible = false;
      _showFailure = true;
    });
    await session.login(_login.text, _password.text);
    if (!mounted) return;
    if (session.authorized) _password.clear();
  }

  String? get _failure {
    if (!_showFailure) return null;
    final failure = widget.session.failure;
    if (failure?.kind == ApiErrorKind.unauthorized) {
      return 'Неверный логин или пароль либо аккаунт не активирован. '
          'Проверьте данные; для активации обратитесь к администратору.';
    }
    return failure?.message;
  }

  Widget _field({required bool password, required bool busy}) {
    final label = password ? 'Пароль' : 'Логин или email';
    final t = AppTypography.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ExcludeSemantics(
          child: Text(
            label,
            style: t.secondary.copyWith(
              color: AppColors.of(context).textSecondary,
            ),
          ),
        ),
        const SizedBox(height: 8),
        Semantics(
          label: label,
          child: TextField(
            controller: password ? _password : _login,
            focusNode: password ? _passwordFocus : null,
            enabled: !busy,
            obscureText: password && !_visible,
            autocorrect: false,
            enableSuggestions: false,
            enableIMEPersonalizedLearning: false,
            keyboardType: password
                ? TextInputType.visiblePassword
                : TextInputType.text,
            textInputAction: password
                ? TextInputAction.done
                : TextInputAction.next,
            textCapitalization: TextCapitalization.none,
            style: t.body,
            onSubmitted: (_) {
              if (password) {
                _submit();
              } else {
                _passwordFocus.requestFocus();
              }
            },
            onChanged: (_) => setState(() {
              if (password) {
                _passwordError = null;
              } else {
                _loginError = null;
              }
              _showFailure = false;
            }),
            decoration: InputDecoration(
              errorText: password ? _passwordError : _loginError,
              errorMaxLines: 4,
              suffixIcon: password
                  ? IconButton(
                      constraints: const BoxConstraints(
                        minWidth: 48,
                        minHeight: 48,
                      ),
                      tooltip: _visible ? 'Скрыть пароль' : 'Показать пароль',
                      onPressed: busy
                          ? null
                          : () => setState(() => _visible = !_visible),
                      icon: Icon(
                        _visible
                            ? Icons.visibility_off_outlined
                            : Icons.visibility_outlined,
                      ),
                    )
                  : null,
            ),
          ),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: widget.session,
    builder: (context, _) {
      final busy = widget.session.phase == SessionPhase.signingIn;
      final t = AppTypography.of(context);
      return Scaffold(
        body: SafeArea(
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 560),
              child: ListView(
                shrinkWrap: true,
                padding: EdgeInsets.symmetric(
                  horizontal: AppSpacing.pageInset(
                    MediaQuery.sizeOf(context).width,
                  ),
                  vertical: 32,
                ),
                children: [
                  const Align(
                    alignment: AlignmentDirectional.centerStart,
                    child: BrandMark(size: 56),
                  ),
                  const SizedBox(height: 32),
                  Semantics(
                    header: true,
                    child: Text('Вход в AS-Connect', style: t.pageTitle),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    'Войдите с рабочей учётной записью.',
                    style: t.secondary.copyWith(
                      color: AppColors.of(context).textSecondary,
                    ),
                  ),
                  const SizedBox(height: 32),
                  _field(password: false, busy: busy),
                  const SizedBox(height: 24),
                  _field(password: true, busy: busy),
                  const SizedBox(height: 24),
                  AppButton(
                    label: 'Войти',
                    loading: busy,
                    onPressed: _submit,
                    errorText: _failure,
                  ),
                  if (busy) ...[
                    const SizedBox(height: 12),
                    Semantics(
                      liveRegion: true,
                      child: Text(
                        'Проверяем данные и доступ…',
                        style: t.secondary,
                      ),
                    ),
                  ],
                  const SizedBox(height: 16),
                  TextButton(
                    onPressed: busy
                        ? null
                        : () {
                            _password.clear();
                            setState(() => _visible = false);
                            widget.onRegister();
                          },
                    child: const Text('Зарегистрироваться'),
                  ),
                ],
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
    _login.dispose();
    _password.clear();
    _password.dispose();
    _passwordFocus.dispose();
    super.dispose();
  }
}
