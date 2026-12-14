import '../../app/route_policy.dart';
import '../../core/formatting/portal_time.dart';
import '../../core/network/api_client.dart';
import '../../core/session/auth_repository.dart';

enum TaskPeriod { all, today, week }

enum TaskGroup { overdue, today, future, undated, completed, unknown }

const taskStatuses = {'Назначено', 'В работе', 'Выполнено'};
bool taskUuid(String id) => RegExp(
  r'^[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}$',
).hasMatch(id);

class TaskAssignment {
  const TaskAssignment(this.personId, this.name, this.status);
  final String personId, name, status;
}

class MineTask {
  const MineTask({
    required this.id,
    required this.title,
    required this.text,
    required this.priority,
    required this.status,
    required this.assignments,
    required this.selfAssigned,
    this.dueDay,
    this.creator,
  });
  final String id, title, text, priority, status;
  final String? dueDay, creator;
  final bool selfAssigned;
  final List<TaskAssignment> assignments;
  bool get done => status == 'Выполнено';
  String? get nextStatus => taskUuid(id)
      ? switch (status) {
          'Назначено' => 'В работе',
          'В работе' => 'Выполнено',
          _ => null,
        }
      : null;
  bool overdue(String today) =>
      taskStatuses.contains(status) &&
      !done &&
      dueDay != null &&
      dueDay!.compareTo(today) < 0;
  TaskGroup group(String today) => !taskStatuses.contains(status)
      ? TaskGroup.unknown
      : done
      ? TaskGroup.completed
      : overdue(today)
      ? TaskGroup.overdue
      : dueDay == null
      ? TaskGroup.undated
      : dueDay == today
      ? TaskGroup.today
      : TaskGroup.future;
  bool inPeriod(TaskPeriod period, String today) {
    if (period == TaskPeriod.all) return true;
    if (dueDay == null) return false;
    if (period == TaskPeriod.today) return dueDay == today;
    final carrier = DateTime.parse('${today}T00:00:00Z');
    final monday = carrier
        .subtract(Duration(days: carrier.weekday - 1))
        .toIso8601String()
        .substring(0, 10);
    final sunday = carrier
        .add(Duration(days: 7 - carrier.weekday))
        .toIso8601String()
        .substring(0, 10);
    return dueDay!.compareTo(monday) >= 0 && dueDay!.compareTo(sunday) <= 0;
  }

  String? target(SessionUser user) {
    if (!taskUuid(id)) return null;
    final path = mobileTargetForServerHref('/tasks?task=$id');
    return path != null &&
            routeFor(path)?.page == 23 &&
            routeFor(path)?.allows(user) == true
        ? path
        : null;
  }

  static MineTask? parse(Object? value, SessionUser user) {
    final json = value as Map;
    final id = json['id'] as String;
    if (id.isEmpty) throw const FormatException();
    final self = json['selfAssigned'] as bool? ?? false;
    final creatorId = json['creatorId'] as String?;
    final assignments = <TaskAssignment>[];
    final people = <String>{};
    for (final raw in (json['assignments'] as List? ?? const [])) {
      final row = raw as Map, person = row['person'] as Map;
      final personId = row['personId'] as String;
      if (person['id'] != personId || !people.add(personId)) {
        throw const FormatException();
      }
      assignments.add(
        TaskAssignment(
          personId,
          person['name'] as String,
          row['status'] as String,
        ),
      );
    }
    final ownSelf = self && creatorId == user.id;
    final mine = assignments
        .where((a) => a.personId == user.personId)
        .firstOrNull;
    if (!ownSelf && mine == null) return null;
    final rawDue = json['dueDate'] as String?;
    String? day;
    if (rawDue != null) {
      if (rawDue.length < 10 ||
          !PortalTime.validDay(rawDue.substring(0, 10)) ||
          (rawDue.length != 10 && PortalTime.parseInstant(rawDue) == null)) {
        throw const FormatException();
      }
      day = rawDue.substring(0, 10);
    }
    return MineTask(
      id: id,
      title: json['title'] as String,
      text: json['text'] as String,
      priority: json['priority'] as String,
      status: ownSelf ? json['status'] as String : mine!.status,
      assignments: List.unmodifiable(assignments),
      selfAssigned: ownSelf,
      dueDay: day,
      creator: (json['creator'] as Map?)?['name'] as String?,
    );
  }

  static List<MineTask> parseList(Object? value, SessionUser user) {
    try {
      final tasks = <MineTask>[], ids = <String>{};
      for (final raw in value as List) {
        final task = MineTask.parse(raw, user);
        if (task == null) continue;
        if (!ids.add(task.id)) throw const FormatException();
        tasks.add(task);
      }
      return List.unmodifiable(tasks);
    } catch (_) {
      throw const ApiFailure(ApiErrorKind.invalidResponse);
    }
  }
}
