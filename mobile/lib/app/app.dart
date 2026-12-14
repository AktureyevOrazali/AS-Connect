import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import '../core/config/app_config.dart';
import '../core/network/api_client.dart';
import '../core/session/auth_repository.dart';
import '../core/session/session_controller.dart';
import '../core/session/token_store.dart';
import '../core/theme/app_theme.dart';
import '../features/settings/settings_controller.dart';
import '../features/settings/settings_services.dart';
import 'session_navigation.dart';
import 'local_data.dart';

class AsConnectApp extends StatefulWidget {
  const AsConnectApp({
    required this.config,
    this.session,
    this.initialLocation,
    this.settings,
    super.key,
  });
  final AppConfig config;
  final SessionController? session;
  final String? initialLocation;
  final SettingsController? settings;
  @override
  State<AsConnectApp> createState() => _AsConnectAppState();
}

class _AsConnectAppState extends State<AsConnectApp> {
  late final http.Client _client;
  late final SessionController _session;
  late final AppLifecycleListener _lifecycle;
  late final NavigationIntent _intent;
  AppLocalData? _localData;
  SettingsController? _settings;
  bool _hadUser = false;
  @override
  void initState() {
    super.initState();
    _client = http.Client();
    _session =
        widget.session ??
        SessionController(
          AuthRepository(ApiClient(_client, widget.config)),
          SecureTokenStore(
            '${widget.config.environment.name}:${widget.config.apiBaseUrl}',
          ),
        );
    _intent = NavigationIntent(widget.initialLocation);
    if (widget.session == null) {
      _localData = AppLocalData(_session, widget.config);
      _localData!.start();
    }
    _settings =
        widget.settings ??
        (widget.session == null
            ? SettingsController(
                _session,
                SecurePreferencesStore(
                  '${widget.config.environment.name}:${widget.config.apiBaseUrl}',
                ),
                NativeSettingsDevice(),
                readDrafts: () => _localData!.vault.hasData(),
              )
            : null);
    _session.addListener(_changed);
    _lifecycle = AppLifecycleListener(
      onStateChange: (state) {
        if (_settings != null) {
          _settings!.lifecycle(state);
        } else {
          _session.setActive(state == AppLifecycleState.resumed);
        }
      },
    );
    _session.restore();
  }

  void _changed() {
    if (_hadUser && _session.user == null) {
      _intent.target = null;
      _intent.acceptTarget = false;
    }
    _hadUser = _session.user != null;
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    _session.removeListener(_changed);
    _localData?.dispose();
    if (widget.settings == null) _settings?.dispose();
    if (widget.session == null) _session.dispose();
    _client.close();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: Listenable.merge([_session, ?_settings]),
    builder: (context, _) => SessionNavigation(
      key: ValueKey(_session.navigationRevision),
      session: _session,
      intent: _intent,
      localData: _localData,
      settings: _settings,
    ),
  );
}

class ConfigurationErrorApp extends StatelessWidget {
  const ConfigurationErrorApp({super.key});
  @override
  Widget build(BuildContext context) => MaterialApp(
    theme: AppTheme.light(),
    darkTheme: AppTheme.dark(),
    home: const Scaffold(
      body: SafeArea(
        child: Padding(
          padding: EdgeInsets.all(24),
          child: Text(
            'Не удалось запустить приложение. Проверьте настройки сборки.',
          ),
        ),
      ),
    ),
  );
}
