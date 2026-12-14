import 'package:flutter/material.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/theme/app_typography.dart';
import '../../shared/widgets/app_components.dart';
import 'documents_controller.dart';
import 'documents_model.dart';

class DocumentsView extends StatefulWidget {
  const DocumentsView({
    required this.controller,
    required this.onBack,
    this.onCreate,
    this.onEditLetter,
    this.onEditAdvance,
    this.onEditLeave,
    this.onEditTrip,
    super.key,
  });
  final DocumentsController controller;
  final VoidCallback onBack;
  final VoidCallback? onCreate;
  final ValueChanged<String>? onEditLetter;
  final ValueChanged<String>? onEditAdvance;
  final ValueChanged<String>? onEditLeave;
  final ValueChanged<String>? onEditTrip;
  @override
  State<DocumentsView> createState() => _DocumentsViewState();
}

class _DocumentsViewState extends State<DocumentsView> {
  DocumentsController get model => widget.controller;
  late final ScrollController _scroll;
  BuildContext? _sheetContext;
  String? _sheetScope;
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
    if (!_restoring && model.ready && !model.busy && model.items != null) {
      model.scrollOffset = _scroll.offset;
    }
  }

  void _changed() {
    if (_sheetContext != null &&
        (!model.ready || _sheetScope != model.session.cacheScope)) {
      final sheet = _sheetContext!;
      _sheetContext = null;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (sheet.mounted && ModalRoute.of(sheet)?.isCurrent == true) {
          Navigator.of(sheet).pop();
        }
      });
    }
    if (_scheduled || !model.ready || model.busy || model.items == null) return;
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

  Future<void> _edit(bool searchOnly) async {
    if (!model.ready || model.busy || _sheetContext != null) return;
    final scope = model.session.cacheScope;
    _sheetScope = scope;
    final result =
        await showModalBottomSheet<
          ({DocumentFilter filter, DocumentScope scope, String search})
        >(
          context: context,
          isScrollControlled: true,
          useSafeArea: true,
          builder: (context) {
            _sheetContext = context;
            return _DocumentOptions(model: model, searchOnly: searchOnly);
          },
        );
    _sheetContext = null;
    if (!mounted ||
        !model.ready ||
        scope != model.session.cacheScope ||
        result == null) {
      return;
    }
    if (searchOnly) {
      model.setSearch(result.search);
    } else {
      model.setScope(result.scope);
      await model.setFilter(result.filter);
    }
  }

  Widget _row(RegisterDocument doc) {
    final t = AppTypography.of(context), c = AppColors.of(context);
    final colors = !doc.knownStatus
        ? c.neutral
        : doc.refused || doc.returned
        ? c.danger
        : doc.complete
        ? c.success
        : doc.pending || doc.status == 'Подготовка приказа'
        ? c.pending
        : c.neutral;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: DecoratedBox(
              decoration: BoxDecoration(
                color: colors.background,
                borderRadius: BorderRadius.circular(6),
              ),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
                child: Text(
                  doc.statusLabel,
                  style: t.status.copyWith(color: colors.foreground),
                ),
              ),
            ),
          ),
          const SizedBox(height: 8),
          Text(doc.title, style: t.itemTitle),
          const SizedBox(height: 8),
          Text(
            '${doc.typeLabel}${doc.number?.isNotEmpty == true ? ' · №${doc.number}' : ''}',
            style: t.secondary,
          ),
          const SizedBox(height: 8),
          Text('Автор: ${doc.authorName}', style: t.secondary),
          const SizedBox(height: 8),
          Text(doc.dateLabel, style: t.caption),
          if (doc.amountLabel != null) ...[
            const SizedBox(height: 8),
            Text(doc.amountLabel!, style: t.itemTitle),
          ],
          if (doc.progressLabel != null) ...[
            const SizedBox(height: 8),
            Text(doc.progressLabel!, style: t.secondary),
          ],
          if (doc.signable) ...[
            const SizedBox(height: 8),
            Text(
              doc.actingFor == null
                  ? 'Требуется ваша подпись'
                  : 'Подпись по замещению: ${doc.actingFor}',
              style: t.secondary,
            ),
          ],
          if (widget.onEditLetter != null &&
              doc.type == 'LETTER' &&
              doc.authorId == model.session.user?.id &&
              {'Создано', 'Черновик', 'Отклонено'}.contains(doc.status))
            TextButton(
              onPressed: model.busy ? null : () => widget.onEditLetter!(doc.id),
              child: Text(
                doc.returned ? 'Исправить письмо' : 'Редактировать письмо',
              ),
            ),
          if (widget.onEditAdvance != null &&
              doc.type == 'ADVANCE' &&
              doc.authorId == model.session.user?.id &&
              {'Создано', 'Черновик', 'Отклонено'}.contains(doc.status))
            TextButton(
              onPressed: model.busy
                  ? null
                  : () => widget.onEditAdvance!(doc.id),
              child: Text(
                doc.returned
                    ? 'Исправить заявку на аванс'
                    : 'Редактировать заявку на аванс',
              ),
            ),
          if (widget.onEditLeave != null &&
              doc.type == 'LEAVE' &&
              doc.authorId == model.session.user?.id &&
              {'Создано', 'Черновик', 'Отклонено'}.contains(doc.status))
            TextButton(
              onPressed: model.busy ? null : () => widget.onEditLeave!(doc.id),
              child: Text(
                doc.returned
                    ? 'Исправить заявление'
                    : 'Редактировать заявление',
              ),
            ),
          if (widget.onEditTrip != null &&
              doc.type == 'TRIP' &&
              doc.authorId == model.session.user?.id &&
              {'Создано', 'Черновик', 'Отклонено'}.contains(doc.status))
            TextButton(
              onPressed: model.busy ? null : () => widget.onEditTrip!(doc.id),
              child: Text(
                doc.returned
                    ? 'Исправить командировку'
                    : 'Редактировать командировку',
              ),
            ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: model,
    builder: (context, _) {
      final t = AppTypography.of(context),
          failure = model.failure,
          rows = model.ready ? model.visible : const <RegisterDocument>[];
      return PopScope(
        canPop: Navigator.of(context).canPop(),
        onPopInvokedWithResult: (didPop, _) {
          if (!didPop) widget.onBack();
        },
        child: Scaffold(
          appBar: AppBar(
            title: const Text('Документы', maxLines: 3),
            toolbarHeight:
                64 * MediaQuery.textScalerOf(context).scale(1).clamp(1, 3),
            leading: BackButton(onPressed: widget.onBack),
            actions: [
              IconButton(
                tooltip: 'Обновить документы',
                onPressed: model.ready && !model.busy ? model.load : null,
                icon: const Icon(Icons.refresh),
              ),
            ],
          ),
          body: SafeArea(
            top: false,
            child: !model.ready
                ? const SingleChildScrollView(
                    padding: EdgeInsets.all(20),
                    child: AppStatePanel(ContentState.permissionDenied),
                  )
                : RefreshIndicator(
                    onRefresh: model.load,
                    child: ListView(
                      controller: _scroll,
                      physics: const AlwaysScrollableScrollPhysics(),
                      padding: EdgeInsets.all(
                        AppSpacing.pageInset(MediaQuery.sizeOf(context).width),
                      ),
                      children: [
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: [
                            for (final scope in [
                              DocumentScope.mine,
                              DocumentScope.queue,
                              DocumentScope.drafts,
                            ])
                              TextButton(
                                key: ValueKey('scope:${scope.name}'),
                                onPressed: !model.busy
                                    ? () => model.setScope(scope)
                                    : null,
                                child: Semantics(
                                  selected: scope == model.scope,
                                  child: Text(
                                    documentScopes[scope]!,
                                    style: t.button.copyWith(
                                      color: scope == model.scope
                                          ? AppColors.of(context).brand
                                          : AppColors.of(context).textSecondary,
                                    ),
                                  ),
                                ),
                              ),
                          ],
                        ),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: [
                            TextButton.icon(
                              onPressed: !model.busy ? widget.onCreate : null,
                              icon: const Icon(Icons.note_add_outlined),
                              label: const Text('Создать документ'),
                            ),
                            TextButton.icon(
                              onPressed: !model.busy
                                  ? () => _edit(false)
                                  : null,
                              icon: const Icon(Icons.tune),
                              label: Text(
                                model.filter.active
                                    ? 'Фильтры применены'
                                    : 'Фильтры',
                              ),
                            ),
                            TextButton.icon(
                              onPressed: !model.busy ? () => _edit(true) : null,
                              icon: const Icon(Icons.search),
                              label: const Text('Поиск'),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        Text(
                          '${documentScopes[model.scope]} · поиск только по загруженным документам',
                          style: t.caption,
                        ),
                        if (model.search.isNotEmpty) ...[
                          const SizedBox(height: 8),
                          Text('Поиск: ${model.search}', style: t.secondary),
                        ],
                        if (model.filter.active) ...[
                          const SizedBox(height: 8),
                          Text(
                            [
                              if (model.filter.type.isNotEmpty)
                                documentTypes[model.filter.type]!,
                              if (model.filter.status.isNotEmpty)
                                model.filter.status,
                            ].join(' · '),
                            style: t.secondary,
                          ),
                        ],
                        const SizedBox(height: 16),
                        Text(
                          'Карточки документов пока недоступны в приложении. Список можно просматривать и обновлять.',
                          style: t.secondary,
                        ),
                        if (model.notice != null) ...[
                          const SizedBox(height: 16),
                          Semantics(
                            liveRegion: true,
                            child: Text(model.notice!, style: t.secondary),
                          ),
                        ],
                        const SizedBox(height: 16),
                        if (model.loading)
                          const _DocumentsSkeleton()
                        else if (failure != null) ...[
                          AppStatePanel(switch (failure.kind) {
                            ApiErrorKind.network ||
                            ApiErrorKind.timeout => ContentState.offline,
                            ApiErrorKind.forbidden =>
                              ContentState.permissionDenied,
                            ApiErrorKind.conflict =>
                              ContentState.versionConflict,
                            _ => ContentState.error,
                          }),
                          Text(failure.message, style: t.secondary),
                          TextButton(
                            onPressed: model.load,
                            child: const Text('Повторить загрузку'),
                          ),
                        ] else if (model.items != null) ...[
                          Text('Показано: ${rows.length}', style: t.secondary),
                          const SizedBox(height: 12),
                          if (rows.isEmpty)
                            AppCard(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  Text(
                                    model.filter.active ||
                                            model.search.isNotEmpty
                                        ? 'По выбранным условиям документов нет'
                                        : switch (model.scope) {
                                            DocumentScope.mine =>
                                              'Ваших документов пока нет',
                                            DocumentScope.queue =>
                                              'Документов на подпись нет',
                                            DocumentScope.drafts =>
                                              'Черновиков и возвратов нет',
                                            DocumentScope.all =>
                                              'Доступных документов пока нет',
                                          },
                                    style: t.sectionTitle,
                                  ),
                                  const SizedBox(height: 12),
                                  Text(
                                    'Обновите список или измените условия.',
                                    style: t.secondary,
                                  ),
                                  TextButton(
                                    onPressed: model.reset,
                                    child: const Text('Сбросить условия'),
                                  ),
                                ],
                              ),
                            )
                          else
                            AppCard(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  for (final (index, doc) in rows.indexed) ...[
                                    if (index > 0) const Divider(),
                                    _row(doc),
                                  ],
                                ],
                              ),
                            ),
                        ],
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
    model.removeListener(_changed);
    model.deactivate();
    _scroll.dispose();
    super.dispose();
  }
}

class _DocumentsSkeleton extends StatelessWidget {
  const _DocumentsSkeleton();
  @override
  Widget build(BuildContext context) => Semantics(
    label: 'Загружаем документы',
    child: ExcludeSemantics(
      child: AppCard(
        child: Column(
          children: [
            for (var i = 0; i < 3; i++)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 16),
                child: Container(
                  height: 96,
                  decoration: BoxDecoration(
                    color: AppColors.of(context).surfaceSoft,
                    borderRadius: BorderRadius.circular(10),
                  ),
                ),
              ),
          ],
        ),
      ),
    ),
  );
}

class _DocumentOptions extends StatefulWidget {
  const _DocumentOptions({required this.model, required this.searchOnly});
  final DocumentsController model;
  final bool searchOnly;
  @override
  State<_DocumentOptions> createState() => _DocumentOptionsState();
}

class _DocumentOptionsState extends State<_DocumentOptions> {
  late final TextEditingController _search;
  late String _type, _status;
  late DocumentScope _scope;
  @override
  void initState() {
    super.initState();
    _search = TextEditingController(text: widget.model.search);
    _type = widget.model.filter.type;
    _status = widget.model.filter.status;
    _scope = widget.model.scope;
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
              widget.searchOnly ? 'Поиск документов' : 'Фильтры документов',
              style: AppTypography.of(context).sectionTitle,
            ),
            const SizedBox(height: 16),
            if (widget.searchOnly) ...[
              const Text(
                'Поиск по названию, номеру и автору только среди загруженных документов.',
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _search,
                decoration: const InputDecoration(
                  labelText: 'Название, номер или автор',
                ),
              ),
            ] else ...[
              Text(
                'Набор документов',
                style: AppTypography.of(context).secondary,
              ),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final entry in documentScopes.entries)
                    ChoiceChip(
                      label: Text(entry.value),
                      selected: _scope == entry.key,
                      onSelected: (_) => setState(() => _scope = entry.key),
                    ),
                ],
              ),
              const SizedBox(height: 16),
              Text(
                'Тип · фильтр сервера',
                style: AppTypography.of(context).secondary,
              ),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final entry in {
                    '': 'Все типы',
                    ...documentTypes,
                  }.entries)
                    ChoiceChip(
                      label: Text(entry.value),
                      selected: _type == entry.key,
                      onSelected: (_) => setState(() => _type = entry.key),
                    ),
                ],
              ),
              const SizedBox(height: 16),
              Text(
                'Статус · точное значение сервера',
                style: AppTypography.of(context).secondary,
              ),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final status in {
                    '',
                    ...documentStatuses,
                    ...?widget.model.items?.map((d) => d.status),
                    _status,
                  })
                    ChoiceChip(
                      label: Text(status.isEmpty ? 'Все статусы' : status),
                      selected: _status == status,
                      onSelected: (_) => setState(() => _status = status),
                    ),
                ],
              ),
            ],
            const SizedBox(height: 24),
            AppButton(
              label: widget.searchOnly ? 'Найти' : 'Применить',
              onPressed: () => Navigator.of(context).pop((
                filter: DocumentFilter(type: _type, status: _status),
                scope: _scope,
                search: _search.text,
              )),
            ),
            TextButton(
              onPressed: () => setState(() {
                _type = '';
                _status = '';
                _scope = DocumentScope.mine;
                _search.clear();
              }),
              child: const Text('Очистить условия'),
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
