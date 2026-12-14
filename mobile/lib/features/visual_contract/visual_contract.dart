import 'package:flutter/material.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/theme/app_typography.dart';
import '../../shared/widgets/app_components.dart';
import '../../shared/widgets/app_root_navigation.dart';

enum VisualPage { today, documents, approval }

/// Local presentation samples, deliberately unrelated to DTOs or repositories.
class VisualContractLauncher extends StatelessWidget {
  const VisualContractLauncher({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('A08 · макеты')),
    body: ListView(
      padding: const EdgeInsets.all(20),
      children: [
        const Text(
          'Изолированные примеры. Нет сервера, сеанса и рабочих данных.',
        ),
        for (final page in VisualPage.values)
          AppRow(
            title: page.title,
            onTap: () => Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) => VisualContractScreen(page: page),
              ),
            ),
          ),
      ],
    ),
  );
}

extension VisualPageTitle on VisualPage {
  String get title => switch (this) {
    VisualPage.today => 'Сегодня',
    VisualPage.documents => 'Документы',
    VisualPage.approval => 'Согласование',
  };
}

class VisualContractScreen extends StatefulWidget {
  const VisualContractScreen({
    required this.page,
    this.state,
    this.canAct = true,
    this.partialError = false,
    this.hasPerson = true,
    this.onReadRetry,
    super.key,
  });
  final VisualPage page;
  final ContentState? state;
  final bool canAct, partialError, hasPerson;
  final VoidCallback? onReadRetry;
  @override
  State<VisualContractScreen> createState() => _VisualContractScreenState();
}

class _VisualContractScreenState extends State<VisualContractScreen>
    with WidgetsBindingObserver {
  bool _hidden = false;
  String _filter = 'Мои';
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    setState(() => _hidden = state != AppLifecycleState.resumed);
  }

  void _explain() => showDialog<void>(
    context: context,
    builder: (context) => AlertDialog(
      title: const Text('Визуальный макет'),
      content: const Text(
        'Действие не отправляется. Рабочие переходы — S-шаги, мобильная ЭЦП — G03.',
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Понятно'),
        ),
      ],
    ),
  );

  void _open(VisualPage page) => Navigator.of(context).push(
    MaterialPageRoute<void>(builder: (_) => VisualContractScreen(page: page)),
  );

  Widget _heading(String title) => Padding(
    padding: const EdgeInsets.only(top: 24, bottom: 12),
    child: Text(title, style: AppTypography.of(context).sectionTitle),
  );
  Widget _secondary(String text) => Text(
    text,
    style: AppTypography.of(
      context,
    ).secondary.copyWith(color: AppColors.of(context).textSecondary),
  );
  Widget _group(List<Widget> rows) => AppCard(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (var i = 0; i < rows.length; i++) ...[
          if (i > 0) const Divider(),
          rows[i],
        ],
      ],
    ),
  );

  @override
  Widget build(BuildContext context) {
    final page = widget.page;
    final t = AppTypography.of(context);
    return Scaffold(
      body: SafeArea(
        child: _hidden
            ? const Center(child: Text('Макет скрыт в фоне'))
            : Column(
                children: [
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                    child: Row(
                      children: [
                        IconButton(
                          tooltip: 'Назад',
                          onPressed: () => Navigator.maybePop(context),
                          icon: const Icon(Icons.arrow_back),
                        ),
                        Expanded(
                          child: Text(
                            'Макет A08 · без сервера',
                            style: t.caption,
                          ),
                        ),
                      ],
                    ),
                  ),
                  Expanded(
                    child: ListView(
                      key: PageStorageKey('a08-${page.name}'),
                      padding: EdgeInsets.fromLTRB(
                        AppSpacing.pageInset(MediaQuery.sizeOf(context).width),
                        8,
                        AppSpacing.pageInset(MediaQuery.sizeOf(context).width),
                        24,
                      ),
                      children: [
                        if (page == VisualPage.today) ...[
                          const Row(
                            children: [
                              BrandMark(size: 28),
                              SizedBox(width: 8),
                              Text('AS-Connect'),
                            ],
                          ),
                          const SizedBox(height: 16),
                        ],
                        if (page != VisualPage.approval || widget.state != null)
                          Text(page.title, style: t.pageTitle),
                        const SizedBox(height: 8),
                        if (widget.state != null)
                          AppStatePanel(
                            widget.state!,
                            onRetry: widget.onReadRetry,
                          )
                        else
                          ...switch (page) {
                            VisualPage.today => _today(),
                            VisualPage.documents => _documents(),
                            VisualPage.approval => _approval(),
                          },
                      ],
                    ),
                  ),
                  if (page != VisualPage.approval) _navigation(),
                ],
              ),
      ),
    );
  }

  List<Widget> _today() {
    final t = AppTypography.of(context);
    return [
      _secondary('Четверг, 26 ноября'),
      const SizedBox(height: 24),
      AppCard(
        attention: true,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'Требует внимания',
              style: t.secondary.copyWith(color: AppColors.onAttention),
            ),
            const SizedBox(height: 8),
            Text(
              '2 документа на подпись',
              style: t.sectionTitle.copyWith(color: AppColors.onAttention),
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(
                  child: Text(
                    'Ожидают вашего решения',
                    style: t.secondary.copyWith(color: AppColors.onAttention),
                  ),
                ),
                IconButton(
                  tooltip: 'Открыть документы на подпись',
                  onPressed: () => _open(VisualPage.documents),
                  icon: const Icon(
                    Icons.arrow_forward,
                    color: AppColors.onAttention,
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
      const SizedBox(height: 16),
      LayoutBuilder(
        builder: (context, constraints) {
          final actions = [
            AppRow(title: 'Создать заявку', onTap: _explain),
            AppRow(title: 'Добавить чек', onTap: _explain),
          ];
          // Preserve the paired quick actions when text fits; stack at large type.
          return MediaQuery.textScalerOf(context).scale(17) <= 22.1 &&
                  constraints.maxWidth >= 320
              ? AppCard(
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(child: actions[0]),
                      const SizedBox(width: 16),
                      Expanded(child: actions[1]),
                    ],
                  ),
                )
              : _group(actions);
        },
      ),
      _heading('Мои задачи'),
      if (widget.partialError)
        AppStatePanel(ContentState.error, onRetry: widget.onReadRetry)
      else
        _group([
          const AppRow(title: 'Проверить смету', subtitle: 'До 16:00 · Важно'),
          const AppRow(title: 'Согласовать график смен', subtitle: 'До 18:00'),
        ]),
      _heading('Мой день'),
      if (widget.hasPerson)
        const AppRow(
          title: 'Рабочий день',
          subtitle: '09:00–18:00\nОбед 13:00–14:00',
        )
      else
        _secondary('Личный календарь недоступен: сотрудник не привязан.'),
    ];
  }

  List<Widget> _documents() {
    final samples = [
      (
        'Заявление на отпуск',
        '14–27 декабря · Айдос Садыков',
        BadgeStatus.pending,
      ),
      ('Аванс на командировку', '85 000 ₸ · Астана', BadgeStatus.signed),
      ('Служебная записка', 'Закупка оборудования', BadgeStatus.draft),
      ('Командировка в Астану', '24–25 ноября', BadgeStatus.returned),
    ];
    final visible = samples.where(
      (s) => switch (_filter) {
        'На подпись' => s.$3 == BadgeStatus.pending,
        'Черновики' => s.$3 == BadgeStatus.draft,
        _ => true,
      },
    );
    return [
      Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          for (final label in ['Мои', 'На подпись', 'Черновики'])
            TextButton(
              onPressed: () => setState(() => _filter = label),
              child: Semantics(
                selected: _filter == label,
                child: Text(
                  label,
                  style: TextStyle(
                    color: _filter == label
                        ? AppColors.of(context).danger.foreground
                        : AppColors.of(context).textSecondary,
                  ),
                ),
              ),
            ),
        ],
      ),
      Align(
        alignment: AlignmentDirectional.centerStart,
        child: TextButton.icon(
          onPressed: _explain,
          icon: const Icon(Icons.tune),
          label: const Text('Все типы · фильтры'),
        ),
      ),
      _group([
        for (final sample in visible)
          AppRow(
            title: sample.$1,
            subtitle: sample.$2,
            trailing: StatusBadge(sample.$3),
            onTap: sample.$3 == BadgeStatus.pending
                ? () => _open(VisualPage.approval)
                : _explain,
          ),
      ]),
    ];
  }

  List<Widget> _approval() => [
    _secondary('№ 0248 · 26 ноября 2026'),
    const SizedBox(height: 16),
    Text('Заявление на отпуск', style: AppTypography.of(context).pageTitle),
    const SizedBox(height: 8),
    const Align(
      alignment: AlignmentDirectional.centerStart,
      child: StatusBadge(BadgeStatus.pending),
    ),
    const AppRow(title: 'Айдос Садыков', subtitle: 'Инженер · Сервисный отдел'),
    _group([
      const AppRow(
        title: '14–27 декабря 2026',
        subtitle: '14 календарных дней',
      ),
      const AppRow(title: 'Ежегодный оплачиваемый отпуск'),
    ]),
    _heading('Согласование'),
    _secondary('Пример маршрута · этап 3 из 4'),
    const SizedBox(height: 12),
    Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final step in [
          ('Сотрудник', 'Подписано', Icons.check_circle_outline),
          ('Руководитель отдела', 'Подписано', Icons.check_circle_outline),
          ('Кадровик', 'Текущий этап', Icons.radio_button_checked),
          ('Директор филиала', 'Ожидает', Icons.radio_button_unchecked),
        ])
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(
                  step.$3,
                  color: step.$2 == 'Подписано'
                      ? AppColors.of(context).success.foreground
                      : step.$2 == 'Текущий этап'
                      ? AppColors.of(context).danger.foreground
                      : AppColors.of(context).textSecondary,
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(step.$1, style: AppTypography.of(context).itemTitle),
                      Text(
                        step.$2,
                        style: AppTypography.of(context).caption.copyWith(
                          color: AppColors.of(context).textSecondary,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
      ],
    ),
    const SizedBox(height: 16),
    AppRow(title: 'Открыть заявление', onTap: _explain),
    const SizedBox(height: 16),
    if (widget.canAct) ...[
      AppButton(label: 'Подписать ЭЦП', onPressed: _explain),
      TextButton(onPressed: _explain, child: const Text('Другие действия')),
    ] else
      _secondary(
        'Доступен только просмотр. Действие на этом этапе не разрешено.',
      ),
  ];

  Widget _navigation() => AppRootNavigation(
    selectedIndex: widget.page == VisualPage.today ? 0 : 1,
    onSelected: (index) {
      if (index < 2) {
        _open(index == 0 ? VisualPage.today : VisualPage.documents);
      } else {
        _explain();
      }
    },
  );
}
