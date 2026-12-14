import 'package:flutter/material.dart';
import '../../core/local_data/local_models.dart';
import '../../core/local_data/media_repository.dart';
import '../../core/network/api_client.dart';
import '../../core/session/session_controller.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/theme/app_typography.dart';
import '../../shared/widgets/app_components.dart';
import '../document_creation/document_form_controller.dart';
import 'trip_controller.dart';
import 'trip_model.dart';

class TripView extends StatefulWidget {
  const TripView({
    required this.session,
    required this.onBack,
    this.initial,
    this.serverId,
    this.local,
    this.onSaved,
    super.key,
  });
  final SessionController session;
  final VoidCallback onBack;
  final VoidCallback? onSaved;
  final DraftRecord? initial;
  final String? serverId;
  final DocumentFormLocalStore? local;
  @override
  State<TripView> createState() => _TripViewState();
}

class _TripViewState extends State<TripView> {
  late final TripController model;
  final _scroll = ScrollController(keepScrollOffset: false);
  bool review = false, leaving = false;
  int revision = 0;
  @override
  void initState() {
    super.initState();
    model = TripController(
      widget.session,
      initial: widget.initial,
      serverId: widget.serverId,
      local: widget.local,
      onSaved: widget.onSaved,
    );
    model.load();
  }

  void showReview(bool value) {
    FocusScope.of(context).unfocus();
    if (_scroll.hasClients) _scroll.jumpTo(0);
    setState(() => review = value);
  }

  Future<bool> confirm(String title, String text) async =>
      await showDialog<bool>(
        context: context,
        builder: (c) => AlertDialog(
          title: Text(title),
          content: Text(text),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(c, false),
              child: const Text('Отмена'),
            ),
            TextButton(
              onPressed: () => Navigator.pop(c, true),
              child: const Text('Продолжить'),
            ),
          ],
        ),
      ) ==
      true;
  Future<void> back() async {
    if (leaving || model.busy) return;
    if (review) {
      showReview(false);
      return;
    }
    model.cancelUpload();
    await model.persist();
    if (!mounted) return;
    if (model.dirty &&
        model.localFailure != null &&
        !await confirm(
          'Изменения не сохранены на устройстве',
          'Выйти с потерей несохранённых изменений?',
        )) {
      return;
    }
    if (!mounted) return;
    setState(() => leaving = true);
    widget.onBack();
  }

  Future<void> reload() async {
    if (!await confirm(
          'Открыть серверную версию?',
          'Текущие правки будут заменены актуальными данными сервера.',
        ) ||
        !mounted) {
      return;
    }
    await model.reloadServer();
    if (mounted) setState(() => revision++);
  }

  String personName(String id) =>
      model.people.where((p) => p['id'] == id).firstOrNull?['name'] ??
      'Недоступный участник';
  Widget field(
    String label,
    String value,
    ValueChanged<String> change, {
    bool multiline = false,
    bool money = false,
    String? hint,
  }) => Padding(
    padding: const EdgeInsets.only(bottom: 16),
    child: TextFormField(
      key: ValueKey('$revision:$label'),
      initialValue: value,
      enabled: model.editable,
      minLines: multiline ? 3 : 1,
      maxLines: multiline ? null : 1,
      decoration: InputDecoration(
        labelText: label,
        hintText: hint,
        alignLabelWithHint: true,
      ),
      keyboardType: money
          ? const TextInputType.numberWithOptions(decimal: true)
          : multiline
          ? TextInputType.multiline
          : TextInputType.text,
      onChanged: (v) => model.edit((_) => change(v)),
    ),
  );
  Future<void> pickPerson({
    bool primary = false,
    bool anotherLine = false,
  }) async {
    if (!model.editable) return;
    final scope = widget.session.cacheScope;
    var query = '';
    final id = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (sheet) => StatefulBuilder(
        builder: (sheet, setSheet) => ListenableBuilder(
          listenable: model,
          builder: (sheet, _) {
            if (!model.ready) {
              return const Padding(
                padding: EdgeInsets.all(20),
                child: AppStatePanel(ContentState.permissionDenied),
              );
            }
            final d = model.data;
            final rows = model.people
                .where(
                  (p) =>
                      (primary ||
                          anotherLine ||
                          (d.employeeBudgets
                              ? !d.employees.any((e) => e.personId == p['id'])
                              : !d.participantIds.contains(p['id']))) &&
                      ('${p['name']} ${p['department']}'.toLowerCase().contains(
                        query.toLowerCase(),
                      )),
                )
                .toList();
            return Padding(
              padding: EdgeInsets.only(
                bottom: MediaQuery.viewInsetsOf(sheet).bottom,
              ),
              child: SizedBox(
                height: MediaQuery.sizeOf(sheet).height * .75,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Padding(
                      padding: const EdgeInsets.all(20),
                      child: Text(
                        primary ? 'Основной участник' : 'Добавить участника',
                        style: AppTypography.of(sheet).sectionTitle,
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 20),
                      child: TextField(
                        decoration: const InputDecoration(
                          labelText: 'Поиск сотрудников',
                        ),
                        onChanged: (v) => setSheet(() => query = v),
                      ),
                    ),
                    const SizedBox(height: 16),
                    Expanded(
                      child: rows.isEmpty
                          ? const SingleChildScrollView(
                              padding: EdgeInsets.all(20),
                              child: Text(
                                'Доступных сотрудников по этому запросу нет.',
                              ),
                            )
                          : ListView(
                              children: [
                                for (final p in rows)
                                  ListTile(
                                    title: Text(p['name']!),
                                    subtitle: Text(p['department']!),
                                    onTap: !model.editable
                                        ? null
                                        : () => Navigator.pop(sheet, p['id']),
                                  ),
                              ],
                            ),
                    ),
                    TextButton(
                      onPressed: () => Navigator.pop(sheet),
                      child: const Text('Отмена'),
                    ),
                  ],
                ),
              ),
            );
          },
        ),
      ),
    );
    if (!mounted ||
        !model.editable ||
        scope != widget.session.cacheScope ||
        id == null) {
      return;
    }
    final selected = model.people.where((p) => p['id'] == id).firstOrNull;
    if (selected == null) return;
    model.edit((d) {
      if (primary) {
        d.personId = id;
        d.departmentId = selected['departmentId']!;
      } else if (anotherLine) {
        d.lines.add(
          DocumentLine(
            lineType: 'PERSON',
            personId: id,
            name: selected['name']!,
            total: '0',
          ),
        );
      } else {
        d.addParticipant(id, selected['name']!);
      }
    });
    setState(() => revision++);
  }

  Future<void> removePerson(String id) async {
    if (id == model.data.personId || !model.editable) return;
    if (!await confirm(
          'Удалить участника?',
          'Будут удалены его строки расходов и персональный бюджет.',
        ) ||
        !mounted) {
      return;
    }
    model.edit((d) => d.removeParticipant(id));
    setState(() => revision++);
  }

  Widget participants() {
    final d = model.data, t = AppTypography.of(context);
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('Участники · ${d.participantIds.length}', style: t.sectionTitle),
          const SizedBox(height: 12),
          if (d.participantIds.isEmpty)
            const Text(
              'Выберите основного участника и добавьте сотрудников из доступной области.',
            ),
          for (final id in d.participantIds) ...[
            const SizedBox(height: 8),
            Text(personName(id), style: t.itemTitle),
            if (d.unavailableIds.contains(id))
              const Text(
                'Сотрудник отсутствует в актуальном справочнике. Продолжение заблокировано.',
              ),
            if (id == d.personId)
              const Text('Основной участник')
            else
              Align(
                alignment: Alignment.centerLeft,
                child: TextButton(
                  onPressed: !model.editable ? null : () => removePerson(id),
                  child: const Text('Удалить участника'),
                ),
              ),
            const Divider(),
          ],
          TextButton(
            onPressed: !model.editable || model.record.entityId != null
                ? null
                : () => pickPerson(primary: true),
            child: const Text('Выбрать основного участника'),
          ),
          if (model.record.entityId != null)
            const Text(
              'После первого сохранения основной участник и подразделение не меняются.',
            ),
          TextButton(
            onPressed: !model.editable ? null : () => pickPerson(),
            child: const Text('Добавить участника'),
          ),
          TextButton(
            onPressed: !model.editable ? null : model.refreshPeople,
            child: const Text('Обновить участников'),
          ),
        ],
      ),
    );
  }

  Widget expenses() {
    final d = model.data;
    return ExpansionTile(
      key: const ValueKey('trip-expenses'),
      title: const Text('Расходы'),
      children: [
        if (!d.employeeBudgets && d.lines.isEmpty)
          field(
            'Сумма без детализации, ₸',
            d.legacyAmount,
            (v) => d.legacyAmount = v,
            money: true,
          ),
        if (d.employeeBudgets) ...[
          const Padding(
            padding: EdgeInsets.all(16),
            child: Text(
              'Сохранённый персональный бюджет участников. Если есть строки расходов, их итог должен совпадать с суммой персональных бюджетов.',
            ),
          ),
          for (final (index, employee) in d.employees.indexed)
            Padding(
              padding: const EdgeInsets.only(bottom: 16),
              child: AppCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      personName(employee.personId),
                      style: AppTypography.of(context).itemTitle,
                    ),
                    const SizedBox(height: 16),
                    for (final entry in tripCosts.entries)
                      field(
                        '${entry.value} ${index + 1}',
                        employee.costs[entry.key] ?? '0',
                        (v) => employee.costs[entry.key] = v,
                        money: true,
                      ),
                  ],
                ),
              ),
            ),
        ],
        const Padding(
          padding: EdgeInsets.all(16),
          child: Text(
            'При наличии строк сумма рассчитывается только по ним. Сумма без детализации не прибавляется. Участники и строки войдут в сохранённую версию целиком.',
          ),
        ),
        for (final (i, line) in d.lines.indexed)
          Padding(
            padding: const EdgeInsets.only(bottom: 16),
            child: AppCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    'Строка ${i + 1} · ${line.lineType == 'PERSON' ? 'Сотрудник' : 'Товар или услуга'}',
                    style: AppTypography.of(context).itemTitle,
                  ),
                  if (line.lineType == 'PERSON')
                    Text(personName(line.personId)),
                  const SizedBox(height: 16),
                  field(
                    'Наименование ${i + 1}',
                    line.name,
                    (v) => line.name = v,
                  ),
                  field(
                    'Количество ${i + 1}',
                    line.quantity,
                    (v) => line.quantity = v,
                    money: true,
                  ),
                  field(
                    'Цена, ₸ ${i + 1}',
                    line.price,
                    (v) => line.price = v,
                    money: true,
                  ),
                  if (line.price.trim().isEmpty)
                    field(
                      'Сумма без цены, ₸ ${i + 1}',
                      line.total,
                      (v) => line.total = v,
                      money: true,
                    ),
                  Text(
                    line.minor == null
                        ? 'Проверьте сумму.'
                        : 'Сумма: ${minorText(line.minor!)} ₸',
                  ),
                  const SizedBox(height: 16),
                  field(
                    'Комментарий к строке ${i + 1}',
                    line.comment,
                    (v) => line.comment = v,
                  ),
                  TextButton(
                    onPressed: !model.editable
                        ? null
                        : () {
                            model.edit((d) => d.lines.removeAt(i));
                            setState(() => revision++);
                          },
                    child: const Text('Удалить строку'),
                  ),
                ],
              ),
            ),
          ),
        TextButton(
          onPressed: !model.editable
              ? null
              : () => pickPerson(anotherLine: true),
          child: const Text('Добавить расход сотрудника'),
        ),
        TextButton(
          onPressed: !model.editable
              ? null
              : () => model.edit((d) => d.lines.add(DocumentLine(total: '0'))),
          child: const Text('Добавить товар или услугу'),
        ),
      ],
    );
  }

  Widget files() => ExpansionTile(
    key: const ValueKey('trip-files'),
    title: Text('Вложения · ${model.data.attachments.length}'),
    children: [
      const Padding(
        padding: EdgeInsets.all(16),
        child: Text(
          'Необязательно. До 20 МБ на файл. Выбор запускает загрузку файла, но не отправляет командировку.',
        ),
      ),
      for (final (i, file) in model.data.attachments.indexed)
        ListTile(
          title: Text(file['originalName'] as String),
          trailing: IconButton(
            tooltip: 'Убрать вложение',
            onPressed: !model.editable
                ? null
                : () => model.edit((d) => d.attachments.removeAt(i)),
            icon: const Icon(Icons.close),
          ),
        ),
      if (model.uploading) ...[
        const Text('Подготавливаем и загружаем файл…'),
        TextButton(
          onPressed: model.cancelUpload,
          child: const Text('Отменить загрузку'),
        ),
      ] else
        Wrap(
          spacing: 8,
          children: [
            for (final (source, label) in [
              (MediaSource.file, 'Прикрепить файл'),
              (MediaSource.photos, 'Фото'),
              (MediaSource.camera, 'Камера'),
            ])
              TextButton(
                onPressed: !model.editable || model.local == null
                    ? null
                    : () => model.attach(source),
                child: Text(label),
              ),
          ],
        ),
    ],
  );
  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: model,
    builder: (context, _) {
      final d = model.data,
          t = AppTypography.of(context),
          amount = d.amountMinor;
      return PopScope(
        canPop: leaving,
        onPopInvokedWithResult: (didPop, _) {
          if (!didPop) back();
        },
        child: Scaffold(
          appBar: AppBar(
            title: const Text('Командировка', maxLines: 3),
            toolbarHeight:
                64 * MediaQuery.textScalerOf(context).scale(1).clamp(1, 3),
            leading: BackButton(onPressed: back),
          ),
          body: SafeArea(
            top: false,
            child: !model.ready
                ? const SingleChildScrollView(
                    padding: EdgeInsets.all(20),
                    child: AppStatePanel(ContentState.permissionDenied),
                  )
                : ListView(
                    key: ValueKey(review ? 'trip-review' : 'trip-form'),
                    controller: _scroll,
                    padding: EdgeInsets.all(
                      AppSpacing.pageInset(MediaQuery.sizeOf(context).width),
                    ),
                    children: [
                      Text(
                        review
                            ? 'Проверка командировки'
                            : model.record.entityId == null
                            ? 'Новая командировка'
                            : 'Редактирование командировки',
                        style: t.sectionTitle,
                      ),
                      const SizedBox(height: 16),
                      if (model.loading)
                        const AppCard(
                          child: Column(
                            children: [
                              SizedBox(height: 24),
                              LinearProgressIndicator(),
                              SizedBox(height: 16),
                              Text('Загружаем данные командировки…'),
                              SizedBox(height: 24),
                            ],
                          ),
                        )
                      else ...[
                        if (model.failure != null) ...[
                          AppStatePanel(switch (model.failure!.kind) {
                            ApiErrorKind.network ||
                            ApiErrorKind.timeout => ContentState.offline,
                            ApiErrorKind.forbidden =>
                              ContentState.permissionDenied,
                            ApiErrorKind.conflict =>
                              ContentState.versionConflict,
                            _ => ContentState.error,
                          }),
                          Text(model.failure!.message),
                          if (!model.loaded)
                            TextButton(
                              onPressed: () async {
                                await model.load();
                                if (mounted) setState(() => revision++);
                              },
                              child: const Text('Повторить загрузку'),
                            )
                          else
                            TextButton(
                              onPressed: model.busy
                                  ? null
                                  : model.blocked
                                  ? null
                                  : model.refreshPeople,
                              child: const Text(
                                'Повторить обновление участников',
                              ),
                            ),
                          if (model.record.entityId != null)
                            TextButton(
                              onPressed: model.busy ? null : reload,
                              child: const Text('Открыть серверную версию'),
                            ),
                          const SizedBox(height: 16),
                        ],
                        if (model.localFailure != null) ...[
                          Text(model.localFailure!.message),
                          TextButton(
                            onPressed: model.persist,
                            child: const Text('Повторить локальное сохранение'),
                          ),
                        ],
                        if (model.local == null)
                          const Text(
                            'Защищённое хранилище недоступно. Сохранение и выбор файлов отключены.',
                          ),
                        if (model.loaded) ...[
                          if (!review) ...[
                            field(
                              'Направление',
                              d.destination,
                              (v) => d.destination = v,
                              multiline: true,
                            ),
                            field(
                              'Цель командировки',
                              d.purpose,
                              (v) => d.purpose = v,
                              multiline: true,
                            ),
                            const Text('Даты в формате ГГГГ-ММ-ДД.'),
                            const SizedBox(height: 16),
                            field(
                              'Начало',
                              d.start,
                              (v) => d.start = v,
                              hint: 'ГГГГ-ММ-ДД',
                            ),
                            field(
                              'Окончание',
                              d.end,
                              (v) => d.end = v,
                              hint: 'ГГГГ-ММ-ДД',
                            ),
                            if (d.days > 0) ...[
                              Text(
                                'Календарных дней: ${d.days}, включая начало и окончание.',
                              ),
                              const SizedBox(height: 16),
                            ],
                            participants(),
                            const SizedBox(height: 16),
                            Text(
                              'Подразделение: ${model.people.where((p) => p['id'] == d.personId).firstOrNull?['department'] ?? 'Недоступно'}',
                            ),
                            const SizedBox(height: 16),
                            field(
                              'Регион расходов',
                              d.region,
                              (v) => d.region = v,
                            ),
                            field(
                              'Комментарий',
                              d.comment,
                              (v) => d.comment = v,
                              multiline: true,
                            ),
                            expenses(),
                            files(),
                          ] else ...[
                            AppCard(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  Text(
                                    d.destination.isEmpty
                                        ? 'Направление не заполнено'
                                        : d.destination,
                                    style: t.itemTitle,
                                  ),
                                  const SizedBox(height: 12),
                                  Text(
                                    d.purpose.isEmpty
                                        ? 'Цель не заполнена'
                                        : d.purpose,
                                  ),
                                  const SizedBox(height: 12),
                                  Text(
                                    'Период: ${d.start.isEmpty ? 'Не указан' : d.start} — ${d.end.isEmpty ? 'Не указан' : d.end}',
                                  ),
                                  if (d.days > 0)
                                    Text('Календарных дней: ${d.days}'),
                                  const SizedBox(height: 16),
                                  Text(
                                    'Участники · ${d.participantIds.length}',
                                    style: t.itemTitle,
                                  ),
                                  for (final id in d.participantIds)
                                    Text(
                                      '${personName(id)}${d.unavailableIds.contains(id) ? ' · недоступен' : ''}',
                                    ),
                                  const SizedBox(height: 16),
                                  for (final (i, line) in d.lines.indexed)
                                    Padding(
                                      padding: const EdgeInsets.only(bottom: 8),
                                      child: Text(
                                        '${i + 1}. ${line.name} · ${line.quantity} · ${line.minor == null ? 'Проверьте сумму' : minorText(line.minor!)} ₸',
                                      ),
                                    ),
                                  if (d.employeeBudgets)
                                    for (final employee in d.employees) ...[
                                      Text(
                                        'Бюджет: ${personName(employee.personId)}',
                                      ),
                                      for (final entry in tripCosts.entries)
                                        Text(
                                          '${entry.value}: ${employee.costs[entry.key]} ₸',
                                        ),
                                    ],
                                  if (d.comment.isNotEmpty) ...[
                                    const SizedBox(height: 16),
                                    Text(d.comment),
                                  ],
                                  const SizedBox(height: 16),
                                  Text('Вложений: ${d.attachments.length}'),
                                  for (final file in d.attachments)
                                    Text(file['originalName'] as String),
                                ],
                              ),
                            ),
                            const SizedBox(height: 16),
                            TextButton(
                              onPressed: model.busy
                                  ? null
                                  : () => showReview(false),
                              child: const Text('Вернуться к исправлению'),
                            ),
                          ],
                          const SizedBox(height: 16),
                          Text('Итого', style: t.secondary),
                          Text(
                            amount == null
                                ? 'Проверьте расходы'
                                : '${minorText(amount)} ₸',
                            style: amount == null ? t.body : t.amount,
                          ),
                          if (d.employeeBudgets && d.lines.isNotEmpty)
                            Text(
                              'По персональным бюджетам: ${d.employeeMinor == null ? 'Проверьте суммы' : minorText(d.employeeMinor!)} ₸',
                            ),
                          const SizedBox(height: 16),
                          const Text(
                            'Это заявка на командировку. Билеты и гостиницы не бронируются; согласование и календарь подтверждаются сервером.',
                          ),
                        ],
                        for (final issue in model.issues)
                          Padding(
                            padding: const EdgeInsets.symmetric(vertical: 8),
                            child: Semantics(
                              liveRegion: true,
                              child: Text(issue),
                            ),
                          ),
                        if (model.notice != null)
                          Padding(
                            padding: const EdgeInsets.symmetric(vertical: 16),
                            child: Text(model.notice!),
                          ),
                        if (model.preview && review) ...[
                          const Text(
                            'Готовность подтверждена сервером для сохранённой версии.',
                          ),
                          for (final name in model.route)
                            Text('Согласующий: $name'),
                          const SizedBox(height: 16),
                          const AppButton(
                            label: 'Подписать и отправить',
                            onPressed: null,
                          ),
                          const Text(
                            'Мобильная ЭЦП станет доступна после подключения сервиса подписи. Командировка остаётся черновиком.',
                          ),
                        ],
                        const SizedBox(height: 24),
                        TextButton(
                          onPressed: !model.editable || model.local == null
                              ? null
                              : () => model.save(),
                          child: Text(
                            model.busy ? 'Сохраняем…' : 'Сохранить черновик',
                          ),
                        ),
                        if (!model.preview || !review)
                          AppButton(
                            label: review
                                ? 'Проверить и продолжить'
                                : 'Продолжить',
                            onPressed: !model.editable
                                ? null
                                : () async {
                                    if (!review) {
                                      showReview(true);
                                    } else {
                                      await model.save(continueToPreview: true);
                                    }
                                  },
                          ),
                      ],
                      const SizedBox(height: 24),
                    ],
                  ),
          ),
        ),
      );
    },
  );
  @override
  void dispose() {
    _scroll.dispose();
    model.dispose();
    super.dispose();
  }
}
