import 'package:flutter/material.dart';
import '../../core/local_data/local_models.dart';
import '../../core/local_data/media_repository.dart';
import '../../core/session/session_controller.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/theme/app_typography.dart';
import '../../shared/widgets/app_components.dart';
import 'letter_controller.dart';
import 'letter_model.dart';
import 'letter_templates.dart';

class LetterView extends StatefulWidget {
  const LetterView({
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
  final LetterLocalStore? local;
  @override
  State<LetterView> createState() => _LetterViewState();
}

class _LetterViewState extends State<LetterView> {
  late final LetterController model;
  int section = 0, formRevision = 0;
  bool leaving = false;
  @override
  void initState() {
    super.initState();
    model = LetterController(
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
    if (section > 0) {
      setState(() => section--);
      return;
    }
    model.cancelUpload();
    await model.persist();
    if (!mounted) return;
    if (model.localFailure != null && model.dirty) {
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

  Widget field(
    String label,
    String value,
    ValueChanged<String> onChange, {
    bool multiline = false,
    bool number = false,
  }) => Padding(
    padding: const EdgeInsets.only(bottom: 16),
    child: TextFormField(
      key: ValueKey('$formRevision:$label'),
      initialValue: value,
      enabled: model.editable,
      minLines: multiline ? 3 : 1,
      maxLines: multiline ? null : 1,
      keyboardType: number
          ? const TextInputType.numberWithOptions(decimal: true)
          : multiline
          ? TextInputType.multiline
          : TextInputType.text,
      decoration: InputDecoration(labelText: label, alignLabelWithHint: true),
      onChanged: (v) => model.edit((_) => onChange(v)),
    ),
  );
  Widget peoplePicker({LetterLine? line}) {
    final selected = line?.personId ?? model.data.personId;
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: DropdownButtonFormField<String>(
        key: ValueKey(
          'person:$formRevision:${line == null ? 'main' : model.data.lines.indexOf(line)}:$selected',
        ),
        initialValue: model.people.any((v) => v['id'] == selected)
            ? selected
            : null,
        isExpanded: true,
        decoration: InputDecoration(
          labelText: line == null ? 'Сотрудник' : 'Сотрудник в строке',
        ),
        items: model.people
            .map(
              (p) => DropdownMenuItem(
                value: p['id'],
                child: Text(
                  p['name']!,
                  maxLines: 3,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
            )
            .toList(),
        onChanged:
            !model.editable || (line == null && model.record.entityId != null)
            ? null
            : (id) => model.edit((d) {
                if (line != null) {
                  line.personId = id!;
                } else {
                  d.personId = id!;
                  d.departmentId = model.people.firstWhere(
                    (p) => p['id'] == id,
                  )['departmentId']!;
                }
              }),
      ),
    );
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
    if (mounted) setState(() => formRevision++);
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: model,
    builder: (context, _) {
      final d = model.data, t = AppTypography.of(context);
      final largeText = MediaQuery.textScalerOf(context).scale(17) > 25.5;
      return PopScope(
        canPop: leaving,
        onPopInvokedWithResult: (didPop, _) {
          if (!didPop) back();
        },
        child: Scaffold(
          appBar: AppBar(
            title: const Text('Служебное письмо', maxLines: 3),
            toolbarHeight:
                64 * MediaQuery.textScalerOf(context).scale(1).clamp(1, 3),
            leading: BackButton(onPressed: back),
          ),
          body: SafeArea(
            top: false,
            child: !model.ready
                ? const AppStatePanel(ContentState.permissionDenied)
                : ListView(
                    padding: EdgeInsets.all(
                      AppSpacing.pageInset(MediaQuery.sizeOf(context).width),
                    ),
                    children: [
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          for (final (i, label) in [
                            'Основание',
                            'Расходы и файлы',
                            'Проверка',
                          ].indexed)
                            if (largeText)
                              SizedBox(
                                width: double.infinity,
                                child: Semantics(
                                  selected: section == i,
                                  child: OutlinedButton(
                                    style: OutlinedButton.styleFrom(
                                      minimumSize: const Size(0, 48),
                                      padding: const EdgeInsets.all(12),
                                      backgroundColor: section == i
                                          ? AppColors.of(context).surfaceSoft
                                          : null,
                                    ),
                                    onPressed: model.busy
                                        ? null
                                        : () => setState(() => section = i),
                                    child: Row(
                                      children: [
                                        if (section == i) ...[
                                          const Icon(Icons.check),
                                          const SizedBox(width: 8),
                                        ],
                                        Expanded(
                                          child: Text('${i + 1}. $label'),
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              )
                            else
                              ChoiceChip(
                                label: Text('${i + 1}. $label'),
                                selected: section == i,
                                onSelected: model.busy
                                    ? null
                                    : (_) => setState(() => section = i),
                              ),
                        ],
                      ),
                      const SizedBox(height: 24),
                      if (model.loading)
                        const AppCard(
                          child: Column(
                            children: [
                              SizedBox(height: 24),
                              LinearProgressIndicator(),
                              SizedBox(height: 24),
                              Text('Загружаем данные формы…'),
                              SizedBox(height: 24),
                            ],
                          ),
                        )
                      else ...[
                        if (model.failure != null) ...[
                          Text(model.failure!.message, style: t.secondary),
                          if (!model.loaded)
                            TextButton(
                              onPressed: () async {
                                await model.load();
                                if (mounted) setState(() => formRevision++);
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
                        if (model.loaded && section == 0) ...[
                          if (model.people.isEmpty)
                            const Text(
                              'Доступных сотрудников с подразделением нет. Проверьте свой профиль и права, затем повторите загрузку.',
                            ),
                          Text('Основание', style: t.sectionTitle),
                          const SizedBox(height: 16),
                          DropdownButtonFormField<String>(
                            key: ValueKey(
                              'template:$formRevision:${d.templateId}',
                            ),
                            isExpanded: true,
                            initialValue: d.templateId.isEmpty
                                ? null
                                : d.templateId,
                            decoration: const InputDecoration(
                              labelText: 'Шаблон письма',
                            ),
                            items: letterTemplates
                                .map(
                                  (v) => DropdownMenuItem(
                                    value: v['id'] as String,
                                    child: Text(v['title'] as String),
                                  ),
                                )
                                .toList(),
                            onChanged: !model.editable
                                ? null
                                : (id) {
                                    model.edit((d) {
                                      d.templateId = id!;
                                      d.values = {};
                                      d.subject =
                                          d.template!['subject'] as String;
                                    });
                                    setState(() => formRevision++);
                                  },
                          ),
                          const SizedBox(height: 16),
                          peoplePicker(),
                          Text(
                            'Подразделение: ${model.people.where((v) => v['id'] == d.personId).firstOrNull?['department'] ?? 'Недоступно — выберите сотрудника'}',
                            style: t.secondary,
                          ),
                          const SizedBox(height: 16),
                          field('Тема', d.subject, (v) => d.subject = v),
                          for (final f in d.fields)
                            field(
                              f['label'] as String,
                              d.values[f['key']] ?? '',
                              (v) => d.values[f['key'] as String] = v,
                            ),
                          field(
                            d.template == null
                                ? 'Содержание'
                                : 'Дополнение к письму',
                            d.extra,
                            (v) => d.extra = v,
                            multiline: true,
                          ),
                          ExpansionTile(
                            title: const Text('Текст письма'),
                            children: [
                              Padding(
                                padding: const EdgeInsets.all(16),
                                child: SelectableText(
                                  d.content.isEmpty
                                      ? 'Заполните содержание письма.'
                                      : d.content,
                                ),
                              ),
                            ],
                          ),
                        ],
                        if (model.loaded && section == 1) ...[
                          Text('Расходы и файлы', style: t.sectionTitle),
                          const SizedBox(height: 16),
                          field(
                            'Регион расходов',
                            d.region,
                            (v) => d.region = v,
                          ),
                          if (d.lines.isEmpty)
                            const Text(
                              'Расходы не добавлены. Для письма без расходов строки не нужны.',
                            ),
                          for (final (i, line) in d.lines.indexed)
                            AppCard(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  Text('Строка ${i + 1}', style: t.itemTitle),
                                  const SizedBox(height: 16),
                                  DropdownButtonFormField<String>(
                                    key: ValueKey(
                                      'line-type:$formRevision:$i:${line.lineType}',
                                    ),
                                    initialValue: line.lineType,
                                    isExpanded: true,
                                    decoration: const InputDecoration(
                                      labelText: 'Вид строки',
                                    ),
                                    items: const [
                                      DropdownMenuItem(
                                        value: 'ITEM',
                                        child: Text('Товар или услуга'),
                                      ),
                                      DropdownMenuItem(
                                        value: 'PERSON',
                                        child: Text('Сотрудник'),
                                      ),
                                    ],
                                    onChanged: !model.editable
                                        ? null
                                        : (v) => model.edit((_) {
                                            line.lineType = v!;
                                            if (v == 'ITEM') line.personId = '';
                                          }),
                                  ),
                                  const SizedBox(height: 16),
                                  if (line.lineType == 'PERSON')
                                    peoplePicker(line: line),
                                  field(
                                    'Наименование ${i + 1}',
                                    line.name,
                                    (v) => line.name = v,
                                  ),
                                  field(
                                    'Количество ${i + 1}',
                                    line.quantity,
                                    (v) => line.quantity = v,
                                    number: true,
                                  ),
                                  field(
                                    'Цена, ₸ ${i + 1}',
                                    line.price,
                                    (v) => line.price = v,
                                    number: true,
                                  ),
                                  if (line.price.trim().isEmpty)
                                    field(
                                      'Сумма без цены, ₸ ${i + 1}',
                                      line.total,
                                      (v) => line.total = v,
                                      number: true,
                                    ),
                                  Text(
                                    line.minor == null
                                        ? 'Проверьте количество и сумму (до двух знаков после запятой).'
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
                                            model.edit(
                                              (d) => d.lines.removeAt(i),
                                            );
                                            setState(() => formRevision++);
                                          },
                                    child: const Text('Удалить строку'),
                                  ),
                                ],
                              ),
                            ),
                          TextButton(
                            onPressed: !model.editable
                                ? null
                                : () => model.edit(
                                    (d) => d.lines.add(LetterLine()),
                                  ),
                            child: const Text('Добавить расход'),
                          ),
                          Text(
                            'Итого: ${minorText(d.totalMinor)} ₸',
                            style: t.sectionTitle,
                          ),
                          const SizedBox(height: 24),
                          const Text('Вложения · до 20 МБ на файл'),
                          for (final (i, file) in d.attachments.indexed)
                            ListTile(
                              contentPadding: EdgeInsets.zero,
                              title: Text(file['originalName'] as String),
                              trailing: IconButton(
                                tooltip: 'Убрать вложение',
                                onPressed: !model.editable
                                    ? null
                                    : () => model.edit(
                                        (d) => d.attachments.removeAt(i),
                                      ),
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
                                    onPressed:
                                        !model.editable || model.local == null
                                        ? null
                                        : () => model.attach(source),
                                    child: Text(label),
                                  ),
                              ],
                            ),
                          if (model.local == null)
                            const Text(
                              'Защищённое хранилище недоступно. Выбор файлов и сохранение отключены.',
                            ),
                        ],
                        if (model.loaded && section == 2) ...[
                          Text('Проверка', style: t.sectionTitle),
                          const SizedBox(height: 16),
                          Text(
                            d.subject.isEmpty ? 'Тема не заполнена' : d.subject,
                            style: t.itemTitle,
                          ),
                          const SizedBox(height: 12),
                          SelectableText(
                            d.content.isEmpty
                                ? 'Содержание не заполнено'
                                : d.content,
                          ),
                          const SizedBox(height: 16),
                          Text(
                            'Итого: ${minorText(d.totalMinor)} ₸ · Вложений: ${d.attachments.length}',
                          ),
                          for (final (i, line) in d.lines.indexed)
                            Padding(
                              padding: const EdgeInsets.only(top: 12),
                              child: Text(
                                '${i + 1}. ${line.name} · ${line.quantity} · ${line.minor == null ? 'Проверьте сумму' : minorText(line.minor!)} ₸',
                              ),
                            ),
                          for (final file in d.attachments)
                            Padding(
                              padding: const EdgeInsets.only(top: 8),
                              child: Text(file['originalName'] as String),
                            ),
                          for (final issue in model.issues)
                            Padding(
                              padding: const EdgeInsets.only(top: 12),
                              child: Text(issue),
                            ),
                          if (model.preview) ...[
                            const SizedBox(height: 24),
                            const Text(
                              'Готовность подтверждена сервером. Предпросмотр сохранённой версии.',
                            ),
                            for (final name in model.route)
                              Text('Согласующий: $name'),
                            const SizedBox(height: 16),
                            const AppButton(
                              label: 'Подписать и отправить',
                              onPressed: null,
                            ),
                            const Text(
                              'Мобильная ЭЦП станет доступна после подключения сервиса подписи. Письмо остаётся черновиком.',
                            ),
                            TextButton(
                              onPressed: () => setState(() => section = 0),
                              child: const Text('Вернуться к исправлению'),
                            ),
                          ],
                        ],
                        if (model.notice != null)
                          Padding(
                            padding: const EdgeInsets.symmetric(vertical: 16),
                            child: Semantics(
                              liveRegion: true,
                              child: Text(model.notice!),
                            ),
                          ),
                        const SizedBox(height: 24),
                        TextButton(
                          onPressed: !model.editable || model.local == null
                              ? null
                              : () => model.save(),
                          child: Text(
                            model.busy ? 'Сохраняем…' : 'Сохранить черновик',
                          ),
                        ),
                        AppButton(
                          label: section < 2
                              ? 'Продолжить'
                              : 'Проверить и продолжить',
                          onPressed: !model.editable
                              ? null
                              : () async {
                                  if (section < 2) {
                                    setState(() => section++);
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
    model.dispose();
    super.dispose();
  }
}
