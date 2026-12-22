import '../../core/formatting/portal_time.dart';
import '../../core/network/api_client.dart';
import '../../core/session/auth_repository.dart';

const documentTypes = {
  'LETTER': 'Служебное письмо',
  'ADVANCE': 'Аванс',
  'LEAVE': 'Заявление',
  'TRIP': 'Командировка',
  'HR_CHANGE': 'Кадровый приказ',
};
const documentStatuses = [
  'Создано',
  'Черновик',
  'На подпись автора',
  'На подпись',
  'На согласовании',
  'Подготовка приказа',
  'Отклонено',
  'Отказано',
  'Подписан',
  'Завершено',
];

enum DocumentScope { mine, queue, drafts, all }

const documentScopes = {
  DocumentScope.mine: 'Мои',
  DocumentScope.queue: 'На подпись',
  DocumentScope.drafts: 'Черновики',
  DocumentScope.all: 'Все доступные',
};

class DocumentFilter {
  const DocumentFilter({this.type = '', this.status = ''});
  final String type, status;
  bool get active => type.isNotEmpty || status.isNotEmpty;
  String get query => Uri(
    queryParameters: {
      if (type.isNotEmpty) 'type': type,
      if (status.isNotEmpty) 'status': status,
    },
  ).query;
}

class DocumentStep {
  const DocumentStep(
    this.position,
    this.userId,
    this.state,
    this.name,
    this.actedById,
  );
  final int position;
  final String userId, state, name;
  final String? actedById;
  factory DocumentStep.parse(dynamic value) => DocumentStep(
    value['position'] as int,
    value['userId'] as String,
    value['state'] as String,
    (value['user'] as Map)['name'] as String,
    value['actedById'] as String?,
  );
}

class RegisterDocument {
  const RegisterDocument({
    required this.id,
    required this.type,
    required this.status,
    required this.rejected,
    required this.authorId,
    required this.personId,
    required this.authorName,
    required this.createdAt,
    required this.updatedAt,
    required this.steps,
    required this.canAct,
    this.subject,
    this.number,
    this.date,
    this.amountMinor,
    this.approverId,
    this.actingFor,
    this.deputy,
    this.sourceStatus,
  });
  final String id,
      type,
      status,
      authorId,
      personId,
      authorName,
      createdAt,
      updatedAt;
  final String? subject,
      number,
      date,
      approverId,
      actingFor,
      deputy,
      sourceStatus;
  final bool rejected, canAct;
  final BigInt? amountMinor;
  final List<DocumentStep> steps;
  bool get knownStatus => documentStatuses.contains(status);
  bool get refused => status == 'Отказано';
  bool get returned => !refused && (status == 'Отклонено' || rejected);
  bool get complete =>
      !returned && !refused && ['Подписан', 'Завершено'].contains(status);
  bool get pending =>
      !rejected &&
      ['На подпись автора', 'На подпись', 'На согласовании'].contains(status);
  bool get signable =>
      !rejected &&
      canAct &&
      ['На подпись автора', 'На подпись'].contains(status);
  String get typeLabel => documentTypes[type] ?? type;
  String get title =>
      subject?.trim().isNotEmpty == true ? subject!.trim() : typeLabel;
  String get statusLabel =>
      knownStatus && returned ? 'Возвращён на исправление' : status;
  DocumentStep? get current {
    if (!pending) return null;
    for (final s in steps) {
      if (s.userId == approverId && s.state == 'pending') return s;
    }
    return null;
  }

  String? get progressLabel => current == null
      ? null
      : 'Этап ${current!.position} · ${deputy ?? current!.name}';
  String get dateLabel =>
      date == null ? 'Дата документа не указана' : PortalTime.day(date!);
  String? get amountLabel {
    if (amountMinor == null) return null;
    final digits = (amountMinor! ~/ BigInt.from(100)).toString();
    final grouped = digits.replaceAllMapped(
      RegExp(r'\B(?=(\d{3})+(?!\d))'),
      (_) => '\u00a0',
    );
    return '$grouped,${(amountMinor! % BigInt.from(100)).toString().padLeft(2, '0')} ₸';
  }

  bool inScope(DocumentScope scope, SessionUser user) => switch (scope) {
    DocumentScope.mine =>
      authorId == user.id ||
          (user.personId != null && personId == user.personId),
    DocumentScope.queue =>
      !(sourceStatus == 'На подпись' && status == 'На подпись') &&
          (signable ||
              (status == 'Подготовка приказа' &&
                  steps.any(
                    (s) =>
                        s.position == steps.length - 1 &&
                        s.state == 'signed' &&
                        [s.userId, s.actedById].contains(user.id),
                  ))),
    DocumentScope.drafts =>
      authorId == user.id &&
          !refused &&
          ((!rejected && ['Создано', 'Черновик'].contains(status)) ||
              rejected ||
              status == 'Отклонено'),
    DocumentScope.all => true,
  };
  static BigInt? _money(dynamic value) {
    if (value == null) return null;
    if (value is! num || !value.isFinite || value < 0) {
      throw const FormatException();
    }
    // The API uses a JSON number. Convert its decimal representation, never sum doubles.
    final parts = value.toString().toLowerCase().split('e');
    final exponent = parts.length == 2 ? int.parse(parts[1]) : 0;
    final decimal = parts[0].split('.');
    var minor = BigInt.parse(decimal.join());
    final power = 2 + exponent - (decimal.length == 2 ? decimal[1].length : 0);
    if (power >= 0) {
      minor *= BigInt.from(10).pow(power);
    } else {
      final divisor = BigInt.from(10).pow(-power);
      if (minor % divisor != BigInt.zero) throw const FormatException();
      minor ~/= divisor;
    }
    return minor;
  }

  factory RegisterDocument.parse(dynamic value) {
    final j = value as Map;
    final id = j['id'] as String;
    if (!RegExp(
      r'^[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$',
    ).hasMatch(id)) {
      throw const FormatException();
    }
    final created = j['createdAt'] as String,
        updated = j['updatedAt'] as String,
        date = j['date'] as String?;
    if (PortalTime.parseInstant(created) == null ||
        PortalTime.parseInstant(updated) == null ||
        (date != null &&
            !PortalTime.validDay(date) &&
            PortalTime.parseInstant(date) == null)) {
      throw const FormatException();
    }
    final access = j['approvalAccess'] as Map?;
    final steps =
        (j['approvalSteps'] as List? ?? []).map(DocumentStep.parse).toList()
          ..sort((a, b) => a.position.compareTo(b.position));
    return RegisterDocument(
      id: id,
      type: j['type'] as String,
      status: j['status'] as String,
      rejected: j['rejected'] as bool,
      authorId: j['authorId'] as String,
      personId: j['personId'] as String,
      authorName: (j['author'] as Map)['name'] as String,
      createdAt: created,
      updatedAt: updated,
      subject: j['subject'] as String?,
      number: j['number'] as String?,
      date: date,
      amountMinor: _money(j['amount']),
      approverId: j['approverId'] as String?,
      canAct: access?['canAct'] as bool? ?? false,
      actingFor: access?['actingFor']?['name'] as String?,
      deputy: access?['deputy']?['name'] as String?,
      sourceStatus: j['sourceDocument']?['status'] as String?,
      steps: List.unmodifiable(steps),
    );
  }
  static List<RegisterDocument> parseList(Object? value) {
    try {
      final items = (value as List).map(RegisterDocument.parse).toList();
      if (items.map((i) => i.id).toSet().length != items.length) {
        throw const FormatException();
      }
      return List.unmodifiable(items);
    } catch (_) {
      throw const ApiFailure(ApiErrorKind.invalidResponse);
    }
  }
}
