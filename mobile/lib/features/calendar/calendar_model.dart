import '../../app/route_policy.dart';
import '../../core/formatting/portal_time.dart';
import '../../core/network/api_client.dart';
import '../../core/session/auth_repository.dart';

enum CalendarMode { agenda, week, month }

const calendarMonthNames = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];

class CalendarMonth {
  CalendarMonth(String value) : key = value {
    if (!RegExp(r'^(19\d{2}|20\d{2}|2100)-(0[1-9]|1[0-2])$').hasMatch(value)) {
      throw const FormatException();
    }
  }
  final String key;
  int get year => int.parse(key.substring(0, 4));
  int get month => int.parse(key.substring(5));
  int get length => DateTime.utc(year, month + 1, 0).day;
  String day(int day) => '$key-${day.toString().padLeft(2, '0')}';
  String get title => '${calendarMonthNames[month - 1]} $year';
  List<String> get days =>
      List.generate(length, (i) => day(i + 1), growable: false);
  CalendarMonth? shift(int months) {
    final date = DateTime.utc(year, month + months);
    if (date.year < 1900 || date.year > 2100) return null;
    return CalendarMonth(
      '${date.year}-${date.month.toString().padLeft(2, '0')}',
    );
  }

  bool contains(String day) =>
      PortalTime.validDay(day) && day.startsWith('$key-');
  List<String> week(String selected) {
    final date = DateTime.utc(year, month, int.parse(selected.substring(8)));
    final monday = date.day - (date.weekday - 1);
    return [
      for (var i = monday; i < monday + 7; i++)
        if (i >= 1 && i <= length) day(i),
    ];
  }
}

class CalendarPlan {
  const CalendarPlan({
    required this.working,
    required this.start,
    required this.end,
    required this.lunchStart,
    required this.lunchEnd,
    required this.hours,
    required this.reason,
  });
  final bool working;
  final String start, end, lunchStart, lunchEnd, reason;
  final num hours;
}

class CalendarTask {
  const CalendarTask(this.id, this.title, this.status);
  final String id, title, status;
  String? target(SessionUser user) {
    final path = mobileTargetForServerHref('/tasks?task=$id');
    return path != null &&
            path != '/work/tasks/new' &&
            routeFor(path)?.page == 23 &&
            routeFor(path)?.allows(user) == true
        ? path
        : null;
  }
}

class CalendarDay {
  const CalendarDay(
    this.date, {
    this.plan,
    this.working,
    this.absence,
    this.tasks = const [],
  });
  final String date;
  final CalendarPlan? plan;
  final bool? working;
  final String? absence;
  final List<CalendarTask> tasks;
  bool get hasEvents =>
      plan != null || working != null || absence != null || tasks.isNotEmpty;
  String get scheduleLabel => plan?.working == true
      ? 'Плановая смена: ${plan!.start}–${plan!.end}'
      : (plan?.working ?? working) == true
      ? 'Рабочий день · по общему графику'
      : (plan?.working ?? working) == false
      ? 'Выходной по графику'
      : 'График не указан';
}

class CalendarSnapshot {
  const CalendarSnapshot(this.personName, this.days);
  final String? personName;
  final Map<String, CalendarDay> days;
  bool get linked => personName != null;
  bool get empty => !days.values.any((day) => day.hasEvents);
  factory CalendarSnapshot.parse(
    Object? value,
    CalendarMonth month,
    String personId,
  ) {
    try {
      final json = value as Map;
      final people = json['people'] as List;
      final plans = json['plans'] as List, calendar = json['calendar'] as List;
      final absences = json['absences'] as List, tasks = json['tasks'] as List;
      // Never substitute the first employee or show tasks with an unresolved link.
      if (people.isEmpty) return const CalendarSnapshot(null, {});
      if (people.length != 1 || (people.single as Map)['id'] != personId) {
        throw const FormatException();
      }
      final name = (people.single as Map)['name'] as String;
      String day(Object? value) {
        final text = value as String;
        if (text.length < 10 ||
            (text.length != 10 && PortalTime.parseInstant(text) == null) ||
            !month.contains(text.substring(0, 10))) {
          throw const FormatException();
        }
        return text.substring(0, 10);
      }

      String selfDay(Object? value) {
        final row = value as Map;
        if (row['personId'] != personId) throw const FormatException();
        return day(row['date']);
      }

      String time(Object? value) {
        final text = value as String;
        if (!RegExp(r'^([01]\d|2[0-3]):[0-5]\d$').hasMatch(text)) {
          throw const FormatException();
        }
        return text;
      }

      final planMap = <String, CalendarPlan>{};
      for (final raw in plans) {
        final key = selfDay(raw);
        final row = raw as Map;
        final hours = row['creditHours'] as num;
        if (planMap.containsKey(key) || !hours.isFinite) {
          throw const FormatException();
        }
        planMap[key] = CalendarPlan(
          working: row['isWorking'] as bool,
          start: time(row['workStart']),
          end: time(row['workEnd']),
          lunchStart: time(row['lunchStart']),
          lunchEnd: time(row['lunchEnd']),
          hours: hours,
          reason: row['reason'] as String,
        );
      }
      final working = <String, bool>{};
      for (final raw in calendar) {
        final key = selfDay(raw);
        if (working.containsKey(key)) throw const FormatException();
        working[key] = (raw as Map)['isWorking'] as bool;
      }
      final absenceMap = <String, String>{};
      for (final raw in absences) {
        final key = selfDay(raw);
        if (absenceMap.containsKey(key)) throw const FormatException();
        absenceMap[key] = (raw as Map)['kind'] as String;
      }
      final taskMap = <String, List<CalendarTask>>{};
      final ids = <String>{};
      for (final raw in tasks) {
        final row = raw as Map;
        final key = day(row['dueDate']);
        final id = row['id'] as String;
        if (id.isEmpty || !ids.add(id)) throw const FormatException();
        taskMap
            .putIfAbsent(key, () => [])
            .add(
              CalendarTask(id, row['title'] as String, row['status'] as String),
            );
      }
      return CalendarSnapshot(
        name,
        Map.unmodifiable({
          for (final key in month.days)
            key: CalendarDay(
              key,
              plan: planMap[key],
              working: working[key],
              absence: absenceMap[key],
              tasks: List.unmodifiable(taskMap[key] ?? const <CalendarTask>[]),
            ),
        }),
      );
    } catch (_) {
      throw const ApiFailure(ApiErrorKind.invalidResponse);
    }
  }
}
