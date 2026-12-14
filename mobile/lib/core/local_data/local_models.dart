import 'dart:convert';
import 'dart:math';
import 'dart:typed_data';

enum LocalError {
  locked,
  stale,
  storage,
  corrupt,
  schema,
  conflict,
  expired,
  tooLarge,
  quota,
  unsupportedType,
  permission,
  cancelled,
  unavailable,
}

class LocalFailure implements Exception {
  const LocalFailure(this.code);
  final LocalError code;
  String get message => switch (code) {
    LocalError.locked => 'Войдите и проверьте сеанс для доступа к черновикам.',
    LocalError.stale =>
      'Сеанс изменился. Выберите файл или откройте черновик заново.',
    LocalError.storage =>
      'Защищённое хранилище недоступно. Данные не сохранены.',
    LocalError.corrupt =>
      'Не удалось проверить сохранённые данные. Они не будут отправлены.',
    LocalError.schema =>
      'Черновик создан другой версией приложения. Обновите приложение.',
    LocalError.conflict =>
      'Версия изменилась. Сначала откройте актуальные данные.',
    LocalError.expired => 'Срок хранения истёк. Подготовьте данные заново.',
    LocalError.tooLarge => 'Файл превышает лимит выбранного раздела.',
    LocalError.quota =>
      'Место для защищённых черновиков заполнено. Удалите ненужные данные.',
    LocalError.unsupportedType =>
      'Формат файла не подходит для выбранного раздела.',
    LocalError.permission =>
      'Нет разрешения на камеру или выбранные фото. Разрешите доступ в настройках либо выберите файл.',
    LocalError.cancelled => 'Выбор отменён. Данные не изменены.',
    LocalError.unavailable =>
      'Этот способ выбора недоступен. Попробуйте выбрать файл.',
  };
  @override
  String toString() => 'LocalFailure(${code.name})';
}

String newLocalId() {
  final random = Random.secure();
  final bytes = List<int>.generate(16, (_) => random.nextInt(256));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  final s = bytes.map((b) => b.toRadixString(16).padLeft(2, '0')).join();
  return '${s.substring(0, 8)}-${s.substring(8, 12)}-${s.substring(12, 16)}-${s.substring(16, 20)}-${s.substring(20)}';
}

bool validLocalId(String value) => RegExp(
  r'^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$',
).hasMatch(value);

class LocalLease {
  const LocalLease(this.userId, this.identity);
  final String userId;
  final int identity;
}

abstract interface class LocalSessionGate {
  LocalLease capture();
  bool isCurrent(LocalLease lease);
}

class DraftRecord {
  DraftRecord({
    required this.id,
    required this.userId,
    required this.scope,
    required this.revision,
    required this.clientDraftKey,
    required this.requestId,
    required this.updatedAt,
    required this.payload,
    this.entityId,
    this.baseVersion,
    this.mediaIds = const [],
  });
  static const schemaVersion = 1;
  final String id, userId, scope, revision, clientDraftKey, requestId;
  final String? entityId, baseVersion;
  final DateTime updatedAt;
  final Map<String, Object?> payload;
  final List<String> mediaIds;
  factory DraftRecord.create({
    required String userId,
    required String scope,
    required Map<String, Object?> payload,
    String? entityId,
    String? baseVersion,
  }) => DraftRecord(
    id: newLocalId(),
    userId: userId,
    scope: scope,
    revision: newLocalId(),
    clientDraftKey: newLocalId(),
    requestId: newLocalId(),
    updatedAt: DateTime.now().toUtc(),
    payload: payload,
    entityId: entityId,
    baseVersion: baseVersion,
  );
  Map<String, Object?> toJson() => {
    'schemaVersion': schemaVersion,
    'id': id,
    'userId': userId,
    'scope': scope,
    'revision': revision,
    'clientDraftKey': clientDraftKey,
    'requestId': requestId,
    'entityId': entityId,
    'baseVersion': baseVersion,
    'updatedAt': updatedAt.toUtc().toIso8601String(),
    'payload': payload,
    'mediaIds': mediaIds,
  };

  /// Call for a changed user intent; retry the same record to keep requestId.
  DraftRecord edit(Map<String, Object?> value, {List<String>? attachments}) =>
      DraftRecord.fromJson({
        ...toJson(),
        'payload': value,
        'requestId': newLocalId(),
        'mediaIds': attachments ?? mediaIds,
      });
  factory DraftRecord.fromJson(Map<String, dynamic> json) {
    if (json['schemaVersion'] != schemaVersion) {
      throw const LocalFailure(LocalError.schema);
    }
    try {
      final record = DraftRecord(
        id: json['id'] as String,
        userId: json['userId'] as String,
        scope: json['scope'] as String,
        revision: json['revision'] as String,
        clientDraftKey: json['clientDraftKey'] as String,
        requestId: json['requestId'] as String,
        updatedAt: DateTime.parse(json['updatedAt'] as String).toUtc(),
        payload: Map<String, Object?>.unmodifiable(
          json['payload'] as Map<String, dynamic>,
        ),
        entityId: json['entityId'] as String?,
        baseVersion: json['baseVersion'] as String?,
        mediaIds: List<String>.unmodifiable(
          (json['mediaIds'] as List).cast<String>(),
        ),
      );
      if (![
            record.id,
            record.revision,
            record.clientDraftKey,
            record.requestId,
            ...record.mediaIds,
          ].every(validLocalId) ||
          record.userId.isEmpty ||
          record.scope.isEmpty ||
          record.scope.length > 80 ||
          (record.entityId != null &&
              !RegExp(r'^[a-zA-Z0-9_-]{1,128}$').hasMatch(record.entityId!))) {
        throw const FormatException();
      }
      return record;
    } on LocalFailure {
      rethrow;
    } catch (_) {
      throw const LocalFailure(LocalError.corrupt);
    }
  }
}

enum UploadPurpose { general, chat, receipt }

class PreparedMedia {
  const PreparedMedia({
    required this.id,
    required this.name,
    required this.mimeType,
    required this.purpose,
    required this.updatedAt,
    required this.bytes,
  });
  final String id, name, mimeType;
  final UploadPurpose purpose;
  final DateTime updatedAt;
  final Uint8List bytes;
  Map<String, Object?> toJson() => {
    'id': id,
    'name': name,
    'mimeType': mimeType,
    'purpose': purpose.name,
    'updatedAt': updatedAt.toUtc().toIso8601String(),
    'bytes': base64Encode(bytes),
  };
  factory PreparedMedia.fromJson(Map<String, dynamic> json) {
    try {
      final media = PreparedMedia(
        id: json['id'] as String,
        name: json['name'] as String,
        mimeType: json['mimeType'] as String,
        purpose: UploadPurpose.values.byName(json['purpose'] as String),
        updatedAt: DateTime.parse(json['updatedAt'] as String).toUtc(),
        bytes: base64Decode(json['bytes'] as String),
      );
      if (!validLocalId(media.id)) throw const FormatException();
      return media;
    } catch (_) {
      throw const LocalFailure(LocalError.corrupt);
    }
  }
}
