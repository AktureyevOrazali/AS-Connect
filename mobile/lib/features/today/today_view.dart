import 'package:flutter/material.dart';
import '../../core/formatting/portal_time.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/theme/app_typography.dart';
import '../../shared/widgets/app_components.dart';
import 'today_controller.dart';

class TodayView extends StatefulWidget {
  const TodayView({
    required this.controller,
    required this.onNavigate,
    super.key,
  });
  final TodayController controller;
  final Future<Object?> Function(String) onNavigate;
  @override
  State<TodayView> createState() => _TodayViewState();
}

class _TodayViewState extends State<TodayView> {
  TodayController get model => widget.controller;
  late final ScrollController _scroll;
  bool _scheduled = false, _restoring = false;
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
    if (!_restoring && model.ready && !model.busy) {
      model.scrollOffset = _scroll.offset;
    }
  }

  void _changed() {
    if (_scheduled || !model.ready || model.busy) return;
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

  Widget _link(String label, String path, {bool onDark = false}) => TextButton(
    key: ValueKey('today:$path'),
    onPressed: model.opening ? null : () => model.open(path, widget.onNavigate),
    style: onDark
        ? TextButton.styleFrom(
            foregroundColor: AppColors.onAttention,
            disabledForegroundColor: AppColors.onAttention.withValues(
              alpha: .6,
            ),
          )
        : null,
    child: Text(label),
  );
  Widget _error<T>(
    TodaySection<T> section,
    Future<void> Function() retry, {
    bool dark = false,
  }) {
    final t = AppTypography.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Semantics(
          liveRegion: true,
          child: Text(
            section.failure!.message,
            style: t.secondary.copyWith(
              color: dark
                  ? AppColors.onAttention
                  : AppColors.of(context).textSecondary,
            ),
          ),
        ),
        TextButton(
          onPressed: model.opening ? null : retry,
          style: dark
              ? TextButton.styleFrom(foregroundColor: AppColors.onAttention)
              : null,
          child: const Text('Повторить загрузку'),
        ),
      ],
    );
  }

  Widget _attention(BuildContext context) {
    final t = AppTypography.of(context), section = model.attention;
    return AppCard(
      attention: true,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            'Важные действия',
            style: t.sectionTitle.copyWith(color: AppColors.onAttention),
          ),
          const SizedBox(height: 12),
          if (section.loading)
            const _TodaySkeleton(dark: true)
          else if (section.failure != null)
            _error(section, model.loadAttention, dark: true)
          else if (section.value != null) ...[
            Text(
              section.value!.items.isEmpty
                  ? 'В очереди нет действий'
                  : 'Действий: ${section.value!.items.length}',
              style: t.sectionTitle.copyWith(color: AppColors.onAttention),
            ),
            const SizedBox(height: 8),
            Text(
              'По документам: ${model.documentActions} · По задачам: ${model.taskActions}',
              style: t.secondary.copyWith(color: AppColors.onAttention),
            ),
            const SizedBox(height: 8),
            Text(
              'Проверено: ${PortalTime.instant(section.value!.checkedAt)} · Кызылорда',
              style: t.caption.copyWith(color: AppColors.onAttention),
            ),
          ],
          _link('Открыть мои действия', '/attention', onDark: true),
        ],
      ),
    );
  }

  Widget _quick(BuildContext context) {
    final t = AppTypography.of(context);
    Widget action(
      String title,
      String hint,
      IconData icon, {
      VoidCallback? onPressed,
    }) => AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const SizedBox(height: 4),
          Icon(icon),
          const SizedBox(height: 8),
          TextButton(onPressed: onPressed, child: Text(title)),
          Text(hint, style: t.caption),
        ],
      ),
    );
    final document = action(
      'Создать документ',
      'Выберите тип будущего документа.',
      Icons.note_add_outlined,
      onPressed: model.ready && !model.busy && !model.opening
          ? () => model.open('/work/documents/new', widget.onNavigate)
          : null,
    );
    final expense = action(
      'Добавить расход',
      'Выбор аванса и добавление расхода пока недоступны.',
      Icons.receipt_long_outlined,
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('Быстрые операции', style: t.sectionTitle),
        const SizedBox(height: 12),
        if (!model.canReadDocuments)
          Text(
            'Операции с документами недоступны для текущих прав.',
            style: t.secondary,
          )
        else
          LayoutBuilder(
            builder: (context, constraints) =>
                constraints.maxWidth >= 320 &&
                    MediaQuery.textScalerOf(context).scale(1) <= 1.3
                ? Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(child: document),
                      const SizedBox(width: 12),
                      Expanded(child: expense),
                    ],
                  )
                : Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [document, const SizedBox(height: 12), expense],
                  ),
          ),
      ],
    );
  }

  Widget _tasks(BuildContext context) {
    final t = AppTypography.of(context), section = model.tasks;
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('Мои задачи', style: t.sectionTitle),
          const SizedBox(height: 12),
          if (section.loading)
            const _TodaySkeleton()
          else if (section.failure != null)
            _error(section, model.loadTasks)
          else if (section.value != null) ...[
            Text(
              'Выполнено ${model.completed} из ${section.value!.length}',
              style: t.secondary,
            ),
            const SizedBox(height: 8),
            LinearProgressIndicator(
              value: section.value!.isEmpty
                  ? 0
                  : model.completed / section.value!.length,
              minHeight: 3,
              semanticsLabel:
                  'Выполнено ${model.completed} из ${section.value!.length} личных задач',
            ),
            const SizedBox(height: 16),
            if (model.previewTasks.isEmpty)
              Text(
                section.value!.isEmpty
                    ? 'Личных задач пока нет.'
                    : 'Все задачи из списка выполнены.',
                style: t.secondary,
              ),
            for (final (index, task) in model.previewTasks.indexed) ...[
              if (index > 0) const Divider(),
              AppRow(
                key: ValueKey('today-task:${task.id}'),
                title: task.title,
                subtitle:
                    '${task.status} · ${task.dueDay == null ? 'Без срока' : 'Срок: ${PortalTime.day(task.dueDay!)}'}${task.overdue(model.today) ? ' · Просрочено' : ''}',
              ),
            ],
            if (model.previewTasks.isNotEmpty)
              Text(
                'Карточка отдельной задачи пока недоступна. Работа со статусами доступна в списке задач.',
                style: t.caption,
              ),
          ],
          _link('Открыть список задач', '/work/tasks'),
        ],
      ),
    );
  }

  Widget _day(BuildContext context) {
    final t = AppTypography.of(context),
        section = model.calendar,
        day = model.day;
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('Мой день', style: t.sectionTitle),
          const SizedBox(height: 12),
          if (!model.hasPerson)
            Text(
              'Личный календарь недоступен: учётная запись не связана с карточкой сотрудника.',
              style: t.secondary,
            )
          else if (section.loading)
            const _TodaySkeleton()
          else if (section.failure != null)
            _error(section, model.loadCalendar)
          else if (section.value != null) ...[
            if (!section.value!.linked)
              Text(
                'Карточка сотрудника не найдена. Обратитесь к администратору для проверки привязки.',
                style: t.secondary,
              )
            else if (day != null) ...[
              Text(day.scheduleLabel, style: t.itemTitle),
              if (day.plan?.working == true)
                Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: Text(
                    'Обед: ${day.plan!.lunchStart}–${day.plan!.lunchEnd}',
                    style: t.secondary,
                  ),
                ),
              if (day.absence != null)
                Padding(
                  padding: const EdgeInsets.only(top: 12),
                  child: Text(
                    'Отсутствие по данным сервера: ${day.absence}',
                    style: t.secondary,
                  ),
                ),
              const SizedBox(height: 12),
              Text(
                'Задач со сроком сегодня: ${day.tasks.length}',
                style: t.secondary,
              ),
            ] else
              Text(
                'Данные на текущий день не получены. Обновите календарь.',
                style: t.secondary,
              ),
          ],
          _link('Открыть календарь', '/calendar'),
          if (!model.hasPerson || section.value?.linked == false)
            _link('Проверить профиль', '/profile'),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: model,
    builder: (context, _) {
      final t = AppTypography.of(context),
          large = MediaQuery.textScalerOf(context).scale(1) > 1.3;
      return Scaffold(
        appBar: AppBar(
          automaticallyImplyLeading: false,
          leading: const Padding(
            padding: EdgeInsets.all(8),
            child: BrandMark(),
          ),
          title: const Text('Сегодня', maxLines: 3),
          toolbarHeight:
              64 * MediaQuery.textScalerOf(context).scale(1).clamp(1, 3),
          actions: [
            if (!large)
              IconButton(
                tooltip: 'Обновить сегодня',
                onPressed: model.ready && !model.busy && !model.opening
                    ? model.refresh
                    : null,
                icon: const Icon(Icons.refresh),
              ),
            IconButton(
              key: const ValueKey('today:/profile'),
              tooltip: 'Мой профиль',
              onPressed: model.ready && !model.opening
                  ? () => model.open('/profile', widget.onNavigate)
                  : null,
              icon: const Icon(Icons.person_outline),
            ),
          ],
        ),
        body: SafeArea(
          child: !model.ready
              ? (!model.allowed && model.session.authorized
                    ? const AppStatePanel(ContentState.permissionDenied)
                    : const SizedBox.shrink())
              : RefreshIndicator(
                  onRefresh: model.refresh,
                  child: ListView(
                    controller: _scroll,
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: EdgeInsets.all(
                      AppSpacing.pageInset(MediaQuery.sizeOf(context).width),
                    ),
                    children: [
                      if (large)
                        Align(
                          alignment: AlignmentDirectional.centerStart,
                          child: TextButton.icon(
                            onPressed: !model.busy && !model.opening
                                ? model.refresh
                                : null,
                            icon: const Icon(Icons.refresh),
                            label: const Text('Обновить'),
                          ),
                        ),
                      Text(
                        '${PortalTime.day(model.today)} · Кызылорда',
                        style: t.caption,
                      ),
                      const SizedBox(height: 8),
                      Text(model.name, style: t.sectionTitle),
                      const SizedBox(height: 24),
                      _attention(context),
                      const SizedBox(height: 24),
                      _quick(context),
                      const SizedBox(height: 24),
                      _tasks(context),
                      const SizedBox(height: 24),
                      _day(context),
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

class _TodaySkeleton extends StatelessWidget {
  const _TodaySkeleton({this.dark = false});
  final bool dark;
  @override
  Widget build(BuildContext context) => Semantics(
    label: 'Загрузка раздела',
    liveRegion: true,
    child: ExcludeSemantics(
      child: Column(
        children: [
          for (var i = 0; i < 3; i++)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: ColoredBox(
                color: dark
                    ? AppColors.onAttention.withValues(alpha: .2)
                    : AppColors.of(context).surfaceSoft,
                child: const SizedBox(height: 20, width: double.infinity),
              ),
            ),
        ],
      ),
    ),
  );
}
