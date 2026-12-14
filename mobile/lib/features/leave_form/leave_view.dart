import 'package:flutter/material.dart';
import '../../core/local_data/local_models.dart';
import '../../core/local_data/media_repository.dart';
import '../../core/network/api_client.dart';
import '../../core/session/session_controller.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/theme/app_typography.dart';
import '../../shared/widgets/app_components.dart';
import '../document_creation/document_form_controller.dart';
import 'leave_controller.dart';
import 'leave_model.dart';

class LeaveView extends StatefulWidget {
  const LeaveView({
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
  State<LeaveView> createState() => _LeaveViewState();
}

class _LeaveViewState extends State<LeaveView> {
  late final LeaveController model;
  final _scroll = ScrollController(keepScrollOffset: false);
  bool review = false, leaving = false;
  int revision = 0;
  @override
  void initState() {
    super.initState();
    model = LeaveController(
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
      final yes = await showDialog<bool>(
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
      if (yes != true || !mounted) return;
    }
    setState(() => leaving = true);
    widget.onBack();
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

  String get organization {
    final current = model.people
        .where((p) => p['id'] == model.data.personId)
        .firstOrNull?['organization'];
    return current?.isNotEmpty == true ? current! : model.data.organization;
  }

  Future<void> save({bool check = false}) async {
    model.data.organization = organization;
    await model.save(continueToPreview: check);
  }

  Widget field(
    String label,
    String value,
    ValueChanged<String> change, {
    bool multiline = false,
    String? hint,
  }) => Padding(
    padding: const EdgeInsets.only(bottom: 16),
    child: TextFormField(
      key: ValueKey('$revision:$label'),
      initialValue: value,
      enabled: model.editable && model.data.supported,
      minLines: multiline ? 3 : 1,
      maxLines: multiline ? null : 1,
      decoration: InputDecoration(
        labelText: label,
        hintText: hint,
        alignLabelWithHint: true,
      ),
      keyboardType: multiline ? TextInputType.multiline : TextInputType.text,
      onChanged: (v) => model.edit((_) => change(v)),
    ),
  );
  Widget personPicker() {
    final selected = model.data.personId;
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: DropdownButtonFormField<String>(
        key: ValueKey('person:$revision:$selected'),
        isExpanded: true,
        itemHeight: null,
        initialValue: model.people.any((p) => p['id'] == selected)
            ? selected
            : null,
        decoration: InputDecoration(
          labelText: 'Сотрудник',
          helperText: MediaQuery.textScalerOf(context).scale(17) > 25.5
              ? (model.people
                    .where((p) => p['id'] == selected)
                    .firstOrNull?['name'])
              : null,
          helperMaxLines: 8,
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
            !model.editable ||
                model.record.entityId != null ||
                !model.data.supported
            ? null
            : (v) => model.edit((d) {
                final p = model.people.firstWhere((p) => p['id'] == v);
                d.personId = v!;
                d.departmentId = p['departmentId']!;
                d.organization = p['organization'] ?? '';
              }),
      ),
    );
  }

  Widget order() {
    final linked = model.data.personnelOrder;
    if (linked == null) {
      return const Text(
        'Связанный приказ пока не указан сервером. Его подготовка относится к кадровому этапу.',
      );
    }
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            'Связанный приказ',
            style: AppTypography.of(context).sectionTitle,
          ),
          const SizedBox(height: 8),
          Text(linked.title),
          if (linked.number?.isNotEmpty == true) Text('№${linked.number}'),
          Text('Статус сервера: ${linked.status}'),
          const SizedBox(height: 12),
          const Text(
            'Существующий приказ не подтверждает актуальность основания. После исправления заявления кадровик должен сверить основание, вид и даты приказа.',
          ),
          const SizedBox(height: 8),
          const Text('Карточка приказа пока недоступна в приложении.'),
        ],
      ),
    );
  }

  Widget files() => ExpansionTile(
    key: const ValueKey('leave-files'),
    title: Text('Вложения · ${model.data.attachments.length}'),
    children: [
      const Padding(
        padding: EdgeInsets.all(16),
        child: Text(
          'Необязательно. До 20 МБ на файл. Выбор запускает загрузку файла, но не отправляет заявление.',
        ),
      ),
      for (final (i, file) in model.data.attachments.indexed)
        ListTile(
          title: Text(file['originalName'] as String),
          trailing: IconButton(
            tooltip: 'Убрать вложение',
            onPressed: !model.editable || !model.data.supported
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
                onPressed:
                    !model.editable ||
                        !model.data.supported ||
                        model.local == null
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
      final d = model.data, t = AppTypography.of(context);
      return PopScope(
        canPop: leaving,
        onPopInvokedWithResult: (didPop, _) {
          if (!didPop) back();
        },
        child: Scaffold(
          appBar: AppBar(
            title: const Text('Кадровое заявление', maxLines: 3),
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
                    key: ValueKey(review ? 'leave-review' : 'leave-form'),
                    controller: _scroll,
                    padding: EdgeInsets.all(
                      AppSpacing.pageInset(MediaQuery.sizeOf(context).width),
                    ),
                    children: [
                      Text(
                        review
                            ? 'Проверка заявления'
                            : model.record.entityId != null
                            ? 'Редактирование заявления'
                            : 'Новое заявление',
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
                              Text('Загружаем данные заявления…'),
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
                            'Защищённое хранилище недоступно. Сохранение и выбор файлов отключены.',
                          ),
                        if (model.loaded) ...[
                          if (!d.supported) ...[
                            Text(
                              'Вид заявления «${d.kind}» не поддерживается этой формой. Данные сохранены без преобразования.',
                            ),
                            const SizedBox(height: 16),
                          ],
                          if (d.returnedReason != null) ...[
                            Text(
                              'Причина возврата: ${d.returnedReason}',
                              style: t.body,
                            ),
                            const SizedBox(height: 16),
                          ],
                          if (!review) ...[
                            if (model.people.isEmpty) ...[
                              const Text(
                                'Доступных сотрудников с подразделением нет. Проверьте профиль и права.',
                              ),
                              TextButton(
                                onPressed: model.load,
                                child: const Text('Обновить данные'),
                              ),
                            ],
                            DropdownButtonFormField<String>(
                              key: ValueKey('kind:$revision:${d.kind}'),
                              isExpanded: true,
                              itemHeight: null,
                              initialValue: d.supported ? d.kind : null,
                              decoration: const InputDecoration(
                                labelText: 'Вид заявления',
                              ),
                              items: leaveKinds.entries
                                  .map(
                                    (e) => DropdownMenuItem(
                                      value: e.key,
                                      child: Text(
                                        e.value,
                                        maxLines: 3,
                                        overflow: TextOverflow.ellipsis,
                                      ),
                                    ),
                                  )
                                  .toList(),
                              onChanged: !model.editable || !d.supported
                                  ? null
                                  : (v) {
                                      model.edit((d) => d.chooseKind(v!));
                                      setState(() => revision++);
                                    },
                            ),
                            const SizedBox(height: 8),
                            Text(
                              leaveKinds[d.kind] ?? d.kind,
                              style: t.secondary,
                            ),
                            const SizedBox(height: 16),
                            personPicker(),
                            Text(
                              'Подразделение: ${model.people.where((p) => p['id'] == d.personId).firstOrNull?['department'] ?? 'Недоступно'}',
                            ),
                            if (organization.isNotEmpty)
                              Text('Организация: $organization'),
                            const SizedBox(height: 16),
                            const Text('Даты в формате ГГГГ-ММ-ДД.'),
                            const SizedBox(height: 16),
                            field(
                              d.dismissal ? 'Дата увольнения' : 'Начало',
                              d.start,
                              (v) => d.start = v,
                              hint: 'ГГГГ-ММ-ДД',
                            ),
                            if (!d.dismissal)
                              field(
                                'Окончание',
                                d.end,
                                (v) => d.end = v,
                                hint: 'ГГГГ-ММ-ДД',
                              ),
                            if (!d.dismissal && d.days > 0) ...[
                              Text(
                                'Календарных дней: ${d.days}, включая начало и окончание.',
                                style: t.itemTitle,
                              ),
                              const SizedBox(height: 16),
                            ],
                            if (d.legacyText != null) ...[
                              const Text(
                                'Сохранённый текст отличается от текущего шаблона. Он сохранён целиком. После изменения дат проверьте и текст.',
                              ),
                              const SizedBox(height: 16),
                              field(
                                'Текст существующего заявления',
                                d.legacyText!,
                                (v) => d.legacyText = v,
                                multiline: true,
                              ),
                              TextButton(
                                onPressed: !model.editable
                                    ? null
                                    : () async {
                                        if (await confirm(
                                          'Собрать текст по датам?',
                                          'Существующий текст будет заменён текстом текущего шаблона.',
                                        )) {
                                          if (!mounted) return;
                                          model.edit((d) {
                                            d.legacyText = null;
                                            d.extra = '';
                                          });
                                          setState(() => revision++);
                                        }
                                      },
                                child: const Text('Собрать текст по датам'),
                              ),
                            ] else
                              field(
                                'Основание и дополнительные сведения',
                                d.extra,
                                (v) => d.extra = v,
                                multiline: true,
                              ),
                            files(),
                            const SizedBox(height: 16),
                          ],
                          AppCard(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                Text('Текст заявления', style: t.sectionTitle),
                                const SizedBox(height: 16),
                                Text(
                                  leaveKinds[d.kind] ?? d.kind,
                                  style: t.itemTitle,
                                ),
                                const SizedBox(height: 12),
                                if (review) ...[
                                  Text(
                                    'Сотрудник: ${model.people.where((p) => p['id'] == d.personId).firstOrNull?['name'] ?? 'Недоступен'}',
                                  ),
                                  if (organization.isNotEmpty)
                                    Text('Организация: $organization'),
                                  const SizedBox(height: 16),
                                ],
                                SelectableText(
                                  d.content.isEmpty
                                      ? 'Текст не заполнен'
                                      : d.content,
                                ),
                                if (review) ...[
                                  const SizedBox(height: 16),
                                  Text('Вложений: ${d.attachments.length}'),
                                  for (final file in d.attachments)
                                    Text(file['originalName'] as String),
                                ],
                              ],
                            ),
                          ),
                          const SizedBox(height: 16),
                          order(),
                          const SizedBox(height: 16),
                          const Text(
                            'Заявление не подтверждает отпуск или увольнение. Решение и связанный приказ определяются кадровым процессом на сервере.',
                          ),
                          if (review)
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
                            'Мобильная ЭЦП станет доступна после подключения сервиса подписи. Заявление остаётся черновиком.',
                          ),
                        ],
                        const SizedBox(height: 24),
                        TextButton(
                          onPressed:
                              !model.editable ||
                                  model.local == null ||
                                  !d.supported
                              ? null
                              : () => save(),
                          child: Text(
                            model.busy ? 'Сохраняем…' : 'Сохранить черновик',
                          ),
                        ),
                        if (!model.preview || !review)
                          AppButton(
                            label: review
                                ? 'Проверить и продолжить'
                                : 'Продолжить',
                            onPressed: !model.editable || !d.supported
                                ? null
                                : () async {
                                    if (!review) {
                                      showReview(true);
                                    } else {
                                      await save(check: true);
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
