import '../../app/route_policy.dart';
import '../../core/network/api_client.dart';
import '../../core/session/auth_repository.dart';
import '../../core/formatting/portal_time.dart';

/// Kept for callers of the S06 public interface.
typedef AttentionTime = PortalTime;

const attentionKinds = {
  'signature': 'Подпись',
  'returned': 'Возвращено',
  'task': 'Задача',
  'advance': 'Аванс',
  'attendance': 'Табель',
};

enum AttentionGroup { urgent, today, other }

enum AttentionDeadline { all, overdue, today, upcoming, none }

class AttentionFilter {
  const AttentionFilter({
    this.kind = '',
    this.search = '',
    this.deadline = AttentionDeadline.all,
  });
  final String kind, search;
  final AttentionDeadline deadline;
  bool get active =>
      kind.isNotEmpty || search.isNotEmpty || deadline != AttentionDeadline.all;
  bool matches(AttentionItem item) =>
      (kind.isEmpty ||
          (kind == 'unknown' ? !item.knownKind : item.kind == kind)) &&
      '${item.title} ${item.detail}'.toLowerCase().contains(
        search.toLowerCase(),
      ) &&
      switch (deadline) {
        AttentionDeadline.all => true,
        AttentionDeadline.overdue => item.overdue,
        AttentionDeadline.today => item.dueToday,
        AttentionDeadline.upcoming =>
          item.dueAt != null && !item.overdue && !item.dueToday,
        AttentionDeadline.none => item.dueAt == null,
      };
}

class AttentionItem {
  const AttentionItem({
    required this.id,
    required this.kind,
    required this.title,
    required this.detail,
    required this.href,
    required this.priority,
    required this.date,
    this.dueAt,
    this.dueKind,
    this.actionLabel,
    this.overdue = false,
    this.dueToday = false,
  });
  final String id, kind, title, detail, href, date;
  final num priority;
  final String? dueAt, dueKind, actionLabel;
  final bool overdue, dueToday;
  bool get knownKind => attentionKinds.containsKey(kind);
  String get kindLabel => attentionKinds[kind] ?? 'Другой тип действия';
  AttentionGroup get group => overdue
      ? AttentionGroup.urgent
      : dueToday
      ? AttentionGroup.today
      : AttentionGroup.other;
  String get deadlineLabel {
    if (dueAt == null) return 'Срок не установлен';
    if (dueKind == 'day') return 'Срок: ${AttentionTime.day(dueAt!)}';
    if (dueKind == 'instant') {
      return 'Срок: ${AttentionTime.instant(AttentionTime.parseInstant(dueAt!)!)} · Кызылорда';
    }
    return 'Формат срока пока не поддерживается';
  }

  String? target(SessionUser user) {
    if (!knownKind) return null;
    final path = mobileTargetForServerHref(href);
    if (path == null || routeFor(path)?.allows(user) != true) return null;
    final page = routeFor(path)!.page;
    final matchesKind = switch (kind) {
      'signature' || 'returned' => page == 20,
      'task' => page == 23 && path != '/work/tasks/new',
      'advance' => page == 34,
      'attendance' =>
        page == 39 && AttentionTime.validDay(path.split('/').last),
      _ => false,
    };
    return matchesKind ? path : null;
  }

  factory AttentionItem.parse(Object? value) {
    final json = value as Map;
    final id = json['id'] as String;
    if (id.isEmpty ||
        json['priority'] is! num ||
        !(json['priority'] as num).isFinite) {
      throw const FormatException();
    }
    final dueAt = json['dueAt'] as String?;
    final dueKind = json['dueKind'] as String?;
    if (dueAt != null) {
      if (dueKind == 'day' &&
          (dueAt.length < 10 ||
              !AttentionTime.validDay(dueAt.substring(0, 10)))) {
        throw const FormatException();
      }
      if (dueKind == 'instant' && AttentionTime.parseInstant(dueAt) == null) {
        throw const FormatException();
      }
    }
    return AttentionItem(
      id: id,
      kind: json['kind'] as String,
      title: json['title'] as String,
      detail: json['detail'] as String,
      href: json['href'] as String,
      priority: json['priority'] as num,
      date: json['date'] as String,
      dueAt: dueAt,
      dueKind: dueKind,
      actionLabel: json['actionLabel'] as String?,
      overdue: (json['overdue'] as bool?) ?? false,
      dueToday: (json['dueToday'] as bool?) ?? false,
    );
  }
}

class AttentionSnapshot {
  const AttentionSnapshot(this.items, this.checkedAt);
  final List<AttentionItem> items;
  final DateTime checkedAt;
  factory AttentionSnapshot.parse(Object? value) {
    try {
      final json = value as Map;
      final checkedAt = AttentionTime.parseInstant(json['checkedAt'] as String);
      if (checkedAt == null) throw const FormatException();
      final items = (json['items'] as List)
          .map(AttentionItem.parse)
          .toList(growable: false);
      if (items.map((item) => item.id).toSet().length != items.length) {
        throw const FormatException();
      }
      return AttentionSnapshot(List.unmodifiable(items), checkedAt);
    } catch (_) {
      throw const ApiFailure(ApiErrorKind.invalidResponse);
    }
  }
}
