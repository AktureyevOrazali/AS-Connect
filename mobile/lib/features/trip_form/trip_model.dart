import '../../core/formatting/portal_time.dart';
import '../../core/network/api_client.dart';
import '../document_creation/document_form_data.dart';
import '../document_creation/document_lines.dart';
export '../document_creation/document_lines.dart'
    show DocumentLine, decimalMinor, minorText;

const tripCosts = {
  'daily': 'Суточные',
  'stay': 'Проживание',
  'transport': 'Проезд',
  'taxi': 'Такси',
  'fuel': 'ГСМ',
  'office': 'Канцтовары',
};

class TripEmployeeBudget {
  TripEmployeeBudget(
    this.personId, {
    Map<String, String>? costs,
    Map<String, Object?>? extra,
  }) : costs = costs ?? {for (final key in tripCosts.keys) key: '0'},
       extra = extra ?? {};
  final String personId;
  final Map<String, String> costs;
  final Map<String, Object?> extra;
  int? get minor => costs.values.any((v) => decimalMinor(v) == null)
      ? null
      : costs.values.fold<int>(0, (s, v) => s + decimalMinor(v)!);
  Map<String, Object?> dto() => {
    ...extra,
    'personId': personId,
    for (final key in tripCosts.keys)
      key: decimalMinor(costs[key] ?? '0')! / 100,
  };
  Map<String, Object?> local() => {
    'personId': personId,
    'costs': costs,
    'extra': extra,
  };
  factory TripEmployeeBudget.local(Map v) => TripEmployeeBudget(
    v['personId'] as String,
    costs: Map<String, String>.from(v['costs'] as Map),
    extra: Map<String, Object?>.from(v['extra'] as Map),
  );
  factory TripEmployeeBudget.server(Map v) => TripEmployeeBudget(
    v['personId'] as String,
    costs: {for (final key in tripCosts.keys) key: (v[key] ?? 0).toString()},
    extra: {
      for (final key in v.keys.cast<String>())
        if (key != 'personId' && !tripCosts.containsKey(key)) key: v[key],
    },
  );
}

class TripData implements DocumentFormData {
  @override
  String personId = '';
  @override
  String departmentId = '';
  String destination = '',
      purpose = '',
      start = '',
      end = '',
      comment = '',
      region = '',
      legacyAmount = '0';
  String? originalStart, originalEnd;
  bool employeeBudgets = false;
  List<TripEmployeeBudget> employees = [];
  @override
  List<DocumentLine> lines = [];
  @override
  List<Map<String, Object?>> attachments = [];
  Map<String, Object?> serverData = {};
  Set<String>? availableIds;
  static const maxMinor = 100000000000;
  Set<String> get participantIds => {
    if (personId.isNotEmpty) personId,
    ...employees.map((e) => e.personId),
    for (final line in lines)
      if (line.lineType == 'PERSON' && line.personId.isNotEmpty) line.personId,
  };
  Set<String> get unavailableIds =>
      availableIds == null ? {} : participantIds.difference(availableIds!);
  int? get lineMinor => lines.any((v) => v.minor == null)
      ? null
      : lines.fold<int>(0, (s, v) => s + v.minor!);
  int? get employeeMinor => employees.any((v) => v.minor == null)
      ? null
      : employees.fold<int>(0, (s, v) => s + v.minor!);
  int? get amountMinor => lines.isNotEmpty
      ? lineMinor
      : employeeBudgets
      ? employeeMinor
      : decimalMinor(legacyAmount);
  int get days =>
      !PortalTime.validDay(start) ||
          !PortalTime.validDay(end) ||
          end.compareTo(start) < 0
      ? 0
      : DateTime.parse(
              '${end}T00:00:00Z',
            ).difference(DateTime.parse('${start}T00:00:00Z')).inDays +
            1;
  void addParticipant(String id, String name) {
    if (employeeBudgets) {
      if (!employees.any((e) => e.personId == id)) {
        employees.add(TripEmployeeBudget(id));
      }
    } else if (!lines.any((l) => l.lineType == 'PERSON' && l.personId == id)) {
      lines.add(
        DocumentLine(lineType: 'PERSON', personId: id, name: name, total: '0'),
      );
    }
  }

  void removeParticipant(String id) {
    employees.removeWhere((e) => e.personId == id);
    lines.removeWhere((l) => l.lineType == 'PERSON' && l.personId == id);
  }

  @override
  List<String> get saveIssues => [
    if (personId.isEmpty || departmentId.isEmpty)
      'Выберите основного участника с подразделением.',
    if (start.isNotEmpty && !PortalTime.validDay(start))
      'Проверьте дату начала (ГГГГ-ММ-ДД).',
    if (end.isNotEmpty && !PortalTime.validDay(end))
      'Проверьте дату окончания (ГГГГ-ММ-ДД).',
    if (PortalTime.validDay(start) &&
        PortalTime.validDay(end) &&
        end.compareTo(start) < 0)
      'Окончание должно быть не раньше начала.',
    if (amountMinor == null || amountMinor! > maxMinor)
      'Проверьте сумму: не более 1 000 000 000 ₸, до двух знаков после запятой.',
    for (final (i, line) in lines.indexed)
      if (line.minor == null || line.minor! > maxMinor)
        'Проверьте количество, цену и сумму строки ${i + 1}.',
    if (employeeBudgets && employees.any((e) => e.minor == null))
      'Проверьте персональные расходы: неотрицательные суммы до тиынов.',
    if (employeeBudgets &&
        employees.map((e) => e.personId).toSet().length != employees.length)
      'В составе участников есть повторы.',
  ];
  @override
  bool get validForSave => saveIssues.isEmpty;
  @override
  List<String> get issues => [
    ...saveIssues,
    if (destination.trim().isEmpty) 'Укажите направление командировки.',
    if (purpose.trim().isEmpty) 'Укажите цель командировки.',
    if (start.isEmpty) 'Укажите начало командировки.',
    if (end.isEmpty) 'Укажите окончание командировки.',
    if (unavailableIds.isNotEmpty)
      'Есть недоступные или удалённые участники. Обновите состав командировки.',
    if (employeeBudgets && employees.isEmpty)
      'Добавьте участников командировки.',
    if (employeeBudgets && lines.isNotEmpty && lineMinor != employeeMinor)
      'Сумма строк должна совпадать с персональными бюджетами участников.',
    for (final (i, line) in lines.indexed)
      if (line.name.trim().isEmpty ||
          (line.lineType == 'PERSON' && line.personId.isEmpty))
        'Заполните строку ${i + 1} или удалите её.',
    if (RegExp(r'\{\{[^}]*\}\}').hasMatch(purpose + comment))
      'В тексте остались незаполненные поля.',
  ];
  String? _date(String day, String? original) => day.isEmpty
      ? null
      : original != null && original.startsWith(day)
      ? original
      : '${day}T00:00:00.000Z';
  @override
  Map<String, Object?> changes() {
    if (!validForSave) throw const ApiFailure(ApiErrorKind.validation);
    return {
      'subject': purpose.trim(),
      'destination': destination.trim(),
      'startDate': _date(start, originalStart),
      'endDate': _date(end, originalEnd),
      'comment': comment.trim(),
      'amount': amountMinor! / 100,
      'data': {
        ...serverData,
        'region': region.trim(),
        if (employeeBudgets)
          'employees': employees.map((v) => v.dto()).toList(),
      },
      'lines': lines.map((v) => v.dto()).toList(),
      'attachments': attachments,
    };
  }

  @override
  Map<String, Object?> local() => {
    'type': 'TRIP',
    'trip': {
      'personId': personId,
      'departmentId': departmentId,
      'destination': destination,
      'purpose': purpose,
      'start': start,
      'end': end,
      'originalStart': originalStart,
      'originalEnd': originalEnd,
      'comment': comment,
      'region': region,
      'legacyAmount': legacyAmount,
      'employeeBudgets': employeeBudgets,
      'employees': employees.map((v) => v.local()).toList(),
      'lines': lines.map((v) => v.local()).toList(),
      'attachments': attachments,
      'serverData': serverData,
    },
  };
  TripData();
  factory TripData.local(Map payload) {
    final d = TripData(), raw = payload['trip'];
    if (raw == null) return d;
    try {
      final v = raw as Map;
      d.personId = v['personId'] as String;
      d.departmentId = v['departmentId'] as String;
      d.destination = v['destination'] as String;
      d.purpose = v['purpose'] as String;
      d.start = v['start'] as String;
      d.end = v['end'] as String;
      d.originalStart = v['originalStart'] as String?;
      d.originalEnd = v['originalEnd'] as String?;
      d.comment = v['comment'] as String;
      d.region = v['region'] as String;
      d.legacyAmount = v['legacyAmount'] as String;
      d.employeeBudgets = v['employeeBudgets'] as bool;
      d.employees = (v['employees'] as List)
          .map((v) => TripEmployeeBudget.local(v as Map))
          .toList();
      d.lines = (v['lines'] as List)
          .map((v) => DocumentLine.local(v as Map))
          .toList();
      d.attachments = (v['attachments'] as List)
          .map((v) => Map<String, Object?>.from(v as Map))
          .toList();
      d.serverData = Map<String, Object?>.from(v['serverData'] as Map);
      return d;
    } catch (_) {
      throw const ApiFailure(ApiErrorKind.invalidResponse);
    }
  }
  factory TripData.server(Map v) {
    final d = TripData();
    d.personId = v['personId'] as String;
    d.departmentId = v['departmentId'] as String;
    d.destination = v['destination'] as String? ?? '';
    d.purpose = v['subject'] as String? ?? '';
    d.comment = v['comment'] as String? ?? '';
    d.legacyAmount = v['amount']?.toString() ?? '0';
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
    d.serverData = Map<String, Object?>.from(v['data'] as Map? ?? {});
    d.region = d.serverData['region'] as String? ?? '';
    if (d.serverData.containsKey('employees')) {
      if (d.serverData['employees'] is! List) {
        throw const ApiFailure(ApiErrorKind.invalidResponse);
      }
      d.employeeBudgets = true;
      d.employees = (d.serverData.remove('employees') as List)
          .map((v) => TripEmployeeBudget.server(v as Map))
          .toList();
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
    return d;
  }
}
