import 'package:flutter/material.dart';
import '../../core/theme/app_theme.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/theme/app_typography.dart';
import '../../shared/widgets/app_components.dart';

/// Isolated fixtures only; no API, session, business route or persistence.
class DesignCatalogApp extends StatefulWidget {
  const DesignCatalogApp({super.key});
  @override
  State<DesignCatalogApp> createState() => _DesignCatalogAppState();
}

class _DesignCatalogAppState extends State<DesignCatalogApp> {
  bool _dark = false;
  bool _bold = false;
  bool _reduced = false;
  double _scale = 1;
  String _tab = 'Обзор';
  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'AS Connect — каталог',
    debugShowCheckedModeBanner: false,
    theme: AppTheme.light(),
    darkTheme: AppTheme.dark(),
    themeMode: _dark ? ThemeMode.dark : ThemeMode.light,
    themeAnimationDuration: _reduced
        ? Duration.zero
        : const Duration(milliseconds: 180),
    builder: (context, child) => MediaQuery(
      data: MediaQuery.of(context).copyWith(
        textScaler: TextScaler.linear(_scale),
        boldText: _bold || MediaQuery.boldTextOf(context),
        disableAnimations: _reduced || MediaQuery.disableAnimationsOf(context),
      ),
      child: child!,
    ),
    home: Scaffold(
      appBar: AppBar(title: const Text('Каталог элементов')),
      body: SingleChildScrollView(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                children: [
                  SwitchListTile(
                    title: const Text('Тёмная тема'),
                    value: _dark,
                    onChanged: (value) => setState(() => _dark = value),
                  ),
                  SwitchListTile(
                    title: const Text('Жирный текст'),
                    value: _bold,
                    onChanged: (value) => setState(() => _bold = value),
                  ),
                  SwitchListTile(
                    title: const Text('Уменьшение движения'),
                    value: _reduced,
                    onChanged: (value) => setState(() => _reduced = value),
                  ),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final scale in [1.0, 1.3, 2.0])
                        ChoiceChip(
                          label: Text('${(scale * 100).round()}%'),
                          selected: _scale == scale,
                          onSelected: (_) => setState(() => _scale = scale),
                        ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final tab in ['Обзор', 'Типографика', 'Состояния'])
                        ChoiceChip(
                          label: Text(tab),
                          selected: _tab == tab,
                          onSelected: (_) => setState(() => _tab = tab),
                        ),
                    ],
                  ),
                ],
              ),
            ),
            DesignCatalogBody(section: _tab),
          ],
        ),
      ),
    ),
  );
}

class DesignCatalogBody extends StatefulWidget {
  const DesignCatalogBody({this.section = 'Обзор', super.key});
  final String section;
  @override
  State<DesignCatalogBody> createState() => _DesignCatalogBodyState();
}

class _DesignCatalogBodyState extends State<DesignCatalogBody> {
  final _controller = TextEditingController();
  final _focus = FocusNode();
  bool _submitted = false;
  int _retryCount = 0;
  @override
  void dispose() {
    _controller.dispose();
    _focus.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = AppTypography.of(context);
    final width = MediaQuery.sizeOf(context).width;
    final children = switch (widget.section) {
      'Типографика' => <Widget>[
        Text('Типографика', style: t.pageTitle),
        for (final (name, style) in [
          ('pageTitle · 26/600', t.pageTitle),
          ('sectionTitle · 20/600', t.sectionTitle),
          ('itemTitle · 17/500', t.itemTitle),
          ('body · 17/400', t.body),
          ('secondary · 15/400', t.secondary),
          ('caption · 13/400', t.caption),
          ('status · 13/500', t.status),
          ('button · 17/600', t.button),
          ('amount · 32/600', t.amount),
          ('navLabel · 11/500', t.navLabel),
        ]) ...[
          Text(name, style: t.caption),
          Text(fontControlLine, style: style),
          const SizedBox(height: 16),
        ],
        Text('85 000,50 ₸', style: t.amount),
        Text('08:15 · 18:40', style: t.clock),
      ],
      'Состояния' => <Widget>[
        Text('Состояния загрузки', style: t.pageTitle),
        for (final state in ContentState.values) ...[
          AppStatePanel(state, onRetry: () => setState(() => _retryCount++)),
          const SizedBox(height: 12),
        ],
        Text('Повторов в примере: $_retryCount', style: t.secondary),
      ],
      _ => <Widget>[
        const Align(
          alignment: AlignmentDirectional.centerStart,
          child: BrandMark(),
        ),
        Text('Общие элементы', style: t.pageTitle),
        Text('Локальные примеры без серверных данных.', style: t.secondary),
        const SizedBox(height: 16),
        Text(
          fontControlLine,
          key: const ValueKey('font-control'),
          style: t.body,
        ),
        const SizedBox(height: 24),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final status in BadgeStatus.values) StatusBadge(status),
          ],
        ),
        const SizedBox(height: 24),
        AppCard(
          child: Column(
            children: [
              AppRow(
                title: 'Пример строки',
                subtitle: 'Описание в общей поверхности',
                trailing: const StatusBadge(BadgeStatus.draft),
              ),
              const Divider(),
              const AppRow(
                title: '85 000,50 ₸',
                subtitle: 'Вторая строка группы',
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        AppCard(
          attention: true,
          child: Text(
            'Внимание: пример важного сообщения',
            style: t.body.copyWith(color: AppColors.onAttention),
          ),
        ),
        const SizedBox(height: 24),
        AppTextField(
          label: 'Название',
          controller: _controller,
          helperText: 'Обязательное поле',
          errorText: _submitted && _controller.text.trim().isEmpty
              ? 'Введите название.'
              : null,
        ),
        const SizedBox(height: 16),
        AppTextField(label: 'Поле для проверки фокуса', focusNode: _focus),
        const SizedBox(height: 16),
        const AppTextField(label: 'Недоступное поле', enabled: false),
        const SizedBox(height: 24),
        AppButton(
          label: 'Проверить форму',
          onPressed: () => setState(() => _submitted = true),
        ),
        if (_submitted && _controller.text.trim().isNotEmpty)
          Text('Пример заполнен. Данные не отправлялись.', style: t.secondary),
        const SizedBox(height: 12),
        const AppButton(label: 'Сохранение', onPressed: null, loading: true),
        const SizedBox(height: 12),
        const AppButton(label: 'Недоступно', onPressed: null),
      ],
    };
    return Padding(
      padding: EdgeInsets.fromLTRB(
        AppSpacing.pageInset(width),
        0,
        AppSpacing.pageInset(width),
        24,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: children,
      ),
    );
  }
}
