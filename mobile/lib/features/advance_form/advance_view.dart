import 'package:flutter/material.dart';
import '../../core/local_data/local_models.dart';
import '../../core/local_data/media_repository.dart';
import '../../core/network/api_client.dart';
import '../../core/session/session_controller.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/theme/app_typography.dart';
import '../../shared/widgets/app_components.dart';
import '../document_creation/document_form_controller.dart';
import 'advance_controller.dart';
import 'advance_model.dart';

class AdvanceView extends StatefulWidget {
  const AdvanceView({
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
  State<AdvanceView> createState() => _AdvanceViewState();
}

class _AdvanceViewState extends State<AdvanceView> {
  late final AdvanceController model;
  bool review = false, leaving = false;
  final _scroll = ScrollController(keepScrollOffset: false);
  int revision = 0;
  @override
  void initState() {
    super.initState();
    model = AdvanceController(
      widget.session,
      initial: widget.initial,
      serverId: widget.serverId,
      local: widget.local,
      onSaved: widget.onSaved,
    );
    model.load();
  }

  Future<void> back() async {
    if (leaving || model.busy) return;
    if (review) {
      showReview(false);
      return;
    }
    model.cancelUpload();
    await model.persist();
    if (!mounted) return;
    if (model.dirty && model.localFailure != null) {
      final leave = await showDialog<bool>(
        context: context,
        builder: (c) => AlertDialog(
          title: const Text('Изменения не сохранены на устройстве'),
          content: const Text(
            'Остаться и повторить сохранение или выйти с потерей несохранённых изменений?',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(c, false),
              child: const Text('Остаться'),
            ),
            TextButton(
              onPressed: () => Navigator.pop(c, true),
              child: const Text('Выйти'),
            ),
          ],
        ),
      );
      if (leave != true || !mounted) return;
    }
    setState(() => leaving = true);
    widget.onBack();
  }

  Future<void> reload() async {
    final yes = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Открыть серверную версию?'),
        content: const Text(
          'Текущие правки будут заменены актуальными данными сервера.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(c, false),
            child: const Text('Отмена'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(c, true),
            child: const Text('Открыть'),
          ),
        ],
      ),
    );
    if (yes != true || !mounted) return;
    await model.reloadServer();
    if (mounted) setState(() => revision++);
  }

  void showReview(bool value) {
    FocusScope.of(context).unfocus();
    if (_scroll.hasClients) _scroll.jumpTo(0);
    setState(() => review = value);
  }

  Widget field(
    String label,
    String value,
    ValueChanged<String> changed, {
    bool multiline = false,
    bool money = false,
    bool disabled = false,
    String? hint,
  }) => Padding(
    padding: const EdgeInsets.only(bottom: 16),
    child: TextFormField(
      key: ValueKey('$revision:$label'),
      initialValue: value,
      enabled: model.editable && !disabled,
      minLines: multiline ? 3 : 1,
      maxLines: multiline ? null : 1,
      keyboardType: money
          ? const TextInputType.numberWithOptions(decimal: true)
          : multiline
          ? TextInputType.multiline
          : TextInputType.text,
      decoration: InputDecoration(
        labelText: label,
        hintText: hint,
        alignLabelWithHint: true,
      ),
      onChanged: (v) => model.edit((_) => changed(v)),
    ),
  );
  Widget personPicker({DocumentLine? line}) {
    final selected = line?.personId ?? model.data.personId;
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: DropdownButtonFormField<String>(
        key: ValueKey(
          'person:$revision:${line == null ? 'main' : model.data.lines.indexOf(line)}:$selected',
        ),
        initialValue: model.people.any((v) => v['id'] == selected)
            ? selected
            : null,
        isExpanded: true,
        itemHeight: null,
        decoration: InputDecoration(
          labelText: line == null ? 'Сотрудник' : 'Сотрудник статьи',
          helperText: MediaQuery.textScalerOf(context).scale(17) > 25.5
              ? (model.people
                    .where((p) => p['id'] == selected)
                    .firstOrNull?['name'])
              : null,
          helperMaxLines: 8,
        ),
        selectedItemBuilder: (context) => model.people
            .map(
              (p) => Align(
                alignment: Alignment.centerLeft,
                child: Text(
                  p['name']!,
                  maxLines: 3,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
            )
            .toList(),
        items: model.people
            .map(
              (p) => DropdownMenuItem(value: p['id'], child: Text(p['name']!)),
            )
            .toList(),
        onChanged:
            !model.editable || (line == null && model.record.entityId != null)
            ? null
            : (v) => model.edit((d) {
                if (line != null) {
                  line.personId = v!;
                } else {
                  d.personId = v!;
                  d.departmentId = model.people.firstWhere(
                    (p) => p['id'] == v,
                  )['departmentId']!;
                }
              }),
      ),
    );
  }

  Widget expenses() => ExpansionTile(
    key: const ValueKey('advance-expenses'),
    title: Text('Статьи расходов · ${model.data.lines.length}'),
    children: [
      const Padding(
        padding: EdgeInsets.all(16),
        child: Text(
          'Необязательно. Если добавить статьи, сумма заявки рассчитывается по ним. После удаления всех статей снова используется сумма, введённая вручную.',
        ),
      ),
      for (final (i, line) in model.data.lines.indexed)
        Padding(
          padding: const EdgeInsets.only(bottom: 16),
          child: AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'Статья ${i + 1}',
                  style: AppTypography.of(context).itemTitle,
                ),
                const SizedBox(height: 16),
                DropdownButtonFormField<String>(
                  key: ValueKey('kind:$revision:$i:${line.lineType}'),
                  initialValue: line.lineType,
                  isExpanded: true,
                  decoration: const InputDecoration(labelText: 'Вид статьи'),
                  items: const [
                    DropdownMenuItem(
                      value: 'ITEM',
                      child: Text('Товар или услуга'),
                    ),
                    DropdownMenuItem(value: 'PERSON', child: Text('Сотрудник')),
                  ],
                  onChanged: !model.editable
                      ? null
                      : (v) => model.edit((_) {
                          line.lineType = v!;
                          if (v == 'ITEM') line.personId = '';
                        }),
                ),
                const SizedBox(height: 16),
                if (line.lineType == 'PERSON') personPicker(line: line),
                field('Наименование ${i + 1}', line.name, (v) => line.name = v),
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
                      ? 'Проверьте количество и сумму.'
                      : 'Сумма: ${minorText(line.minor!)} ₸',
                ),
                const SizedBox(height: 16),
                field(
                  'Комментарий к статье ${i + 1}',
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
                  child: const Text('Удалить статью'),
                ),
              ],
            ),
          ),
        ),
      TextButton(
        onPressed: !model.editable
            ? null
            : () => model.edit((d) => d.lines.add(DocumentLine())),
        child: const Text('Добавить статью'),
      ),
    ],
  );
  Widget files() => ExpansionTile(
    key: const ValueKey('advance-files'),
    title: Text('Вложения · ${model.data.attachments.length}'),
    children: [
      const Padding(
        padding: EdgeInsets.all(16),
        child: Text(
          'Необязательно. До 20 МБ на файл. Выбор файла запускает его загрузку; отправка заявки выполняется отдельно.',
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
            title: const Text('Заявка на аванс', maxLines: 3),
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
                    key: ValueKey(review ? 'advance-review' : 'advance-form'),
                    controller: _scroll,
                    padding: EdgeInsets.all(
                      AppSpacing.pageInset(MediaQuery.sizeOf(context).width),
                    ),
                    children: [
                      Text(
                        review ? 'Проверка заявки' : 'Новая заявка',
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
                              Text('Загружаем данные заявки…'),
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
                            'Защищённое хранилище недоступно. Сохранение заявки и выбор файлов отключены.',
                          ),
                        if (model.loaded && !review) ...[
                          if (model.people.isEmpty) ...[
                            const Text(
                              'Доступных сотрудников с подразделением нет. Проверьте профиль и права.',
                            ),
                            TextButton(
                              onPressed: model.load,
                              child: const Text('Обновить данные'),
                            ),
                          ],
                          if (d.lines.isEmpty)
                            field(
                              'Сумма, ₸',
                              d.amount,
                              (v) => d.amount = v,
                              money: true,
                            )
                          else ...[
                            Text(
                              '${amount == null ? 'Проверьте статьи' : minorText(amount)} ₸',
                              style: amount == null ? t.secondary : t.amount,
                            ),
                            const Text(
                              'Сумма рассчитывается по статьям расходов.',
                            ),
                            const SizedBox(height: 16),
                          ],
                          field(
                            'Назначение аванса',
                            d.purpose,
                            (v) => d.purpose = v,
                            multiline: true,
                          ),
                          personPicker(),
                          Text(
                            'Подразделение: ${model.people.where((p) => p['id'] == d.personId).firstOrNull?['department'] ?? 'Недоступно'}',
                            style: t.secondary,
                          ),
                          const SizedBox(height: 16),
                          const Text(
                            'Даты необязательны. Формат: ГГГГ-ММ-ДД. Будущая дата разрешена.',
                          ),
                          const SizedBox(height: 16),
                          field(
                            'Дата документа',
                            d.date,
                            (v) => d.date = v,
                            hint: 'ГГГГ-ММ-ДД',
                          ),
                          field(
                            'Срок возврата',
                            d.dueDate,
                            (v) => d.dueDate = v,
                            hint: 'ГГГГ-ММ-ДД',
                          ),
                          field(
                            'Регион расходов',
                            d.region,
                            (v) => d.region = v,
                          ),
                          expenses(),
                          files(),
                        ],
                        if (model.loaded && review) ...[
                          AppCard(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                Text('Запрашиваемая сумма', style: t.secondary),
                                Text(
                                  amount == null
                                      ? 'Не указана'
                                      : '${minorText(amount)} ₸',
                                  style: amount == null ? t.body : t.amount,
                                ),
                                const SizedBox(height: 16),
                                Text(
                                  d.purpose.isEmpty
                                      ? 'Назначение не заполнено'
                                      : d.purpose,
                                  style: t.body,
                                ),
                                const SizedBox(height: 16),
                                Text(
                                  'Сотрудник: ${model.people.where((p) => p['id'] == d.personId).firstOrNull?['name'] ?? 'Недоступен'}',
                                ),
                                Text(
                                  'Дата документа: ${d.date.isEmpty ? 'Не указана' : d.date}',
                                ),
                                Text(
                                  'Срок возврата: ${d.dueDate.isEmpty ? 'Не указан' : d.dueDate}',
                                ),
                                for (final (i, line) in d.lines.indexed)
                                  Padding(
                                    padding: const EdgeInsets.only(top: 12),
                                    child: Text(
                                      '${i + 1}. ${line.name} · ${line.minor == null ? 'Проверьте сумму' : minorText(line.minor!)} ₸',
                                    ),
                                  ),
                                const SizedBox(height: 16),
                                Text('Вложений: ${d.attachments.length}'),
                                for (final file in d.attachments)
                                  Text(file['originalName'] as String),
                              ],
                            ),
                          ),
                          const SizedBox(height: 16),
                          const Text(
                            'Согласованный аванс не означает выдачу денег. Фактическую выдачу регистрируют отдельной финансовой операцией.',
                          ),
                          TextButton(
                            onPressed: model.busy
                                ? null
                                : () => showReview(false),
                            child: const Text('Вернуться к исправлению'),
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
                            'Мобильная ЭЦП станет доступна после подключения сервиса подписи. Заявка остаётся черновиком.',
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
