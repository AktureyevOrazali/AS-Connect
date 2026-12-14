import 'package:flutter/material.dart';
import '../../core/formatting/portal_time.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/theme/app_typography.dart';
import '../../shared/widgets/app_components.dart';
import 'tasks_controller.dart';
import 'tasks_model.dart';

class TasksView extends StatefulWidget {
  const TasksView({
    required this.controller,
    required this.onBack,
    required this.onNavigate,
    super.key,
  });
  final TasksController controller;
  final VoidCallback onBack;
  final Future<Object?> Function(String) onNavigate;
  @override
  State<TasksView> createState() => _TasksViewState();
}

class _TasksViewState extends State<TasksView> {
  TasksController get model => widget.controller;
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
    if (!_restoring && model.ready && !model.loading && model.tasks != null) {
      model.scrollOffset = _scroll.offset;
    }
  }

  void _changed() {
    if (_scheduled || !model.ready || model.loading || model.tasks == null) {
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

  Widget _row(BuildContext context, MineTask task) {
    final t = AppTypography.of(context), c = AppColors.of(context);
    final enabled = !model.busy && !model.opening && !model.loading;
    final uncertain = model.uncertain.containsKey(task.id),
        sending = model.mutationId == task.id;
    final statusColors = task.done
        ? c.success
        : task.status == 'Назначено'
        ? c.pending
        : c.neutral;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Semantics(
                label: task.done
                    ? 'Выполнено: ${task.title}'
                    : 'Завершить задачу: ${task.title}',
                child: Checkbox(
                  key: ValueKey('complete:${task.id}'),
                  value: task.done,
                  onChanged:
                      enabled &&
                          !uncertain &&
                          task.status == 'В работе' &&
                          task.nextStatus != null
                      ? (_) => model.changeStatus(task)
                      : null,
                ),
              ),
              Expanded(
                child: InkWell(
                  key: ValueKey('task:${task.id}'),
                  onTap: enabled && task.target(model.session.user!) != null
                      ? () => model.open(task, widget.onNavigate)
                      : null,
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(minHeight: 48),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Text(task.title, style: t.itemTitle),
                        const SizedBox(height: 8),
                        Align(
                          alignment: AlignmentDirectional.centerStart,
                          child: DecoratedBox(
                            decoration: BoxDecoration(
                              color: statusColors.background,
                              borderRadius: BorderRadius.circular(6),
                            ),
                            child: Padding(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 8,
                                vertical: 5,
                              ),
                              child: Text(
                                task.status,
                                style: t.status.copyWith(
                                  color: statusColors.foreground,
                                ),
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
          if (task.text.isNotEmpty) ...[
            const SizedBox(height: 12),
            Text(task.text, style: t.secondary),
          ],
          const SizedBox(height: 12),
          Text(
            task.dueDay == null
                ? 'Без срока'
                : 'Срок: ${PortalTime.day(task.dueDay!)}${task.overdue(model.today) ? ' · Просрочено' : ''}',
            style: t.secondary,
          ),
          const SizedBox(height: 8),
          if (task.priority == 'Высокий')
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: c.pending.background,
                  borderRadius: BorderRadius.circular(6),
                ),
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 5,
                  ),
                  child: Text(
                    'Высокий приоритет',
                    style: t.status.copyWith(color: c.pending.foreground),
                  ),
                ),
              ),
            )
          else
            Text('Приоритет: ${task.priority}', style: t.caption),
          if (task.creator != null)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text('Постановщик: ${task.creator}', style: t.caption),
            ),
          const SizedBox(height: 8),
          if (task.selfAssigned)
            Text('Личная задача', style: t.caption)
          else ...[
            Text(
              'Доступные вам назначения: ${task.assignments.length}',
              style: t.caption,
            ),
            for (final assignment in task.assignments)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(
                  '${assignment.name}${assignment.personId == model.session.user!.personId ? ' · Вы' : ''}: ${assignment.status}',
                  style: t.caption,
                ),
              ),
          ],
          if (model.rowErrors[task.id] != null)
            Padding(
              padding: const EdgeInsets.only(top: 12),
              child: Semantics(
                liveRegion: true,
                child: Text(model.rowErrors[task.id]!, style: t.secondary),
              ),
            ),
          if (sending)
            const Padding(
              padding: EdgeInsets.only(top: 12),
              child: Text('Сохраняем статус…'),
            )
          else if (uncertain) ...[
            const SizedBox(height: 12),
            Text(
              'Исход запроса ещё не подтверждён. Повторная отправка заблокирована.',
              style: t.secondary,
            ),
            TextButton(
              onPressed: enabled ? model.load : null,
              child: const Text('Проверить статус'),
            ),
          ] else if (task.status == 'Назначено' && task.nextStatus != null)
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: TextButton.icon(
                key: ValueKey('start:${task.id}'),
                onPressed: enabled ? () => model.changeStatus(task) : null,
                icon: const Icon(Icons.play_arrow_outlined),
                label: const Text('Начать'),
              ),
            )
          else if (!taskStatuses.contains(task.status))
            Text(
              'Этот статус пока не поддерживает изменение.',
              style: t.caption,
            ),
          if (task.target(model.session.user!) != null)
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: TextButton(
                onPressed: enabled
                    ? () => model.open(task, widget.onNavigate)
                    : null,
                child: const Text('Открыть задачу'),
              ),
            )
          else
            Text('Переход к задаче недоступен.', style: t.caption),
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
      final enabled =
          model.ready && !model.loading && !model.busy && !model.opening;
      final rows = model.visible,
          total = rows.length,
          completed = model.completed;
      return PopScope(
        canPop: Navigator.of(context).canPop(),
        onPopInvokedWithResult: (didPop, _) {
          if (!didPop) widget.onBack();
        },
        child: Scaffold(
          appBar: AppBar(
            title: const Text('Мои задачи', maxLines: 3),
            toolbarHeight:
                64 * MediaQuery.textScalerOf(context).scale(1).clamp(1, 3),
            leading: BackButton(onPressed: widget.onBack),
            actions: [
              if (!large)
                IconButton(
                  tooltip: 'Обновить задачи',
                  onPressed: enabled ? model.load : null,
                  icon: const Icon(Icons.refresh),
                ),
            ],
          ),
          body: SafeArea(
            child: !model.ready
                ? const SizedBox.shrink()
                : ListView(
                    key: ValueKey('tasks:${model.period.name}'),
                    controller: _scroll,
                    padding: EdgeInsets.all(
                      AppSpacing.pageInset(MediaQuery.sizeOf(context).width),
                    ),
                    children: [
                      if (large)
                        Align(
                          alignment: AlignmentDirectional.centerStart,
                          child: TextButton.icon(
                            onPressed: enabled ? model.load : null,
                            icon: const Icon(Icons.refresh),
                            label: const Text('Обновить задачи'),
                          ),
                        ),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          for (final entry in const {
                            TaskPeriod.all: 'Все',
                            TaskPeriod.today: 'Сегодня',
                            TaskPeriod.week: 'Неделя',
                          }.entries)
                            TextButton(
                              key: ValueKey('period:${entry.key.name}'),
                              onPressed: !model.busy && !model.opening
                                  ? () => model.setPeriod(entry.key)
                                  : null,
                              child: Text(
                                entry.value,
                                style: t.button.copyWith(
                                  color: model.period == entry.key
                                      ? AppColors.of(context).brand
                                      : AppColors.of(context).textSecondary,
                                  decoration: model.period == entry.key
                                      ? TextDecoration.underline
                                      : null,
                                ),
                              ),
                            ),
                        ],
                      ),
                      Text(switch (model.period) {
                        TaskPeriod.all =>
                          'Все мои задачи, включая задачи без срока.',
                        TaskPeriod.today =>
                          'Срок на ${PortalTime.day(model.today)} · Кызылорда.',
                        TaskPeriod.week =>
                          'Срок в текущую неделю, с понедельника по воскресенье.',
                      }, style: t.caption),
                      const SizedBox(height: 16),
                      if (model.notice != null)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 16),
                          child: Semantics(
                            liveRegion: true,
                            child: Text(model.notice!, style: t.secondary),
                          ),
                        ),
                      if (model.uncertain.isNotEmpty)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 16),
                          child: Text(
                            'Есть запросы с неподтверждённым исходом. Обновление проверяет данные без повторной отправки.',
                            style: t.secondary,
                          ),
                        ),
                      if (model.loading)
                        const _TasksSkeleton()
                      else if (model.failure != null) ...[
                        AppStatePanel(switch (model.failure!.kind) {
                          ApiErrorKind.network ||
                          ApiErrorKind.timeout => ContentState.offline,
                          ApiErrorKind.forbidden =>
                            ContentState.permissionDenied,
                          ApiErrorKind.conflict => ContentState.versionConflict,
                          _ => ContentState.error,
                        }),
                        Text(model.failure!.message, style: t.secondary),
                        TextButton(
                          onPressed: model.load,
                          child: const Text('Повторить загрузку'),
                        ),
                      ] else if (model.tasks != null) ...[
                        Text(
                          'Выполнено $completed из $total',
                          style: t.sectionTitle,
                        ),
                        const SizedBox(height: 8),
                        Semantics(
                          label:
                              'Прогресс выбранного периода: выполнено $completed из $total',
                          child: LinearProgressIndicator(
                            value: total == 0 ? 0 : completed / total,
                            minHeight: 3,
                          ),
                        ),
                        const SizedBox(height: 24),
                        if (rows.isEmpty)
                          AppCard(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                Text(
                                  model.period == TaskPeriod.today
                                      ? 'На сегодня задач со сроком нет'
                                      : model.period == TaskPeriod.week
                                      ? 'На эту неделю задач со сроком нет'
                                      : 'Моих задач пока нет',
                                  style: t.sectionTitle,
                                ),
                                const SizedBox(height: 12),
                                Text(
                                  'Обновите список для проверки назначений.',
                                  style: t.secondary,
                                ),
                                if (model.period != TaskPeriod.all)
                                  TextButton(
                                    onPressed: () =>
                                        model.setPeriod(TaskPeriod.all),
                                    child: const Text('Показать все задачи'),
                                  ),
                              ],
                            ),
                          ),
                        for (final group in TaskGroup.values)
                          if (rows.any(
                            (task) => task.group(model.today) == group,
                          )) ...[
                            Semantics(
                              header: true,
                              child: Text(switch (group) {
                                TaskGroup.overdue => 'Просроченные',
                                TaskGroup.today => 'На сегодня',
                                TaskGroup.future => 'Предстоящие',
                                TaskGroup.undated => 'Без срока',
                                TaskGroup.completed => 'Выполненные',
                                TaskGroup.unknown => 'Другие статусы',
                              }, style: t.sectionTitle),
                            ),
                            const SizedBox(height: 12),
                            AppCard(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  for (final (index, task)
                                      in rows
                                          .where(
                                            (task) =>
                                                task.group(model.today) ==
                                                group,
                                          )
                                          .indexed) ...[
                                    if (index > 0) const Divider(),
                                    _row(context, task),
                                  ],
                                ],
                              ),
                            ),
                            const SizedBox(height: 24),
                          ],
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

class _TasksSkeleton extends StatelessWidget {
  const _TasksSkeleton();
  @override
  Widget build(BuildContext context) => Semantics(
    key: const ValueKey('tasks:loading'),
    label: 'Загрузка моих задач',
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
