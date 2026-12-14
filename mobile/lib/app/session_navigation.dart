import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../core/session/session_controller.dart';
import '../core/theme/app_theme.dart';
import '../shared/widgets/app_components.dart';
import '../shared/widgets/app_root_navigation.dart';
import '../features/startup/presentation/startup_view.dart';
import '../features/login/presentation/login_view.dart';
import '../features/registration/registration_view.dart';
import '../features/password/password_change_view.dart';
import '../features/work_hub/work_hub_controller.dart';
import '../features/work_hub/work_hub_view.dart';
import '../features/more/more_controller.dart';
import '../features/more/more_view.dart';
import '../features/profile/profile_view.dart';
import '../features/settings/settings_controller.dart';
import '../features/settings/settings_view.dart';
import '../features/attention/attention_controller.dart';
import '../features/attention/attention_view.dart';
import '../features/calendar/calendar_controller.dart';
import '../features/calendar/calendar_view.dart';
import '../features/tasks/tasks_controller.dart';
import '../features/tasks/tasks_view.dart';
import '../features/today/today_controller.dart';
import '../features/today/today_view.dart';
import '../features/notifications/notifications_controller.dart';
import '../features/notifications/notifications_view.dart';
import '../features/documents/documents_controller.dart';
import '../features/documents/documents_view.dart';
import '../features/document_creation/document_creation_controller.dart';
import '../features/document_creation/document_creation_view.dart';
import '../features/document_creation/document_drafts.dart';
import '../core/local_data/local_models.dart';
import '../features/letter_form/letter_view.dart';
import '../features/letter_form/letter_controller.dart';
import '../features/advance_form/advance_view.dart';
import '../features/leave_form/leave_view.dart';
import '../features/trip_form/trip_view.dart';
import 'route_policy.dart';
import 'local_data.dart';

class NavigationIntent {
  NavigationIntent(this.target);
  String? target;
  bool acceptTarget = true;
}

class SessionNavigation extends StatefulWidget {
  const SessionNavigation({
    required this.session,
    required this.intent,
    this.localData,
    this.settings,
    super.key,
  });
  final SessionController session;
  final NavigationIntent intent;
  final AppLocalData? localData;
  final SettingsController? settings;
  @override
  State<SessionNavigation> createState() => _SessionNavigationState();
}

class _SessionNavigationState extends State<SessionNavigation> {
  late final GoRouter _router;
  late final WorkHubController _workHub;
  late final MoreController _more;
  late final AttentionController _attention;
  late final CalendarController _calendar;
  late final TasksController _tasks;
  late final TodayController _today;
  late final NotificationsController _notifications;
  late final DocumentsController _documents;
  late final DocumentCreationController _documentCreation;
  bool _loggingOut = false;
  late bool _wasAuthorized;
  SessionController get session => widget.session;
  void _rememberActiveTarget() {
    if (_wasAuthorized &&
        !session.authorized &&
        session.user != null &&
        session.passwordChangeState == PasswordChangeState.idle) {
      final path = _router.state.uri.toString();
      final route = routeFor(path);
      if (route != null && !route.public && route.page != 4) {
        widget.intent.target = path;
      }
    }
    _wasAuthorized = session.authorized;
  }

  Future<void> _logout(BuildContext context) async {
    if (_loggingOut) return;
    _loggingOut = true;
    final identity = session.user?.id;
    final generation = session.generation;
    bool current() =>
        context.mounted &&
        session.user?.id == identity &&
        session.generation == generation;
    try {
      final warning = await widget.localData?.logoutWarning();
      if (!context.mounted || !current()) return;
      if (warning != null) {
        final confirmed = await showDialog<bool>(
          context: context,
          builder: (dialog) => AlertDialog(
            title: const Text('Выйти из аккаунта?'),
            content: Text(warning),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(dialog, false),
                child: const Text('Остаться'),
              ),
              TextButton(
                onPressed: () => Navigator.pop(dialog, true),
                child: const Text('Выйти'),
              ),
            ],
          ),
        );
        if (confirmed != true) return;
      }
      if (!current()) return;
      widget.intent.target = null;
      await session.logout();
    } finally {
      _loggingOut = false;
    }
  }

  @override
  void initState() {
    super.initState();
    _workHub = WorkHubController(session);
    _more = MoreController(session);
    _attention = AttentionController(session);
    _notifications = NotificationsController(session);
    _documents = DocumentsController(session);
    _documentCreation = DocumentCreationController(
      session,
      store: widget.localData == null
          ? null
          : VaultDocumentDraftStore(widget.localData!.vault),
    );
    _calendar = CalendarController(session);
    _today = TodayController(session);
    _tasks = TasksController(
      session,
      onDataChanged: () {
        _attention.invalidate();
        _calendar.invalidate();
        _today.invalidate();
      },
    );
    _wasAuthorized = session.authorized;
    // Capture the visible route before GoRouter reacts to checking/background.
    session.addListener(_rememberActiveTarget);
    _router = GoRouter(
      initialLocation: widget.intent.target ?? '/today',
      refreshListenable: session,
      redirect: (context, state) {
        final path = state.uri.toString();
        if (path == '/') return '/today';
        final route = routeFor(path);
        if (session.user != null &&
            (session.passwordChangeState == PasswordChangeState.sending ||
                session.passwordChangeState == PasswordChangeState.uncertain ||
                (session.passwordChangeState == PasswordChangeState.succeeded &&
                    session.authorized))) {
          return path == '/settings/password' ? null : '/settings/password';
        }
        if (!session.authorized) {
          // Keep the public in-memory form through a signed-out resume check.
          // Registration itself is enabled only after signedOut is confirmed.
          if (path == '/register' &&
              session.phase == SessionPhase.checking &&
              session.user == null) {
            return null;
          }
          if (route != null &&
              !route.public &&
              widget.intent.target == null &&
              widget.intent.acceptTarget) {
            widget.intent.target = path;
          }
          if (session.phase == SessionPhase.signedOut ||
              session.phase == SessionPhase.signingIn) {
            return path == '/login' || path == '/register' ? null : '/login';
          }
          return path == '/boot' ? null : '/boot';
        }
        if (session.user!.mustChangePassword) {
          return path == '/settings/password' ? null : '/settings/password';
        }
        if (route?.public == true) {
          final target = widget.intent.target;
          widget.intent.target = null;
          widget.intent.acceptTarget = true;
          if (target != null) {
            final destination = routeFor(target);
            return destination != null && destination.allows(session.user!)
                ? target
                : '/denied';
          }
          return '/today';
        }
        if (route != null && !route.allows(session.user!)) return '/denied';
        if (route == null && path != '/denied' && path != '/missing') {
          return '/missing';
        }
        return null;
      },
      routes: [
        GoRoute(
          path: '/missing',
          builder: (c, s) => Scaffold(
            appBar: AppBar(title: const Text('Страница недоступна')),
            body: _body(c, [
              const Text('Неизвестный или небезопасный маршрут.'),
              AppButton(label: 'На главную', onPressed: () => c.go('/today')),
            ]),
          ),
        ),
        GoRoute(
          path: '/boot',
          pageBuilder: (c, s) => NoTransitionPage(
            key: s.pageKey,
            child: StartupView(session: session, onSignOut: () => _logout(c)),
          ),
        ),
        GoRoute(
          path: '/login',
          builder: (c, s) => LoginView(
            session: session,
            onRegister: () => c.push('/register'),
          ),
        ),
        GoRoute(
          path: '/register',
          builder: (c, s) => RegistrationView(
            session: session,
            onLogin: () => c.go('/login'),
            onBack: () => c.canPop() ? c.pop() : c.go('/login'),
          ),
        ),
        GoRoute(
          path: '/settings/password',
          builder: (c, s) => PasswordChangeView(
            session: session,
            onLogout: () => _logout(c),
            onBack: () => c.canPop() ? c.pop() : c.go('/more'),
            onContinue: () {
              final target = widget.intent.target ?? '/today';
              final route = routeFor(target);
              final destination =
                  route != null && !route.public && route.page != 4
                  ? route.allows(session.user!)
                        ? target
                        : '/denied'
                  : '/today';
              widget.intent.target = null;
              widget.intent.acceptTarget = true;
              session.acknowledgePasswordChange();
              c.go(destination);
            },
          ),
        ),
        GoRoute(
          path: '/denied',
          builder: (c, s) => Scaffold(
            appBar: AppBar(title: const Text('Нет доступа')),
            body: _body(c, [
              const Text(
                'Права изменились или цель недоступна. Открытая страница закрыта.',
              ),
              AppButton(label: 'На главную', onPressed: () => c.go('/today')),
            ]),
          ),
        ),
        StatefulShellRoute.indexedStack(
          pageBuilder: (context, state, shell) => NoTransitionPage(
            key: state.pageKey,
            child: Scaffold(
              body: shell,
              bottomNavigationBar: tabRoots.contains(state.uri.path)
                  ? AppRootNavigation(
                      selectedIndex: shell.currentIndex,
                      onSelected: (index) => shell.goBranch(index),
                    )
                  : null,
            ),
          ),
          branches: [
            for (var tab = 0; tab < 4; tab++)
              StatefulShellBranch(
                initialLocation: tabRoots[tab],
                routes: [
                  for (final route in sortedRoutes.where(
                    (r) => !r.public && r.page != 4 && r.tab == tab,
                  ))
                    GoRoute(
                      path: route.path,
                      builder: (c, s) => route.page == 8
                          ? WorkHubView(
                              controller: _workHub,
                              onNavigate: (path) => c.push<void>(path),
                              onHome: () {
                                if (session.authorized &&
                                    _router.state.uri.path == '/work') {
                                  c.go('/today');
                                }
                              },
                            )
                          : route.page == 9
                          ? MoreView(
                              controller: _more,
                              onNavigate: (path) => c.push<void>(path),
                              onLogout: () => _logout(c),
                              onHome: () {
                                if (session.authorized &&
                                    _router.state.uri.path == '/more') {
                                  c.go('/today');
                                }
                              },
                            )
                          : route.page == 10
                          ? ProfileView(
                              session: session,
                              onBack: () =>
                                  c.canPop() ? c.pop() : c.go('/more'),
                              onNavigate: (path) => c.push<void>(path),
                            )
                          : route.page == 11 && widget.settings != null
                          ? SettingsView(
                              controller: widget.settings!,
                              onBack: () =>
                                  c.canPop() ? c.pop() : c.go('/more'),
                            )
                          : route.page == 6
                          ? AttentionView(
                              controller: _attention,
                              onBack: () =>
                                  c.canPop() ? c.pop() : c.go('/today'),
                              onNavigate: (path) => c.push<Object?>(path),
                            )
                          : route.page == 7
                          ? NotificationsView(
                              controller: _notifications,
                              onBack: () =>
                                  c.canPop() ? c.pop() : c.go('/more'),
                              onNavigate: (path) => c.push<Object?>(path),
                            )
                          : route.page == 13
                          ? DocumentsView(
                              controller: _documents,
                              onEditTrip: (id) => c.push<void>(
                                '/work/documents/new/trip',
                                extra: id,
                              ),
                              onEditLeave: (id) => c.push<void>(
                                '/work/documents/new/leave',
                                extra: id,
                              ),
                              onEditAdvance: (id) => c.push<void>(
                                '/work/documents/new/advance',
                                extra: id,
                              ),
                              onEditLetter: (id) => c.push<void>(
                                '/work/documents/new/letter',
                                extra: id,
                              ),
                              onCreate: () =>
                                  c.push<void>('/work/documents/new'),
                              onBack: () =>
                                  c.canPop() ? c.pop() : c.go('/work'),
                            )
                          : route.page == 14
                          ? DocumentCreationView(
                              controller: _documentCreation,
                              onOpenTrip: (draft) async {
                                await c.push<void>(
                                  '/work/documents/new/trip',
                                  extra: draft,
                                );
                                if (session.authorized) {
                                  _documentCreation.clearSelection();
                                  await _documentCreation.load();
                                }
                              },
                              onOpenLeave: (draft) async {
                                await c.push<void>(
                                  '/work/documents/new/leave',
                                  extra: draft,
                                );
                                if (session.authorized) {
                                  _documentCreation.clearSelection();
                                  await _documentCreation.load();
                                }
                              },
                              onOpenAdvance: (draft) async {
                                await c.push<void>(
                                  '/work/documents/new/advance',
                                  extra: draft,
                                );
                                if (session.authorized) {
                                  _documentCreation.clearSelection();
                                  await _documentCreation.load();
                                }
                              },
                              onOpenLetter: (draft) async {
                                await c.push<void>(
                                  '/work/documents/new/letter',
                                  extra: draft,
                                );
                                if (session.authorized) {
                                  _documentCreation.clearSelection();
                                  await _documentCreation.load();
                                }
                              },
                              onBack: () => c.canPop()
                                  ? c.pop()
                                  : c.go('/work/documents'),
                            )
                          : route.page == 15
                          ? LetterView(
                              session: session,
                              initial: s.extra is DraftRecord
                                  ? s.extra as DraftRecord
                                  : null,
                              serverId: s.extra is String
                                  ? s.extra as String
                                  : null,
                              local: widget.localData == null
                                  ? null
                                  : VaultLetterStore(
                                      widget.localData!.vault,
                                      widget.localData!.media,
                                    ),
                              onSaved: () {
                                _documents.invalidate();
                                _attention.invalidate();
                                _today.invalidate();
                                _calendar.invalidate();
                              },
                              onBack: () => c.canPop()
                                  ? c.pop()
                                  : c.go('/work/documents'),
                            )
                          : route.page == 16
                          ? AdvanceView(
                              session: session,
                              initial: s.extra is DraftRecord
                                  ? s.extra as DraftRecord
                                  : null,
                              serverId: s.extra is String
                                  ? s.extra as String
                                  : null,
                              local: widget.localData == null
                                  ? null
                                  : VaultDocumentFormStore(
                                      widget.localData!.vault,
                                      widget.localData!.media,
                                    ),
                              onSaved: () {
                                _documents.invalidate();
                                _attention.invalidate();
                                _today.invalidate();
                                _calendar.invalidate();
                              },
                              onBack: () => c.canPop()
                                  ? c.pop()
                                  : c.go('/work/documents'),
                            )
                          : route.page == 17
                          ? LeaveView(
                              session: session,
                              initial: s.extra is DraftRecord
                                  ? s.extra as DraftRecord
                                  : null,
                              serverId: s.extra is String
                                  ? s.extra as String
                                  : null,
                              local: widget.localData == null
                                  ? null
                                  : VaultDocumentFormStore(
                                      widget.localData!.vault,
                                      widget.localData!.media,
                                    ),
                              onSaved: () {
                                _documents.invalidate();
                                _attention.invalidate();
                                _today.invalidate();
                                _calendar.invalidate();
                              },
                              onBack: () => c.canPop()
                                  ? c.pop()
                                  : c.go('/work/documents'),
                            )
                          : route.page == 18
                          ? TripView(
                              session: session,
                              initial: s.extra is DraftRecord
                                  ? s.extra as DraftRecord
                                  : null,
                              serverId: s.extra is String
                                  ? s.extra as String
                                  : null,
                              local: widget.localData == null
                                  ? null
                                  : VaultDocumentFormStore(
                                      widget.localData!.vault,
                                      widget.localData!.media,
                                    ),
                              onSaved: () {
                                _documents.invalidate();
                                _attention.invalidate();
                                _today.invalidate();
                                _calendar.invalidate();
                              },
                              onBack: () => c.canPop()
                                  ? c.pop()
                                  : c.go('/work/documents'),
                            )
                          : route.page == 12
                          ? CalendarView(
                              controller: _calendar,
                              onBack: () =>
                                  c.canPop() ? c.pop() : c.go('/work'),
                              onNavigate: (path) => c.push<Object?>(path),
                            )
                          : route.page == 22
                          ? TasksView(
                              controller: _tasks,
                              onBack: () =>
                                  c.canPop() ? c.pop() : c.go('/work'),
                              onNavigate: (path) => c.push<Object?>(path),
                            )
                          : route.page == 5
                          ? TodayView(
                              controller: _today,
                              onNavigate: (path) => c.push<Object?>(path),
                            )
                          : _placeholder(c, route),
                    ),
                ],
              ),
          ],
        ),
      ],
      errorBuilder: (context, state) => Scaffold(
        appBar: AppBar(title: const Text('Страница недоступна')),
        body: _body(context, [
          const Text('Неизвестный или небезопасный маршрут.'),
          AppButton(label: 'На главную', onPressed: () => context.go('/today')),
        ]),
      ),
    );
  }

  Widget _body(BuildContext context, List<Widget> children) => SafeArea(
    child: ListView(
      padding: EdgeInsets.all(MediaQuery.sizeOf(context).width < 360 ? 16 : 20),
      children: [
        for (final child in children)
          Padding(padding: const EdgeInsets.only(bottom: 16), child: child),
      ],
    ),
  );

  Widget _placeholder(BuildContext context, AppRoute route) {
    final root = tabRoots.contains(route.path);
    final entries = sortedRoutes.where(
      (r) =>
          !r.public &&
          r.page != 4 &&
          r.tab == route.tab &&
          !r.path.contains(':') &&
          r.path != route.path &&
          !tabRoots.contains(r.path) &&
          session.user != null &&
          r.allows(session.user!),
    );
    return PopScope(
      canPop: root || route.page == 4 || context.canPop(),
      onPopInvokedWithResult: (didPop, result) {
        if (!didPop && !root && route.page != 4) {
          context.go(route.public ? '/login' : tabRoots[route.tab]);
        }
      },
      child: Scaffold(
        appBar: AppBar(
          title: Text(route.title, maxLines: 3),
          leading: root || route.page == 4
              ? null
              : BackButton(
                  onPressed: () {
                    if (context.canPop()) {
                      context.pop();
                    } else {
                      context.go(route.public ? '/login' : tabRoots[route.tab]);
                    }
                  },
                ),
        ),
        body: _body(context, [
          Text(
            'Основа A06. Страница S${route.page.toString().padLeft(2, '0')} ещё не реализована.',
          ),
          const Text('Данные и действия этой страницы не загружаются.'),
          if (route.page == 4)
            const Text(
              'Требуется смена временного пароля. Защищённые разделы заблокированы до реализации S04.',
            ),
          if (root)
            ...entries.map(
              (r) => ListTile(
                title: Text(r.title),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => context.push(r.path),
              ),
            ),
          if (root || route.page == 4)
            TextButton(
              onPressed: () {
                _logout(context);
              },
              child: const Text('Выйти на этом устройстве'),
            ),
        ]),
      ),
    );
  }

  @override
  void dispose() {
    session.removeListener(_rememberActiveTarget);
    _router.dispose();
    _workHub.dispose();
    _more.dispose();
    _attention.dispose();
    _calendar.dispose();
    _tasks.dispose();
    _today.dispose();
    _notifications.dispose();
    _documents.dispose();
    _documentCreation.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => MaterialApp.router(
    title: 'AS Connect',
    debugShowCheckedModeBanner: false,
    theme: AppTheme.light(),
    darkTheme: AppTheme.dark(),
    themeMode: widget.settings?.theme ?? ThemeMode.system,
    routerConfig: _router,
    // Hide sensitive content without destroying the public registration draft.
    builder: (context, child) => Stack(
      fit: StackFit.expand,
      children: [
        Offstage(
          offstage:
              !session.active ||
              (session.localBlocked && session.remoteReady) ||
              widget.settings?.promptInactive == true,
          child: TickerMode(enabled: session.active, child: child!),
        ),
        if (!session.active)
          const Scaffold(
            body: Center(child: Text('AS Connect · приложение в фоне')),
          ),
        if (session.active && widget.settings?.promptInactive == true)
          const Scaffold(
            body: Center(child: Text('Системная проверка доступа')),
          )
        else if (session.remoteReady &&
            session.localBlocked &&
            widget.settings != null)
          LocalUnlockView(controller: widget.settings!),
      ],
    ),
  );
}
