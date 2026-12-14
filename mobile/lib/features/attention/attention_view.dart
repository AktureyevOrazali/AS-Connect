import 'package:flutter/material.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/theme/app_typography.dart';
import '../../shared/widgets/app_components.dart';
import 'attention_controller.dart';
import 'attention_model.dart';

class AttentionView extends StatefulWidget {
  const AttentionView({
    required this.controller,
    required this.onBack,
    required this.onNavigate,
    super.key,
  });
  final AttentionController controller;
  final VoidCallback onBack;
  final Future<Object?> Function(String) onNavigate;
  @override
  State<AttentionView> createState() => _AttentionViewState();
}

class _AttentionViewState extends State<AttentionView> {
  AttentionController get model => widget.controller;
  late final ScrollController _scroll;
  BuildContext? _sheetContext;
  bool _restoring = false, _scheduled = false;
  @override
  void initState() {
    super.initState();
    _scroll = ScrollController(
      initialScrollOffset: model.scrollOffset,
      keepScrollOffset: false,
    )..addListener(_remember);
    model.addListener(_changed);
    model.activate();
  }

  void _remember() {
    if (!_restoring &&
        model.ready &&
        !model.loading &&
        model.snapshot != null) {
      model.scrollOffset = _scroll.offset;
    }
  }

  void _changed() {
    if (!model.ready && _sheetContext != null) {
      final sheet = _sheetContext!;
      _sheetContext = null;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (sheet.mounted && ModalRoute.of(sheet)?.isCurrent == true) {
          Navigator.of(sheet).pop();
        }
      });
    }
    if (_scheduled || !model.ready || model.loading || model.snapshot == null) {
      return;
    }
    _scheduled = true;
    _restoring = true;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _scheduled = false;
      if (mounted && model.ready && _scroll.hasClients) {
        _scroll.jumpTo(
          model.scrollOffset.clamp(0, _scroll.position.maxScrollExtent),
        );
      }
      _restoring = false;
    });
  }

  Future<void> _filters() async {
    if (!model.ready ||
        model.loading ||
        model.opening ||
        _sheetContext != null) {
      return;
    }
    final scope = model.session.cacheScope;
    final result = await showModalBottomSheet<AttentionFilter>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (context) {
        _sheetContext = context;
        return _AttentionFilters(model.filter);
      },
    );
    _sheetContext = null;
    if (!mounted ||
        !model.ready ||
        model.session.cacheScope != scope ||
        result == null) {
      return;
    }
    model.setFilter(result);
  }

  Widget _badge(BuildContext context, AttentionItem item) {
    final c = AppColors.of(context);
    final colors = item.overdue
        ? c.danger
        : item.dueToday
        ? c.pending
        : c.neutral;
    return Align(
      alignment: AlignmentDirectional.centerStart,
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: colors.background,
          borderRadius: BorderRadius.circular(6),
        ),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
          child: Text(
            item.overdue
                ? 'Просрочено'
                : item.dueToday
                ? 'Сегодня'
                : item.kindLabel,
            style: AppTypography.of(
              context,
            ).status.copyWith(color: colors.foreground),
          ),
        ),
      ),
    );
  }

  Widget _item(BuildContext context, AttentionItem item) {
    final t = AppTypography.of(context);
    final target = item.target(model.session.user!);
    return Material(
      color: Colors.transparent,
      child: InkWell(
        key: ValueKey('attention:${item.id}'),
        onTap: target != null && !model.loading && !model.opening
            ? () => model.open(item, widget.onNavigate)
            : null,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _badge(context, item),
              const SizedBox(height: 8),
              Text(item.title, style: t.itemTitle),
              if (item.detail.isNotEmpty) ...[
                const SizedBox(height: 8),
                Text(item.detail, style: t.secondary),
              ],
              const SizedBox(height: 8),
              Text(item.deadlineLabel, style: t.caption),
              if (target == null) ...[
                const SizedBox(height: 12),
                Text(
                  !item.knownKind
                      ? 'Тип действия пока не поддерживается. Обновите список или обратитесь к администратору.'
                      : 'Переход недоступен: ссылка не поддерживается или недостаточно прав.',
                  style: t.secondary,
                ),
              ] else ...[
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        item.actionLabel?.isNotEmpty == true
                            ? item.actionLabel!
                            : 'Открыть',
                        style: t.button.copyWith(
                          color: AppColors.of(context).brand,
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    const ExcludeSemantics(child: Icon(Icons.chevron_right)),
                  ],
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: model,
    builder: (context, _) {
      final t = AppTypography.of(context);
      final items = model.visible;
      final failure = model.failure;
      return PopScope(
        canPop: Navigator.of(context).canPop(),
        onPopInvokedWithResult: (didPop, _) {
          if (!didPop) widget.onBack();
        },
        child: Scaffold(
          appBar: AppBar(
            title: const Text('Мои действия', maxLines: 3),
            toolbarHeight:
                64 * MediaQuery.textScalerOf(context).scale(1).clamp(1, 3),
            leading: BackButton(onPressed: widget.onBack),
            actions: [
              IconButton(
                tooltip: 'Обновить очередь',
                onPressed: model.ready && !model.loading && !model.opening
                    ? model.load
                    : null,
                icon: const Icon(Icons.refresh),
              ),
            ],
          ),
          bottomNavigationBar: model.ready
              ? SafeArea(
                  top: false,
                  child: Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 20,
                      vertical: 8,
                    ),
                    child: OutlinedButton.icon(
                      key: const ValueKey('attention:filters'),
                      style: OutlinedButton.styleFrom(
                        minimumSize: const Size(48, 50),
                      ),
                      onPressed: !model.loading && !model.opening
                          ? _filters
                          : null,
                      icon: const Icon(Icons.filter_list),
                      label: Text(
                        model.filter.active ? 'Фильтры · применены' : 'Фильтры',
                      ),
                    ),
                  ),
                )
              : null,
          body: SafeArea(
            child: !model.ready
                ? const SizedBox.shrink()
                : ListView(
                    controller: _scroll,
                    padding: EdgeInsets.all(
                      AppSpacing.pageInset(MediaQuery.sizeOf(context).width),
                    ),
                    children: [
                      if (model.notice != null)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 16),
                          child: Semantics(
                            liveRegion: true,
                            child: Text(model.notice!, style: t.secondary),
                          ),
                        ),
                      if (model.loading)
                        const _AttentionSkeleton()
                      else if (failure != null) ...[
                        AppStatePanel(switch (failure.kind) {
                          ApiErrorKind.network ||
                          ApiErrorKind.timeout => ContentState.offline,
                          ApiErrorKind.forbidden =>
                            ContentState.permissionDenied,
                          ApiErrorKind.conflict => ContentState.versionConflict,
                          _ => ContentState.error,
                        }),
                        Text(failure.message, style: t.secondary),
                        TextButton(
                          onPressed: model.load,
                          child: const Text('Повторить загрузку'),
                        ),
                      ] else if (model.snapshot != null) ...[
                        Text('Действий: ${items.length}', style: t.secondary),
                        const SizedBox(height: 16),
                        if (items.isEmpty)
                          AppCard(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                Text(
                                  model.filter.active
                                      ? 'По выбранным фильтрам действий нет'
                                      : 'Сейчас от вас не требуется действий.',
                                  style: t.sectionTitle,
                                ),
                                const SizedBox(height: 12),
                                Text(
                                  'Обновите список, чтобы проверить актуальные действия.',
                                  style: t.secondary,
                                ),
                                if (model.filter.active)
                                  TextButton(
                                    onPressed: () => model.setFilter(
                                      const AttentionFilter(),
                                    ),
                                    child: const Text('Сбросить фильтры'),
                                  ),
                              ],
                            ),
                          ),
                        for (final group in AttentionGroup.values)
                          if (items.any((item) => item.group == group)) ...[
                            Semantics(
                              header: true,
                              child: Text(switch (group) {
                                AttentionGroup.urgent => 'Срочно',
                                AttentionGroup.today => 'Сегодня',
                                AttentionGroup.other => 'Остальные',
                              }, style: t.sectionTitle),
                            ),
                            const SizedBox(height: 12),
                            AppCard(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  for (final (index, item)
                                      in items
                                          .where((item) => item.group == group)
                                          .indexed) ...[
                                    if (index > 0) const Divider(),
                                    _item(context, item),
                                  ],
                                ],
                              ),
                            ),
                            const SizedBox(height: 24),
                          ],
                        const SizedBox(height: 12),
                        Text(
                          'Проверено: ${AttentionTime.instant(model.snapshot!.checkedAt)} · Кызылорда',
                          style: t.caption,
                        ),
                      ],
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
    model.deactivate();
    _scroll.removeListener(_remember);
    _scroll.dispose();
    super.dispose();
  }
}

class _AttentionSkeleton extends StatelessWidget {
  const _AttentionSkeleton();
  @override
  Widget build(BuildContext context) => Semantics(
    key: const ValueKey('attention:loading'),
    label: 'Загрузка очереди действий',
    liveRegion: true,
    child: ExcludeSemantics(
      child: Column(
        children: [
          for (var i = 0; i < 3; i++)
            Padding(
              padding: const EdgeInsets.only(bottom: 16),
              child: AppCard(
                child: Column(
                  children: [
                    for (var j = 0; j < 3; j++)
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 8),
                        child: ColoredBox(
                          color: AppColors.of(context).surfaceSoft,
                          child: const SizedBox(
                            height: 24,
                            width: double.infinity,
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            ),
        ],
      ),
    ),
  );
}

class _AttentionFilters extends StatefulWidget {
  const _AttentionFilters(this.initial);
  final AttentionFilter initial;
  @override
  State<_AttentionFilters> createState() => _AttentionFiltersState();
}

class _AttentionFiltersState extends State<_AttentionFilters> {
  late final TextEditingController _search;
  late String _kind;
  late AttentionDeadline _deadline;
  @override
  void initState() {
    super.initState();
    _search = TextEditingController(text: widget.initial.search);
    _kind = widget.initial.kind;
    _deadline = widget.initial.deadline;
  }

  @override
  Widget build(BuildContext context) => SafeArea(
    child: Padding(
      padding: EdgeInsets.fromLTRB(
        20,
        20,
        20,
        20 + MediaQuery.viewInsetsOf(context).bottom,
      ),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'Фильтры действий',
              style: AppTypography.of(context).sectionTitle,
            ),
            const SizedBox(height: 16),
            TextField(
              controller: _search,
              decoration: const InputDecoration(labelText: 'Поиск по очереди'),
            ),
            const SizedBox(height: 16),
            Text('Раздел', style: AppTypography.of(context).secondary),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final entry in {
                  '': 'Все действия',
                  ...attentionKinds,
                  'unknown': 'Другие типы',
                }.entries)
                  ChoiceChip(
                    label: Text(entry.value),
                    selected: _kind == entry.key,
                    onSelected: (_) => setState(() => _kind = entry.key),
                  ),
              ],
            ),
            const SizedBox(height: 16),
            Text('Срок', style: AppTypography.of(context).secondary),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final entry in const {
                  AttentionDeadline.all: 'Все сроки',
                  AttentionDeadline.overdue: 'Просрочено',
                  AttentionDeadline.today: 'Сегодня',
                  AttentionDeadline.upcoming: 'Позже',
                  AttentionDeadline.none: 'Без срока',
                }.entries)
                  ChoiceChip(
                    label: Text(entry.value),
                    selected: _deadline == entry.key,
                    onSelected: (_) => setState(() => _deadline = entry.key),
                  ),
              ],
            ),
            const SizedBox(height: 24),
            AppButton(
              label: 'Применить',
              onPressed: () => Navigator.of(context).pop(
                AttentionFilter(
                  kind: _kind,
                  search: _search.text.trim(),
                  deadline: _deadline,
                ),
              ),
            ),
            TextButton(
              onPressed: () {
                setState(() {
                  _kind = '';
                  _deadline = AttentionDeadline.all;
                  _search.clear();
                });
              },
              child: const Text('Сбросить фильтры'),
            ),
            TextButton(
              onPressed: () => Navigator.of(context).pop(),
              child: const Text('Отмена'),
            ),
          ],
        ),
      ),
    ),
  );
  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }
}
