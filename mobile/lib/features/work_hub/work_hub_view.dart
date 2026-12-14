import 'package:flutter/material.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/theme/app_typography.dart';
import '../../shared/widgets/app_components.dart';
import 'work_hub_controller.dart';

class WorkHubView extends StatefulWidget {
  const WorkHubView({
    required this.controller,
    required this.onNavigate,
    required this.onHome,
    super.key,
  });
  final WorkHubController controller;
  final Future<void> Function(String) onNavigate;
  final VoidCallback onHome;
  @override
  State<WorkHubView> createState() => _WorkHubViewState();
}

class _WorkHubViewState extends State<WorkHubView> {
  late final ScrollController _scroll;
  bool _restorePending = false, _restoreScheduled = false;
  WorkHubController get model => widget.controller;
  @override
  void initState() {
    super.initState();
    _scroll = ScrollController(
      initialScrollOffset: model.scrollOffset,
      keepScrollOffset: false,
    );
    _scroll.addListener(_rememberScroll);
    model.session.addListener(_sessionChanged);
  }

  void _sessionChanged() {
    if (!model.session.authorized) {
      _restorePending = true;
    } else if (_restorePending && !_restoreScheduled) {
      _restoreScheduled = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        _restoreScheduled = false;
        if (!mounted || !model.session.authorized || !_scroll.hasClients) {
          return;
        }
        final saved = model.scrollOffset;
        _restorePending = false;
        _scroll.jumpTo(saved.clamp(0, _scroll.position.maxScrollExtent));
      });
    }
  }

  void _rememberScroll() {
    if (!_restorePending &&
        model.session.authorized &&
        model.entries.isNotEmpty) {
      model.scrollOffset = _scroll.offset;
    }
  }

  Widget _row(WorkEntry entry, {bool primary = false}) {
    final c = AppColors.of(context);
    final t = AppTypography.of(context);
    return Semantics(
      button: true,
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          key: ValueKey('work:${entry.path}'),
          onTap: model.opening
              ? null
              : () => model.open(entry.path, widget.onNavigate),
          borderRadius: BorderRadius.circular(AppSpacing.buttonRadius),
          child: ConstrainedBox(
            constraints: const BoxConstraints(
              minHeight: AppSpacing.touchTarget,
            ),
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 12),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.center,
                children: [
                  if (primary) ...[
                    Icon(
                      entry.path.endsWith('/documents')
                          ? Icons.description_outlined
                          : Icons.task_alt,
                      color: c.brand,
                    ),
                    const SizedBox(width: 12),
                  ],
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Text(
                          entry.title,
                          style: primary ? t.sectionTitle : t.itemTitle,
                        ),
                        const SizedBox(height: 4),
                        Text(
                          entry.description,
                          style: t.secondary.copyWith(color: c.textSecondary),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  ExcludeSemantics(
                    child: Icon(Icons.chevron_right, color: c.textSecondary),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _group(
    String title,
    List<WorkEntry> entries, {
    bool primary = false,
  }) => Padding(
    padding: const EdgeInsets.only(bottom: 24),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (title.isNotEmpty) ...[
          Semantics(
            header: true,
            child: Text(title, style: AppTypography.of(context).sectionTitle),
          ),
          const SizedBox(height: 12),
        ],
        AppCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              for (var i = 0; i < entries.length; i++) ...[
                if (i > 0) const Divider(),
                _row(entries[i], primary: primary),
              ],
            ],
          ),
        ),
      ],
    ),
  );

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: model,
    builder: (context, _) => PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop && model.session.authorized) widget.onHome();
      },
      child: Scaffold(
        appBar: AppBar(
          automaticallyImplyLeading: false,
          title: const Text('Работа'),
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
              if (model.entries.isEmpty)
                AppCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        'Нет доступных разделов',
                        style: AppTypography.of(context).sectionTitle,
                      ),
                      const SizedBox(height: 12),
                      const Text(
                        'Доступ определяется правами аккаунта. Обновите проверку сеанса или обратитесь к администратору.',
                      ),
                      TextButton(
                        onPressed: model.session.revalidate,
                        child: const Text('Проверить доступ'),
                      ),
                    ],
                  ),
                )
              else ...[
                if (model.primary.isNotEmpty)
                  _group('', model.primary, primary: true),
                for (final group in model.groups)
                  _group(group.title, group.entries),
                if (model.recent.isNotEmpty)
                  _group('Недавно открывали', model.recent),
              ],
            ],
          ),
        ),
      ),
    ),
  );

  @override
  void dispose() {
    model.session.removeListener(_sessionChanged);
    _scroll.removeListener(_rememberScroll);
    _scroll.dispose();
    super.dispose();
  }
}
