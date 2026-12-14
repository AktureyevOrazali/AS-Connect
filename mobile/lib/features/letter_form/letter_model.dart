import '../../core/network/api_client.dart';
import 'letter_templates.dart';

import '../document_creation/document_form_data.dart';
import '../document_creation/document_lines.dart';
export '../document_creation/document_lines.dart' show decimalMinor, minorText;

typedef LetterLine = DocumentLine;

class LetterData implements DocumentFormData {
  String templateId = '', subject = '', extra = '', region = '';
  @override
  String personId = '';
  @override
  String departmentId = '';
  Map<String, String> values = {};
  Map<String, Object?> serverData = {};
  @override
  List<LetterLine> lines = [];
  @override
  List<Map<String, Object?>> attachments = [];
  Map<String, Object?>? get template =>
      letterTemplates.where((t) => t['id'] == templateId).firstOrNull;
  List<Map> get fields => (template?['fields'] as List? ?? []).cast<Map>();
  String get content {
    final body = (template?['content'] as String? ?? '').replaceAllMapped(
      RegExp(r'\{\{([^}]+)\}\}'),
      (m) => values[m[1]!.trim()]?.trim().isNotEmpty == true
          ? values[m[1]!.trim()]!
          : m[0]!,
    );
    return [body, extra.trim()].where((v) => v.isNotEmpty).join('\n\n');
  }

  int get totalMinor => lines.fold(0, (sum, line) => sum + (line.minor ?? 0));
  @override
  List<String> get issues => [
    if (personId.isEmpty || departmentId.isEmpty)
      'Выберите сотрудника с подразделением.',
    if (subject.trim().isEmpty) 'Заполните тему письма.',
    if (content.trim().isEmpty && lines.isEmpty)
      'Заполните содержание письма или добавьте расходы.',
    for (final field in fields)
      if (values[field['key']]?.trim().isNotEmpty != true)
        'Заполните поле «${field['label']}».',
    if (RegExp(r'\{\{[^}]*\}\}').hasMatch(subject + content))
      'В тексте остались незаполненные поля шаблона.',
    if (templateId == 'payment' && attachments.isEmpty)
      'Приложите счёт или подтверждающий документ для оплаты.',
    for (final (i, line) in lines.indexed)
      if (line.name.trim().isEmpty ||
          (line.lineType == 'PERSON' && line.personId.isEmpty) ||
          line.minor == null)
        'Проверьте строку расходов ${i + 1}.',
  ];
  @override
  bool get validForSave =>
      personId.isNotEmpty &&
      departmentId.isNotEmpty &&
      !lines.any((v) => v.minor == null) &&
      totalMinor <= 9007199254740991;
  @override
  List<String> get saveIssues => [
    'Проверьте сотрудника, подразделение и суммы строк.',
  ];
  @override
  Map<String, Object?> changes() => {
    'subject': subject.trim(),
    'comment': content,
    'data': {
      ...serverData,
      'region': region.trim(),
      if (template != null) ...{
        'template': templateId,
        'templateValues': values,
        'templateExtra': extra.trim(),
      },
    },
    'lines': lines.map((v) => v.dto()).toList(),
    'attachments': attachments,
  };
  @override
  Map<String, Object?> local() => {
    'type': 'LETTER',
    'letter': {
      'templateId': templateId,
      'subject': subject,
      'extra': extra,
      'region': region,
      'personId': personId,
      'departmentId': departmentId,
      'values': values,
      'serverData': serverData,
      'lines': lines.map((v) => v.local()).toList(),
      'attachments': attachments,
    },
  };
  factory LetterData.local(Map value) {
    final m = LetterData();
    final v = value['letter'];
    if (v == null) return m;
    if (v is! Map) throw const ApiFailure(ApiErrorKind.invalidResponse);
    try {
      m.templateId = v['templateId'] as String;
      m.subject = v['subject'] as String;
      m.extra = v['extra'] as String;
      m.region = v['region'] as String;
      m.personId = v['personId'] as String;
      m.departmentId = v['departmentId'] as String;
      m.values = Map<String, String>.from(v['values'] as Map);
      m.serverData = Map<String, Object?>.from(v['serverData'] as Map);
      m.lines = (v['lines'] as List)
          .map((v) => LetterLine.local(v as Map))
          .toList();
      m.attachments = (v['attachments'] as List)
          .map((v) => Map<String, Object?>.from(v as Map))
          .toList();
      if (m.templateId.isNotEmpty && m.template == null) {
        throw const FormatException();
      }
      return m;
    } catch (_) {
      throw const ApiFailure(ApiErrorKind.invalidResponse);
    }
  }
  LetterData();
  factory LetterData.server(Map v) {
    final m = LetterData();
    m.personId = v['personId'] as String;
    m.departmentId = v['departmentId'] as String;
    m.subject = v['subject'] as String? ?? '';
    m.serverData = Map<String, Object?>.from(v['data'] as Map? ?? {});
    final savedValues = m.serverData['templateValues'];
    // Legacy letters only store their rendered comment; keep that text intact.
    m.templateId = savedValues is Map
        ? m.serverData['template'] as String? ?? ''
        : '';
    m.values = Map<String, String>.from(savedValues is Map ? savedValues : {});
    if (m.template == null) m.templateId = '';
    m.extra = m.template == null
        ? v['comment'] as String? ?? ''
        : m.serverData['templateExtra'] as String? ?? '';
    m.region = m.serverData['region'] as String? ?? '';
    m.lines = (v['lines'] as List? ?? [])
        .map((v) => LetterLine.server(v as Map))
        .toList();
    m.attachments = (v['attachments'] as List? ?? [])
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
    return m;
  }
}

bool sameLetterChanges(Map<String, Object?> expected, Map actual) {
  try {
    return sameDocumentChanges(expected, LetterData.server(actual).changes());
  } catch (_) {
    return false;
  }
}
