import '../../core/formatting/portal_time.dart';
import '../../core/network/api_client.dart';
import '../document_creation/document_form_data.dart';
import '../document_creation/document_lines.dart';
export '../document_creation/document_lines.dart'
    show DocumentLine, decimalMinor, minorText;

class AdvanceData implements DocumentFormData {
  @override
  String personId = '';
  @override
  String departmentId = '';
  String purpose = '', amount = '', date = '', dueDate = '', region = '';
  // Preserve original timestamps on editing; new dates are explicit calendar days.
  String? originalDate, originalDueDate;
  String subject = 'Аванс';
  Map<String, Object?> serverData = {};
  @override
  List<DocumentLine> lines = [];
  @override
  List<Map<String, Object?>> attachments = [];
  static const maxMinor = 100000000000; // Actual service limit: 1 billion KZT.
  int? get amountMinor => lines.isEmpty
      ? decimalMinor(amount)
      : lines.any((v) => v.minor == null)
      ? null
      : lines.fold<int>(0, (sum, v) => sum + v.minor!);
  @override
  List<String> get saveIssues => [
    if (personId.isEmpty || departmentId.isEmpty)
      'Выберите сотрудника с подразделением.',
    if (amountMinor == null || amountMinor! <= 0 || amountMinor! > maxMinor)
      'Укажите сумму больше нуля, не более 1 000 000 000 ₸ и до двух знаков после запятой.',
    if (date.isNotEmpty && !PortalTime.validDay(date))
      'Проверьте дату документа (ГГГГ-ММ-ДД).',
    if (dueDate.isNotEmpty && !PortalTime.validDay(dueDate))
      'Проверьте срок возврата (ГГГГ-ММ-ДД).',
    for (final (i, line) in lines.indexed)
      if (line.minor == null || line.minor! > maxMinor)
        'Проверьте количество, цену и сумму статьи ${i + 1}.',
  ];
  @override
  bool get validForSave => saveIssues.isEmpty;
  @override
  List<String> get issues => [
    ...saveIssues,
    if (purpose.trim().isEmpty) 'Укажите назначение аванса.',
    if (RegExp(r'\{\{[^}]*\}\}').hasMatch(subject + purpose))
      'В тексте остались незаполненные поля.',
    for (final (i, line) in lines.indexed)
      if (line.name.trim().isEmpty ||
          (line.lineType == 'PERSON' && line.personId.isEmpty))
        'Заполните наименование и сотрудника статьи ${i + 1} или удалите её.',
  ];
  String? _dateValue(String day, String? original) => day.isEmpty
      ? null
      : (original != null && original.startsWith(day)
            ? original
            : '${day}T00:00:00.000Z');
  @override
  Map<String, Object?> changes() {
    if (!validForSave) throw const ApiFailure(ApiErrorKind.validation);
    return {
      'subject': subject.trim(),
      'comment': purpose.trim(),
      'amount': amountMinor! / 100,
      'date': _dateValue(date, originalDate),
      'endDate': _dateValue(dueDate, originalDueDate),
      'data': {...serverData, 'region': region.trim()},
      'lines': lines.map((v) => v.dto()).toList(),
      'attachments': attachments,
    };
  }

  @override
  Map<String, Object?> local() => {
    'type': 'ADVANCE',
    'advance': {
      'personId': personId,
      'departmentId': departmentId,
      'purpose': purpose,
      'amount': amount,
      'date': date,
      'dueDate': dueDate,
      'originalDate': originalDate,
      'originalDueDate': originalDueDate,
      'subject': subject,
      'region': region,
      'serverData': serverData,
      'lines': lines.map((v) => v.local()).toList(),
      'attachments': attachments,
    },
  };
  AdvanceData();
  factory AdvanceData.local(Map payload) {
    final d = AdvanceData(), raw = payload['advance'];
    if (raw == null) return d;
    try {
      final v = raw as Map;
      d.personId = v['personId'] as String;
      d.departmentId = v['departmentId'] as String;
      d.purpose = v['purpose'] as String;
      d.amount = v['amount'] as String;
      d.date = v['date'] as String;
      d.dueDate = v['dueDate'] as String;
      d.originalDate = v['originalDate'] as String?;
      d.originalDueDate = v['originalDueDate'] as String?;
      d.subject = v['subject'] as String;
      d.region = v['region'] as String;
      d.serverData = Map<String, Object?>.from(v['serverData'] as Map);
      d.lines = (v['lines'] as List)
          .map((v) => DocumentLine.local(v as Map))
          .toList();
      d.attachments = (v['attachments'] as List)
          .map((v) => Map<String, Object?>.from(v as Map))
          .toList();
      return d;
    } catch (_) {
      throw const ApiFailure(ApiErrorKind.invalidResponse);
    }
  }
  factory AdvanceData.server(Map v) {
    final d = AdvanceData();
    d.personId = v['personId'] as String;
    d.departmentId = v['departmentId'] as String;
    d.purpose = v['comment'] as String? ?? '';
    d.subject = v['subject'] as String? ?? 'Аванс';
    d.amount = v['amount']?.toString() ?? '';
    String day(Object? raw) {
      if (raw == null) return '';
      if (raw is! String ||
          raw.length < 10 ||
          !PortalTime.validDay(raw.substring(0, 10))) {
        throw const ApiFailure(ApiErrorKind.invalidResponse);
      }
      return raw.substring(0, 10);
    }

    d.date = day(v['date']);
    d.dueDate = day(v['endDate']);
    d.originalDate = v['date'] as String?;
    d.originalDueDate = v['endDate'] as String?;
    d.serverData = Map<String, Object?>.from(v['data'] as Map? ?? {});
    d.region = d.serverData['region'] as String? ?? '';
    d.lines = (v['lines'] as List? ?? [])
        .map((v) => DocumentLine.server(v as Map))
        .toList();
    d.attachments = (v['attachments'] as List? ?? [])
        .map(
          (v) => Map<String, Object?>.fromEntries(
            [
              'originalName',
              'fileName',
              'path',
              'mimeType',
              'size',
            ].where((k) => v[k] != null).map((k) => MapEntry(k, v[k])),
          ),
        )
        .toList();
    return d;
  }
}
