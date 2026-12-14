import 'package:flutter/material.dart';
import '../../core/local_data/local_models.dart';
import '../../core/local_data/media_policy.dart';
import '../../core/local_data/media_repository.dart';
import 'app_components.dart';

/// Reusable input, no automatic upload, no chat/expense business UI.
class MediaActions extends StatefulWidget {
  const MediaActions({
    required this.repository,
    required this.purpose,
    required this.onPrepared,
    super.key,
  });
  final MediaRepository repository;
  final UploadPurpose purpose;
  final ValueChanged<PreparedMedia> onPrepared;
  @override
  State<MediaActions> createState() => _MediaActionsState();
}

class _MediaActionsState extends State<MediaActions> {
  bool _busy = false;
  String? _error;
  Future<void> _pick(MediaSource source) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final media = await widget.repository.pick(source, widget.purpose);
      if (mounted && media != null) widget.onPrepared(media);
    } on LocalFailure catch (error) {
      if (mounted) setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Text(
        'До ${MediaPolicy.limit(widget.purpose) ~/ 1024 ~/ 1024} МБ. Файл будет подготовлен локально; отправка выполняется отдельным действием.',
      ),
      const SizedBox(height: 12),
      for (final entry in const {
        MediaSource.camera: 'Сделать фото',
        MediaSource.photos: 'Выбрать фото',
        MediaSource.file: 'Выбрать файл',
      }.entries)
        Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: AppButton(
            label: entry.value,
            onPressed: _busy ? null : () => _pick(entry.key),
          ),
        ),
      if (_busy) const Text('Подготавливаем защищённый файл…'),
      if (_error != null) Semantics(liveRegion: true, child: Text(_error!)),
    ],
  );
}
