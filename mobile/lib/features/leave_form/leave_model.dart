import '../../core/formatting/portal_time.dart';
import '../../core/network/api_client.dart';
import '../document_creation/document_form_data.dart';
import '../document_creation/document_lines.dart';

const leaveKinds = {
  'отпуск': 'Ежегодный оплачиваемый отпуск',
  'без содержания': 'Отпуск без содержания',
  'увольнение': 'Увольнение',
};
int inclusiveLeaveDays(String start, String end) {
  if (!PortalTime.validDay(start) ||
      !PortalTime.validDay(end) ||
      end.compareTo(start) < 0) {
    return 0;
  }
  return DateTime.parse(
        '${end}T00:00:00Z',
      ).difference(DateTime.parse('${start}T00:00:00Z')).inDays +
      1;
}

String leaveDateText(String value) => PortalTime.validDay(value)
    ? value.split('-').reversed.join('.')
    : '__________';
String leaveRequestText(String kind, String start, String end, String extra) {
  final days = inclusiveLeaveDays(start, end);
  final duration =
      '${days == 0 ? '___' : days} ${days % 10 == 1 && days % 100 != 11 ? 'календарного дня' : 'календарных дней'}';
  final text = kind == 'увольнение'
      ? 'Прошу расторгнуть со мной трудовой договор по моей инициативе с ${leaveDateText(start)}.'
      : {'отпуск', 'без содержания'}.contains(kind)
      ? 'Прошу Вас предоставить мне ${kind == 'отпуск' ? 'ежегодный оплачиваемый трудовой отпуск' : 'отпуск без сохранения заработной платы'} в размере $duration с ${leaveDateText(start)} по ${leaveDateText(end)} включительно.'
      : '';
  return [text, extra.trim()].where((v) => v.isNotEmpty).join('\n\n');
}

class LinkedPersonnelOrder {
  LinkedPersonnelOrder(this.id, this.status, this.title, this.number);
  final String id, status, title;
  final String? number;
  factory LinkedPersonnelOrder.parse(Map v) {
    final id = v['id'], status = v['status'];
    if (id is! String ||
        !RegExp(
          r'^[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$',
        ).hasMatch(id) ||
        status is! String ||
        status.isEmpty) {
      throw const ApiFailure(ApiErrorKind.invalidResponse);
    }
    return LinkedPersonnelOrder(
      id,
      status,
      v['subject'] as String? ?? 'Кадровый приказ',
      v['number'] as String?,
    );
  }
}

class LeaveData implements DocumentFormData {
  @override
  String personId = '';
  @override
  String departmentId = '';
  String kind = 'отпуск', start = '', end = '', extra = '', organization = '';
  String? originalStart, originalEnd, legacyText;
  String? returnedReason;
  LinkedPersonnelOrder? personnelOrder;
  Map<String, Object?> serverData = {};
  @override
  List<DocumentLine> lines = [];
  @override
  List<Map<String, Object?>> attachments = [];
  bool get supported => leaveKinds.containsKey(kind);
  bool get dismissal => kind == 'увольнение';
  int get days => dismissal ? 0 : inclusiveLeaveDays(start, end);
  String get content => legacyText ?? leaveRequestText(kind, start, end, extra);
  String get subject => dismissal
      ? 'Заявление на увольнение'
      : kind == 'отпуск'
      ? 'Заявление на отпуск'
      : 'Без содержания';
  void chooseKind(String value) {
    kind = value;
    if (dismissal) {
      end = '';
      originalEnd = null;
    }
  }

  @override
  List<String> get saveIssues => [
    if (personId.isEmpty || departmentId.isEmpty)
      'Выберите сотрудника с подразделением.',
    if (!supported) 'Этот вид заявления пока не поддерживается данной формой.',
    if (start.isNotEmpty && !PortalTime.validDay(start))
      'Проверьте дату начала (ГГГГ-ММ-ДД).',
    if (!dismissal && end.isNotEmpty && !PortalTime.validDay(end))
      'Проверьте дату окончания (ГГГГ-ММ-ДД).',
    if (!dismissal &&
        PortalTime.validDay(start) &&
        PortalTime.validDay(end) &&
        end.compareTo(start) < 0)
      'Окончание должно быть не раньше начала.',
  ];
  @override
  bool get validForSave => saveIssues.isEmpty;
  @override
  List<String> get issues => [
    ...saveIssues,
    if (start.isEmpty)
      dismissal ? 'Укажите дату увольнения.' : 'Укажите начало отпуска.',
    if (!dismissal && end.isEmpty) 'Укажите окончание отпуска.',
    if (content.trim().isEmpty) 'Заполните текст заявления.',
    if (RegExp(r'\{\{[^}]*\}\}').hasMatch(content))
      'В тексте остались незаполненные поля.',
  ];
  String? _date(String day, String? original) => day.isEmpty
      ? null
      : original != null && original.startsWith(day)
      ? original
      : '${day}T00:00:00.000Z';
  @override
  Map<String, Object?> changes() => {
    'subject': subject,
    'startDate': _date(start, originalStart),
    'endDate': dismissal ? null : _date(end, originalEnd),
    'comment': content,
    'data': {
      ...serverData,
      'kind': kind,
      'organizationName': organization,
      if (legacyText == null) ...{
        'requestExtra': extra.trim(),
        'requestTemplateVersion': '1',
      },
    },
    'lines': lines.map((v) => v.dto()).toList(),
    'attachments': attachments,
  };
  @override
  Map<String, Object?> local() => {
    'type': 'LEAVE',
    'leave': {
      'personId': personId,
      'departmentId': departmentId,
      'kind': kind,
      'start': start,
      'end': end,
      'extra': extra,
      'organization': organization,
      'originalStart': originalStart,
      'originalEnd': originalEnd,
      'legacyText': legacyText,
      'serverData': serverData,
      'lines': lines.map((v) => v.local()).toList(),
      'attachments': attachments,
    },
  };
  LeaveData();
  factory LeaveData.local(Map payload) {
    final d = LeaveData(), raw = payload['leave'];
    if (raw == null) return d;
    try {
      final v = raw as Map;
      d.personId = v['personId'] as String;
      d.departmentId = v['departmentId'] as String;
      d.kind = v['kind'] as String;
      d.start = v['start'] as String;
      d.end = v['end'] as String;
      d.extra = v['extra'] as String;
      d.organization = v['organization'] as String;
      d.originalStart = v['originalStart'] as String?;
      d.originalEnd = v['originalEnd'] as String?;
      d.legacyText = v['legacyText'] as String?;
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
  void readMetadata(Map raw) {
    final order = raw['personnelOrder'];
    if (order != null && order is! Map) {
      throw const ApiFailure(ApiErrorKind.invalidResponse);
    }
    personnelOrder = order == null
        ? null
        : LinkedPersonnelOrder.parse(order as Map);
    final reason = (raw['data'] as Map?)?['reason'];
    returnedReason =
        raw['status'] == 'Отклонено' &&
            reason is String &&
            reason.trim().isNotEmpty
        ? reason
        : null;
  }

  factory LeaveData.server(Map v) {
    final d = LeaveData();
    d.personId = v['personId'] as String;
    d.departmentId = v['departmentId'] as String;
    d.serverData = Map<String, Object?>.from(v['data'] as Map? ?? {});
    d.kind = d.serverData['kind'] as String? ?? '';
    String day(Object? raw) {
      if (raw == null) return '';
      if (raw is! String ||
          raw.length < 10 ||
          !PortalTime.validDay(raw.substring(0, 10))) {
        throw const ApiFailure(ApiErrorKind.invalidResponse);
      }
      return raw.substring(0, 10);
    }

    d.start = day(v['startDate']);
    d.end = day(v['endDate']);
    d.originalStart = v['startDate'] as String?;
    d.originalEnd = v['endDate'] as String?;
    d.organization = d.serverData['organizationName'] as String? ?? '';
    if (d.serverData['requestExtra'] is String) {
      d.extra = d.serverData['requestExtra'] as String;
    } else {
      final comment = v['comment'] as String? ?? '',
          base = leaveRequestText(d.kind, d.start, d.end, '');
      if (base.isNotEmpty &&
          (comment == base || comment.startsWith('$base\n\n'))) {
        d.extra = comment.substring(base.length).trim();
      } else {
        d.legacyText = comment;
      }
    }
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
    d.readMetadata(v);
    return d;
  }
}
