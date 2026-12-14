import 'package:flutter/material.dart';
import '../../core/formatting/portal_time.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/theme/app_typography.dart';
import '../../shared/widgets/app_components.dart';
import 'calendar_controller.dart';
import 'calendar_model.dart';

class CalendarView extends StatefulWidget {
  const CalendarView({
    required this.controller,
    required this.onBack,
    required this.onNavigate,
    super.key,
  });
  final CalendarController controller;
  final VoidCallback onBack;
  final Future<Object?> Function(String) onNavigate;
  @override
  State<CalendarView> createState() => _CalendarViewState();
}

class _CalendarViewState extends State<CalendarView> {
  CalendarController get model => widget.controller;
  late final ScrollController _scroll;
  bool _scheduled = false, _restoring = false;
  BuildContext? _sheet;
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
    if (!model.ready && _sheet != null) {
      final sheet = _sheet!;
      _sheet = null;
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

  Future<void> _pickMonth() async {
    if (!model.ready || model.opening || _sheet != null) return;
    final scope = model.session.cacheScope;
    final result = await showModalBottomSheet<CalendarMonth>(
      context: context,
      useSafeArea: true,
      isScrollControlled: true,
      builder: (context) {
        _sheet = context;
        return _MonthPicker(model.month);
      },
    );
    _sheet = null;
    if (!mounted ||
        !model.ready ||
        scope != model.session.cacheScope ||
        result == null) {
      return;
    }
    await model.selectMonth(result);
  }

  Widget _legend(BuildContext context) {
    final c = AppColors.of(context);
    return Wrap(
      spacing: 16,
      runSpacing: 8,
      children: [
        for (final entry in [
          (Icons.schedule, 'График', c.neutral.foreground),
          (Icons.event_busy, 'Отсутствие', c.pending.foreground),
          (Icons.task_alt, 'Задачи', c.brand),
        ])
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              ExcludeSemantics(
                child: Icon(entry.$1, size: 18, color: entry.$3),
              ),
              const SizedBox(width: 4),
              Flexible(
                child: Text(entry.$2, style: AppTypography.of(context).caption),
              ),
            ],
          ),
      ],
    );
  }

  Widget _day(BuildContext context, CalendarDay day) {
    final t = AppTypography.of(context), c = AppColors.of(context);
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          InkWell(
            key: ValueKey('day:${day.date}'),
            onTap: model.opening ? null : () => model.selectDay(day.date),
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 48),
              child: Align(
                alignment: AlignmentDirectional.centerStart,
                child: Text(
                  '${PortalTime.day(day.date)}${day.date == model.today ? ' · Сегодня' : ''}',
                  style: t.sectionTitle,
                ),
              ),
            ),
          ),
          const Divider(),
          AppRow(
            title: day.scheduleLabel,
            trailing: const Icon(Icons.schedule),
          ),
          if (day.plan != null && day.plan!.working) ...[
            Text(
              'Обед: ${day.plan!.lunchStart}–${day.plan!.lunchEnd} · Норма: ${day.plan!.hours} ч',
              style: t.secondary,
            ),
            if (day.plan!.reason.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Text(day.plan!.reason, style: t.secondary),
              ),
          ],
          if (day.absence != null) ...[
            const Divider(),
            AppRow(
              title:
                  const {
                    'Отпуск',
                    'Командировка',
                    'Больничный',
                  }.contains(day.absence)
                  ? day.absence!
                  : 'Другой тип отсутствия: ${day.absence}',
              subtitle: 'Отсутствие по данным сервера',
              trailing: Icon(Icons.event_busy, color: c.pending.foreground),
            ),
          ],
          for (final task in day.tasks) ...[
            const Divider(),
            AppRow(
              key: ValueKey('task:${task.id}'),
              title: task.title,
              subtitle: 'Задача · Статус: ${task.status}',
              trailing: Icon(
                task.status == 'Выполнено'
                    ? Icons.check_circle_outline
                    : Icons.task_alt,
                color: task.status == 'Выполнено'
                    ? c.success.foreground
                    : c.neutral.foreground,
              ),
              onTap: !model.opening && task.target(model.session.user!) != null
                  ? () => model.openTask(task, widget.onNavigate)
                  : null,
            ),
            if (task.target(model.session.user!) == null)
              Text('Переход к задаче недоступен.', style: t.caption),
          ],
          if (!day.hasEvents)
            Text(
              'На этот день данных пока нет. Обновите календарь для проверки.',
              style: t.secondary,
            ),
        ],
      ),
    );
  }

  Widget _grid(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      final t = AppTypography.of(context), c = AppColors.of(context);
      final minimumWidth =
          (336 * MediaQuery.textScalerOf(context).scale(1).clamp(1, 1.5))
              .toDouble();
      final width = constraints.maxWidth < minimumWidth
          ? minimumWidth
          : constraints.maxWidth;
      final offset =
          DateTime.utc(model.month.year, model.month.month).weekday - 1;
      final cells = ((offset + model.month.length + 6) ~/ 7) * 7;
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: SizedBox(
              width: width,
              child: Column(
                children: [
                  Row(
                    children: [
                      for (final name in [
                        'Пн',
                        'Вт',
                        'Ср',
                        'Чт',
                        'Пт',
                        'Сб',
                        'Вс',
                      ])
                        Expanded(
                          child: Center(child: Text(name, style: t.caption)),
                        ),
                    ],
                  ),
                  for (var row = 0; row < cells ~/ 7; row++)
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        for (var col = 0; col < 7; col++)
                          Expanded(
                            child: Builder(
                              builder: (context) {
                                final number = row * 7 + col - offset + 1;
                                if (number < 1 || number > model.month.length) {
                                  return const SizedBox(height: 80);
                                }
                                final date = model.month.day(number),
                                    day = model
                                        .snapshot!
                                        .days[model.month.day(number)]!;
                                final selected = date == model.selected;
                                return Semantics(
                                  label:
                                      '${PortalTime.day(date)}. ${day.scheduleLabel}. ${day.absence ?? ''}. Задач: ${day.tasks.length}',
                                  selected: selected,
                                  button: true,
                                  child: Padding(
                                    padding: const EdgeInsets.all(1),
                                    child: Material(
                                      color: selected ? c.brandSoft : c.surface,
                                      shape: RoundedRectangleBorder(
                                        borderRadius: BorderRadius.circular(10),
                                        side: BorderSide(
                                          color: selected ? c.brand : c.border,
                                        ),
                                      ),
                                      child: InkWell(
                                        key: ValueKey('grid:$date'),
                                        onTap: model.opening
                                            ? null
                                            : () => model.selectDay(date),
                                        child: ConstrainedBox(
                                          constraints: const BoxConstraints(
                                            minHeight: 80,
                                          ),
                                          child: Padding(
                                            padding: const EdgeInsets.symmetric(
                                              horizontal: 3,
                                              vertical: 8,
                                            ),
                                            child: ExcludeSemantics(
                                              child: Column(
                                                children: [
                                                  Text(
                                                    '$number',
                                                    style: t.secondary.copyWith(
                                                      fontWeight: selected
                                                          ? FontWeight.w600
                                                          : FontWeight.w400,
                                                    ),
                                                  ),
                                                  const SizedBox(height: 4),
                                                  Wrap(
                                                    spacing: 2,
                                                    runSpacing: 2,
                                                    children: [
                                                      if (day.plan != null ||
                                                          day.working != null)
                                                        Icon(
                                                          Icons.schedule,
                                                          size: 12,
                                                          color: c
                                                              .neutral
                                                              .foreground,
                                                        ),
                                                      if (day.absence != null)
                                                        Icon(
                                                          Icons.event_busy,
                                                          size: 12,
                                                          color: c
                                                              .pending
                                                              .foreground,
                                                        ),
                                                      if (day.tasks.isNotEmpty)
                                                        Icon(
                                                          Icons.task_alt,
                                                          size: 12,
                                                          color: c.brand,
                                                        ),
                                                    ],
                                                  ),
                                                ],
                                              ),
                                            ),
                                          ),
                                        ),
                                      ),
                                    ),
                                  ),
                                );
                              },
                            ),
                          ),
                      ],
                    ),
                ],
              ),
            ),
          ),
          if (constraints.maxWidth < minimumWidth)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text(
                'Прокрутите календарь по горизонтали.',
                style: t.caption,
              ),
            ),
        ],
      );
    },
  );
  Widget _week(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Text(
        'Неделя · дни выбранного месяца',
        style: AppTypography.of(context).secondary,
      ),
      Row(
        children: [
          IconButton(
            tooltip: 'Предыдущая неделя',
            onPressed: !model.opening && model.weekTarget(-1) != null
                ? () => model.moveWeek(-1)
                : null,
            icon: const Icon(Icons.chevron_left),
          ),
          Expanded(
            child: Text(
              '${PortalTime.day(model.month.week(model.selected).first)} – ${PortalTime.day(model.month.week(model.selected).last)}',
              textAlign: TextAlign.center,
              style: AppTypography.of(context).caption,
            ),
          ),
          IconButton(
            tooltip: 'Следующая неделя',
            onPressed: !model.opening && model.weekTarget(1) != null
                ? () => model.moveWeek(1)
                : null,
            icon: const Icon(Icons.chevron_right),
          ),
        ],
      ),
      const SizedBox(height: 8),
      Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          for (final day in model.month.week(model.selected))
            ChoiceChip(
              key: ValueKey('week:$day'),
              label: Text(PortalTime.day(day)),
              selected: model.selected == day,
              onSelected: model.opening ? null : (_) => model.selectDay(day),
            ),
        ],
      ),
    ],
  );
  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: model,
    builder: (context, _) {
      final t = AppTypography.of(context);
      final largeText = MediaQuery.textScalerOf(context).scale(1) > 1.3;
      return PopScope(
        canPop: Navigator.of(context).canPop(),
        onPopInvokedWithResult: (didPop, _) {
          if (!didPop) widget.onBack();
        },
        child: Scaffold(
          appBar: AppBar(
            title: const Text('Мой календарь', maxLines: 3),
            toolbarHeight:
                64 * MediaQuery.textScalerOf(context).scale(1).clamp(1, 3),
            leading: BackButton(onPressed: widget.onBack),
            actions: [
              if (!largeText)
                IconButton(
                  tooltip: 'Обновить календарь',
                  onPressed: model.ready && !model.loading && !model.opening
                      ? model.load
                      : null,
                  icon: const Icon(Icons.refresh),
                ),
            ],
          ),
          body: SafeArea(
            child: !model.ready
                ? const SizedBox.shrink()
                : ListView(
                    key: ValueKey(
                      'calendar:${model.month.key}:${model.mode.name}',
                    ),
                    controller: _scroll,
                    padding: EdgeInsets.all(
                      AppSpacing.pageInset(MediaQuery.sizeOf(context).width),
                    ),
                    children: [
                      if (largeText)
                        Align(
                          alignment: AlignmentDirectional.centerStart,
                          child: TextButton.icon(
                            onPressed: !model.loading && !model.opening
                                ? model.load
                                : null,
                            icon: const Icon(Icons.refresh),
                            label: const Text('Обновить календарь'),
                          ),
                        ),
                      if (!model.hasPerson || model.snapshot?.linked == false)
                        AppCard(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Text(
                                'Календарь пока недоступен',
                                style: t.sectionTitle,
                              ),
                              const SizedBox(height: 12),
                              Text(
                                'Карточка сотрудника не найдена. Для доступа администратор должен проверить привязку учётной записи.',
                                style: t.secondary,
                              ),
                              TextButton(
                                onPressed: model.opening
                                    ? null
                                    : () =>
                                          model.openProfile(widget.onNavigate),
                                child: const Text('Открыть профиль'),
                              ),
                            ],
                          ),
                        )
                      else ...[
                        Row(
                          children: [
                            IconButton(
                              tooltip: 'Предыдущий месяц',
                              onPressed:
                                  !model.opening &&
                                      model.month.shift(-1) != null
                                  ? () => model.selectMonth(
                                      model.month.shift(-1)!,
                                    )
                                  : null,
                              icon: const Icon(Icons.chevron_left),
                            ),
                            Expanded(
                              child: TextButton(
                                onPressed: model.opening ? null : _pickMonth,
                                child: Text(
                                  model.month.title,
                                  textAlign: TextAlign.center,
                                  style: t.sectionTitle,
                                ),
                              ),
                            ),
                            IconButton(
                              tooltip: 'Следующий месяц',
                              onPressed:
                                  !model.opening && model.month.shift(1) != null
                                  ? () =>
                                        model.selectMonth(model.month.shift(1)!)
                                  : null,
                              icon: const Icon(Icons.chevron_right),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: [
                            for (final entry in const {
                              CalendarMode.agenda: 'Повестка',
                              CalendarMode.week: 'Неделя',
                              CalendarMode.month: 'Месяц',
                            }.entries)
                              ChoiceChip(
                                key: ValueKey('mode:${entry.key.name}'),
                                label: Text(entry.value),
                                selected: model.mode == entry.key,
                                onSelected: model.opening
                                    ? null
                                    : (_) => model.setMode(entry.key),
                              ),
                          ],
                        ),
                        const SizedBox(height: 16),
                        _legend(context),
                        const SizedBox(height: 16),
                        if (model.notice != null)
                          Text(model.notice!, style: t.secondary),
                        if (model.loading)
                          const _CalendarSkeleton()
                        else if (model.failure != null) ...[
                          AppStatePanel(switch (model.failure!.kind) {
                            ApiErrorKind.network ||
                            ApiErrorKind.timeout => ContentState.offline,
                            ApiErrorKind.forbidden =>
                              ContentState.permissionDenied,
                            ApiErrorKind.conflict =>
                              ContentState.versionConflict,
                            _ => ContentState.error,
                          }),
                          Text(model.failure!.message, style: t.secondary),
                          TextButton(
                            onPressed: model.load,
                            child: const Text('Повторить загрузку'),
                          ),
                        ] else if (model.snapshot != null) ...[
                          Text(model.snapshot!.personName!, style: t.secondary),
                          const SizedBox(height: 16),
                          if (model.snapshot!.empty)
                            Padding(
                              padding: const EdgeInsets.only(bottom: 16),
                              child: Text(
                                'На выбранный месяц нет данных о графике, отсутствиях и задачах.',
                                style: t.secondary,
                              ),
                            ),
                          if (model.mode == CalendarMode.agenda)
                            for (final day in model.snapshot!.days.values) ...[
                              _day(context, day),
                              const SizedBox(height: 16),
                            ]
                          else ...[
                            if (model.mode == CalendarMode.month)
                              _grid(context)
                            else
                              _week(context),
                            const SizedBox(height: 24),
                            _day(context, model.selectedDay),
                          ],
                          const SizedBox(height: 16),
                          Text(
                            'Даты графика и сроков задач показаны без сдвига часового пояса. Текущий день — по времени Кызылорды.',
                            style: t.caption,
                          ),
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

class _CalendarSkeleton extends StatelessWidget {
  const _CalendarSkeleton();
  @override
  Widget build(BuildContext context) => Semantics(
    key: const ValueKey('calendar:loading'),
    label: 'Загрузка календаря',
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

class _MonthPicker extends StatefulWidget {
  const _MonthPicker(this.month);
  final CalendarMonth month;
  @override
  State<_MonthPicker> createState() => _MonthPickerState();
}

class _MonthPickerState extends State<_MonthPicker> {
  late int _year, _month;
  @override
  void initState() {
    super.initState();
    _year = widget.month.year;
    _month = widget.month.month;
  }

  @override
  Widget build(BuildContext context) => SafeArea(
    child: SingleChildScrollView(
      padding: const EdgeInsets.all(20),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('Выбрать месяц', style: AppTypography.of(context).sectionTitle),
          const SizedBox(height: 16),
          DropdownButtonFormField<int>(
            initialValue: _year,
            isExpanded: true,
            decoration: const InputDecoration(labelText: 'Год'),
            items: [
              for (var year = 1900; year <= 2100; year++)
                DropdownMenuItem(value: year, child: Text('$year')),
            ],
            onChanged: (value) {
              if (value != null) setState(() => _year = value);
            },
          ),
          const SizedBox(height: 16),
          DropdownButtonFormField<int>(
            initialValue: _month,
            isExpanded: true,
            decoration: const InputDecoration(labelText: 'Месяц'),
            items: [
              for (var month = 1; month <= 12; month++)
                DropdownMenuItem(
                  value: month,
                  child: Text(calendarMonthNames[month - 1]),
                ),
            ],
            onChanged: (value) {
              if (value != null) setState(() => _month = value);
            },
          ),
          const SizedBox(height: 24),
          AppButton(
            label: 'Применить',
            onPressed: () => Navigator.of(
              context,
            ).pop(CalendarMonth('$_year-${_month.toString().padLeft(2, '0')}')),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('Отмена'),
          ),
        ],
      ),
    ),
  );
}
