import 'package:flutter/material.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/theme/app_typography.dart';
import '../../shared/widgets/app_components.dart';
import 'more_controller.dart';

class MoreView extends StatefulWidget {
  const MoreView({
    required this.controller,
    required this.onNavigate,
    required this.onLogout,
    required this.onHome,
    super.key,
  });
  final MoreController controller;
  final Future<void> Function(String) onNavigate;
  final Future<void> Function() onLogout;
  final VoidCallback onHome;
  @override
  State<MoreView> createState() => _MoreViewState();
}

class _MoreViewState extends State<MoreView> {
  MoreController get model => widget.controller;
  late final ScrollController _scroll;
  bool _loggingOut = false, _restorePending = false, _restoreScheduled = false;
  @override
  void initState() {
    super.initState();
    _scroll = ScrollController(
      initialScrollOffset: model.scrollOffset,
      keepScrollOffset: false,
    )..addListener(_remember);
    model.session.addListener(_sessionChanged);
    model.activate();
  }

  void _remember() {
    if (!_restorePending && model.ready) model.scrollOffset = _scroll.offset;
  }

  void _sessionChanged() {
    if (!model.ready) {
      _restorePending = true;
    } else if (_restorePending && !_restoreScheduled) {
      _restoreScheduled = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        _restoreScheduled = false;
        if (!mounted || !model.ready || !_scroll.hasClients) return;
        final saved = model.scrollOffset;
        _restorePending = false;
        _scroll.jumpTo(saved.clamp(0, _scroll.position.maxScrollExtent));
      });
    }
  }

  Future<void> _logout() async {
    if (_loggingOut || model.opening) return;
    setState(() => _loggingOut = true);
    try {
      await widget.onLogout();
    } finally {
      if (mounted) setState(() => _loggingOut = false);
    }
  }

  Widget _row(
    String label, {
    required String keyValue,
    VoidCallback? onTap,
    IconData? icon,
    String? subtitle,
  }) {
    final t = AppTypography.of(context);
    return Material(
      color: Colors.transparent,
      child: InkWell(
        key: ValueKey(keyValue),
        onTap: onTap,
        borderRadius: BorderRadius.circular(AppSpacing.buttonRadius),
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 48),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 12),
            child: Row(
              children: [
                if (icon != null) ...[
                  ExcludeSemantics(child: Icon(icon)),
                  const SizedBox(width: 12),
                ],
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(label, style: t.itemTitle),
                      if (subtitle != null) ...[
                        const SizedBox(height: 4),
                        Text(
                          subtitle,
                          style: t.secondary.copyWith(
                            color: AppColors.of(context).textSecondary,
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                const ExcludeSemantics(child: Icon(Icons.chevron_right)),
              ],
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: model,
    builder: (context, _) {
      final enabled = model.ready && !model.opening && !_loggingOut;
      final t = AppTypography.of(context);
      return PopScope(
        canPop: false,
        onPopInvokedWithResult: (didPop, _) {
          if (!didPop && model.ready && !_loggingOut) widget.onHome();
        },
        child: Scaffold(
          appBar: AppBar(
            automaticallyImplyLeading: false,
            title: const Text('Ещё'),
            toolbarHeight:
                64 * MediaQuery.textScalerOf(context).scale(1).clamp(1, 3),
          ),
          body: SafeArea(
            child: ListView(
              controller: _scroll,
              padding: EdgeInsets.all(
                AppSpacing.pageInset(MediaQuery.sizeOf(context).width),
              ),
              children: [
                AppCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      _row(
                        model.name,
                        keyValue: 'more:/profile',
                        icon: Icons.person_outline,
                        subtitle: model.role,
                        onTap: enabled
                            ? () => model.open('/profile', widget.onNavigate)
                            : null,
                      ),
                      if (model.loading) ...[
                        const SizedBox(height: 8),
                        Semantics(
                          label: 'Загрузка должности',
                          liveRegion: true,
                          child: ExcludeSemantics(
                            child: DecoratedBox(
                              decoration: BoxDecoration(
                                color: AppColors.of(context).surfaceSoft,
                                borderRadius: BorderRadius.circular(4),
                              ),
                              child: const SizedBox(height: 16),
                            ),
                          ),
                        ),
                      ] else if (model.profileFailure != null) ...[
                        Semantics(
                          liveRegion: true,
                          child: Text(
                            'Должность не загрузилась. ${model.profileFailure!.message}',
                            style: t.secondary,
                          ),
                        ),
                        TextButton(
                          onPressed: enabled ? model.loadPosition : null,
                          child: const Text('Повторить загрузку'),
                        ),
                      ] else if (model.position != null)
                        Text(
                          model.position!,
                          style: t.secondary.copyWith(
                            color: AppColors.of(context).textSecondary,
                          ),
                        ),
                    ],
                  ),
                ),
                const SizedBox(height: 24),
                for (final group in model.groups) ...[
                  Semantics(
                    header: true,
                    child: Text(group.title, style: t.sectionTitle),
                  ),
                  const SizedBox(height: 12),
                  AppCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        for (var i = 0; i < group.entries.length; i++) ...[
                          if (i > 0) const Divider(),
                          _row(
                            group.entries[i].title,
                            keyValue: 'more:${group.entries[i].path}',
                            onTap: enabled
                                ? () => model.open(
                                    group.entries[i].path,
                                    widget.onNavigate,
                                  )
                                : null,
                          ),
                        ],
                      ],
                    ),
                  ),
                  const SizedBox(height: 24),
                ],
                AppCard(
                  child: TextButton.icon(
                    key: const ValueKey('more:logout'),
                    onPressed: enabled ? _logout : null,
                    icon: const Icon(Icons.logout),
                    label: Text(
                      _loggingOut ? 'Выходим…' : 'Выйти на этом устройстве',
                    ),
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
    model.session.removeListener(_sessionChanged);
    _scroll.removeListener(_remember);
    _scroll.dispose();
    super.dispose();
  }
}
