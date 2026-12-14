import 'package:flutter/material.dart';
import '../../core/formatting/portal_time.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/theme/app_typography.dart';
import '../../shared/widgets/app_components.dart';
import '../documents/documents_model.dart';
import 'document_creation_controller.dart';
import 'document_drafts.dart';
import '../../core/local_data/local_models.dart';

const documentTypeDescriptions = {
  'LETTER': 'Обращение, служебная записка или письмо.',
  'ADVANCE': 'Запрос средств на рабочие расходы.',
  'LEAVE': 'Заявление на отпуск, увольнение или другое кадровое действие.',
  'TRIP': 'Цель, участники, даты и расходы командировки.',
  'HR_CHANGE': 'Кадровый приказ и оформление приёма сотрудника.',
};

class DocumentCreationView extends StatefulWidget {
  const DocumentCreationView({
    required this.controller,
    required this.onBack,
    this.onOpenLetter,
    this.onOpenAdvance,
    this.onOpenLeave,
    this.onOpenTrip,
    super.key,
  });
  final DocumentCreationController controller;
  final VoidCallback onBack;
  final ValueChanged<DraftRecord>? onOpenLetter;
  final ValueChanged<DraftRecord>? onOpenAdvance;
  final ValueChanged<DraftRecord>? onOpenLeave;
  final ValueChanged<DraftRecord>? onOpenTrip;
  @override
  State<DocumentCreationView> createState() => _DocumentCreationViewState();
}

class _DocumentCreationViewState extends State<DocumentCreationView> {
  DocumentCreationController get model => widget.controller;
  @override
  void initState() {
    super.initState();
    model.activate();
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: model,
    builder: (context, _) {
      final t = AppTypography.of(context),
          selected = model.selected,
          type = selected?.payload['type'] as String?;
      final open = type == 'LETTER'
          ? widget.onOpenLetter
          : type == 'ADVANCE'
          ? widget.onOpenAdvance
          : type == 'LEAVE'
          ? widget.onOpenLeave
          : type == 'TRIP'
          ? widget.onOpenTrip
          : null;
      return PopScope(
        canPop: Navigator.of(context).canPop(),
        onPopInvokedWithResult: (didPop, _) {
          if (!didPop) widget.onBack();
        },
        child: Scaffold(
          appBar: AppBar(
            title: const Text('Новый документ', maxLines: 3),
            toolbarHeight:
                64 * MediaQuery.textScalerOf(context).scale(1).clamp(1, 3),
            leading: BackButton(onPressed: widget.onBack),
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
                      padding: EdgeInsets.all(
                        AppSpacing.pageInset(MediaQuery.sizeOf(context).width),
                      ),
                      physics: const AlwaysScrollableScrollPhysics(),
                      children: [
                        Text('Выберите тип', style: t.sectionTitle),
                        const SizedBox(height: 8),
                        Text(
                          'Выбор не создаёт документ на сервере. Запись появится только после сохранения заполненной формы.',
                          style: t.secondary,
                        ),
                        const SizedBox(height: 16),
                        AppCard(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              for (final (index, entry)
                                  in model.types.indexed) ...[
                                if (index > 0) const Divider(),
                                AppRow(
                                  key: ValueKey('type:$entry'),
                                  title: documentTypes[entry]!,
                                  subtitle: documentTypeDescriptions[entry],
                                  onTap: !model.busy
                                      ? () => model.select(entry)
                                      : null,
                                  trailing: type == entry
                                      ? Text(
                                          'Выбрано',
                                          style: t.status.copyWith(
                                            color: AppColors.of(context).brand,
                                          ),
                                        )
                                      : null,
                                ),
                              ],
                            ],
                          ),
                        ),
                        if (selected != null) ...[
                          const SizedBox(height: 24),
                          AppCard(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                Text(
                                  documentTypes[type]!,
                                  style: t.sectionTitle,
                                ),
                                const SizedBox(height: 8),
                                Text(
                                  selected.entityId == null
                                      ? 'Выбор подготовлен локально'
                                      : 'Сохранённый черновик проверен',
                                  style: t.secondary,
                                ),
                                if (model.notice != null) ...[
                                  const SizedBox(height: 8),
                                  Semantics(
                                    liveRegion: true,
                                    child: Text(
                                      model.notice!,
                                      style: t.secondary,
                                    ),
                                  ),
                                ],
                                const SizedBox(height: 16),
                                AppButton(
                                  label: 'Открыть форму',
                                  onPressed: !model.busy && open != null
                                      ? () => open(selected)
                                      : null,
                                ),
                                TextButton(
                                  onPressed: !model.busy
                                      ? model.clearSelection
                                      : null,
                                  child: const Text('Отменить выбор'),
                                ),
                              ],
                            ),
                          ),
                        ],
                        const SizedBox(height: 24),
                        Text('Сохранённые черновики', style: t.sectionTitle),
                        const SizedBox(height: 12),
                        if (model.store == null)
                          Text(
                            'Защищённое хранилище сейчас недоступно. Выбор типа остаётся только в памяти.',
                            style: t.secondary,
                          )
                        else if (model.loading)
                          const _DraftSkeleton()
                        else if (model.localFailure != null) ...[
                          const AppStatePanel(ContentState.error),
                          Text(model.localFailure!.message, style: t.secondary),
                          TextButton(
                            onPressed: model.load,
                            child: const Text('Повторить загрузку черновиков'),
                          ),
                        ] else if (model.saved.isEmpty)
                          Text(
                            'Сохранённых черновиков этих типов нет.',
                            style: t.secondary,
                          )
                        else
                          AppCard(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                for (final (index, record)
                                    in model.saved.indexed) ...[
                                  if (index > 0) const Divider(),
                                  AppRow(
                                    title:
                                        documentTypes[documentDraftType(
                                          record,
                                        )]!,
                                    subtitle:
                                        'На устройстве · ${PortalTime.instant(record.updatedAt)} · Кызылорда',
                                    trailing: TextButton(
                                      key: ValueKey('restore:${record.id}'),
                                      onPressed: !model.busy
                                          ? () => model.restore(record)
                                          : null,
                                      child: const Text(
                                        'Проверить и восстановить',
                                      ),
                                    ),
                                  ),
                                ],
                              ],
                            ),
                          ),
                        if (model.restoring) ...[
                          const SizedBox(height: 16),
                          const LinearProgressIndicator(
                            semanticsLabel:
                                'Проверяем владельца и версию черновика',
                          ),
                        ],
                        if (model.failure != null) ...[
                          const SizedBox(height: 16),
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
                          Text(
                            'Черновик не открыт и не отправлен. После проверки подключения можно повторить восстановление.',
                            style: t.secondary,
                          ),
                        ],
                        const SizedBox(height: 24),
                        Text(
                          'Доступны служебное письмо, аванс, кадровое заявление и командировка. Кадровый приказ пока недоступен. Выбор типа не отправляет документ.',
                          style: t.caption,
                        ),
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
    model.deactivate();
    super.dispose();
  }
}

class _DraftSkeleton extends StatelessWidget {
  const _DraftSkeleton();
  @override
  Widget build(BuildContext context) => Semantics(
    label: 'Загружаем черновики',
    child: ExcludeSemantics(
      child: AppCard(
        child: Column(
          children: [
            for (var i = 0; i < 2; i++)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 12),
                child: Container(
                  height: 64,
                  color: AppColors.of(context).surfaceSoft,
                ),
              ),
          ],
        ),
      ),
    ),
  );
}
