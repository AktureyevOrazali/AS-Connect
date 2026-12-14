import 'package:flutter/material.dart';
import '../../core/formatting/portal_time.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/theme/app_typography.dart';
import '../../shared/widgets/app_components.dart';
import 'notifications_controller.dart';
import 'notifications_model.dart';

class NotificationsView extends StatefulWidget {
  const NotificationsView({
    required this.controller,
    required this.onBack,
    required this.onNavigate,
    super.key,
  });
  final NotificationsController controller;
  final VoidCallback onBack;
  final Future<Object?> Function(String) onNavigate;
  @override
  State<NotificationsView> createState() => _NotificationsViewState();
}

class _NotificationsViewState extends State<NotificationsView> {
  NotificationsController get model => widget.controller;
  late final ScrollController _scroll;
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

  Widget _row(NotificationItem item) {
    final t = AppTypography.of(context), c = AppColors.of(context);
    final target = item.target(model.session.user!);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              if (!item.read) ...[
                ExcludeSemantics(
                  child: Container(
                    width: 8,
                    height: 8,
                    decoration: BoxDecoration(
                      color: c.brand,
                      shape: BoxShape.circle,
                    ),
                  ),
                ),
                const SizedBox(width: 8),
              ],
              Expanded(
                child: Text(
                  item.read
                      ? 'Прочитано · ${item.kindLabel}'
                      : 'Не прочитано · ${item.kindLabel}',
                  style: t.caption.copyWith(color: c.textSecondary),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(item.action.title, style: t.itemTitle),
          if (item.action.detail.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(item.action.detail, style: t.secondary),
          ],
          const SizedBox(height: 8),
          Text(item.dateLabel, style: t.caption),
          const SizedBox(height: 12),
          if (item.destinationImplemented && target != null)
            TextButton(
              key: ValueKey('open:${item.id}'),
              onPressed: !model.busy
                  ? () => model.open(item, widget.onNavigate)
                  : null,
              child: const Text('Открыть объект'),
            )
          else
            Text(
              target == null
                  ? 'Переход недоступен: ссылка не поддерживается или недостаточно прав.'
                  : 'Карточка объекта пока недоступна в приложении. Уведомление можно отметить прочитанным.',
              style: t.secondary,
            ),
          if (model.uncertain.contains(item.id)) ...[
            const SizedBox(height: 8),
            Text(
              'Чтение проверяется. Обновите список без повторной отправки.',
              style: t.secondary,
            ),
          ] else if (!item.read)
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: TextButton(
                key: ValueKey('read:${item.id}'),
                onPressed: model.canRead(item)
                    ? () => model.markRead(item)
                    : null,
                child: const Text('Отметить прочитанным'),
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
          visible = model.visible,
          failure = model.failure;
      final groups = <String, List<NotificationItem>>{};
      for (final item in visible) {
        groups.putIfAbsent(item.day, () => []).add(item);
      }
      final canReadAll =
          model.ready &&
          !model.busy &&
          failure == null &&
          model.items?.any(model.canRead) == true;
      return PopScope(
        canPop: Navigator.of(context).canPop(),
        onPopInvokedWithResult: (didPop, _) {
          if (!didPop) widget.onBack();
        },
        child: Scaffold(
          appBar: AppBar(
            title: const Text('Уведомления', maxLines: 3),
            toolbarHeight:
                64 * MediaQuery.textScalerOf(context).scale(1).clamp(1, 3),
            leading: BackButton(onPressed: widget.onBack),
            actions: [
              PopupMenuButton<String>(
                tooltip: 'Действия с уведомлениями',
                onSelected: (value) {
                  if (value == 'refresh') {
                    model.load();
                  } else {
                    model.readAll();
                  }
                },
                itemBuilder: (_) => [
                  PopupMenuItem(
                    value: 'refresh',
                    enabled: model.ready && !model.busy,
                    child: const Text('Обновить список'),
                  ),
                  PopupMenuItem(
                    value: 'read',
                    enabled: canReadAll,
                    child: const Text('Прочитать все'),
                  ),
                ],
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
                            for (final unread in [true, false])
                              TextButton(
                                key: ValueKey(
                                  unread ? 'filter:unread' : 'filter:all',
                                ),
                                onPressed: !model.busy
                                    ? () => model.setUnreadOnly(unread)
                                    : null,
                                child: Semantics(
                                  selected: unread == model.unreadOnly,
                                  child: Text(
                                    unread
                                        ? 'Непрочитанные · ${model.unreadCount ?? '—'}'
                                        : 'Все · ${model.items?.length ?? '—'}',
                                    style: t.button.copyWith(
                                      color: unread == model.unreadOnly
                                          ? AppColors.of(context).brand
                                          : AppColors.of(context).textSecondary,
                                    ),
                                  ),
                                ),
                              ),
                          ],
                        ),
                        const SizedBox(height: 16),
                        if (model.notice != null) ...[
                          Semantics(
                            liveRegion: true,
                            child: Text(model.notice!, style: t.secondary),
                          ),
                          const SizedBox(height: 16),
                        ],
                        if (model.reading) ...[
                          const LinearProgressIndicator(
                            semanticsLabel: 'Сохранение чтения уведомлений',
                          ),
                          const SizedBox(height: 16),
                        ],
                        if (failure != null) ...[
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
                            onPressed: !model.busy ? model.load : null,
                            child: const Text('Повторить загрузку'),
                          ),
                          const SizedBox(height: 16),
                        ],
                        if (model.loading && model.items == null)
                          const _NotificationsSkeleton()
                        else if (model.items != null) ...[
                          if (model.loading) ...[
                            Text('Обновляем список…', style: t.secondary),
                            const SizedBox(height: 16),
                          ],
                          if (visible.isEmpty)
                            AppCard(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  Text(
                                    model.unreadOnly
                                        ? 'Всё прочитано'
                                        : 'Уведомлений пока нет',
                                    style: t.sectionTitle,
                                  ),
                                  const SizedBox(height: 12),
                                  Text(
                                    'Обновите список, чтобы проверить новые события.',
                                    style: t.secondary,
                                  ),
                                  if (model.unreadOnly)
                                    TextButton(
                                      onPressed: !model.busy
                                          ? () => model.setUnreadOnly(false)
                                          : null,
                                      child: const Text('Показать все'),
                                    ),
                                ],
                              ),
                            ),
                          for (final group in groups.entries) ...[
                            Semantics(
                              header: true,
                              child: Text(
                                PortalTime.day(group.key),
                                style: t.sectionTitle,
                              ),
                            ),
                            const SizedBox(height: 12),
                            AppCard(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  for (final (index, item)
                                      in group.value.indexed) ...[
                                    if (index > 0) const Divider(),
                                    _row(item),
                                  ],
                                ],
                              ),
                            ),
                            const SizedBox(height: 24),
                          ],
                          if (model.checkedAt != null)
                            Text(
                              '${failure == null ? 'Получено' : 'Последний снимок'}: ${PortalTime.instant(model.checkedAt!)} · Кызылорда',
                              style: t.caption,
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

class _NotificationsSkeleton extends StatelessWidget {
  const _NotificationsSkeleton();
  @override
  Widget build(BuildContext context) => Semantics(
    label: 'Загружаем уведомления',
    child: ExcludeSemantics(
      child: AppCard(
        child: Column(
          children: [
            for (var i = 0; i < 3; i++)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 16),
                child: Container(
                  height: 72,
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
