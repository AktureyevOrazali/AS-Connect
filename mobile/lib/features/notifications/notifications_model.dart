import '../../app/route_policy.dart';
import '../../core/formatting/portal_time.dart';
import '../../core/network/api_client.dart';
import '../../core/session/auth_repository.dart';
import '../attention/attention_model.dart';

class NotificationItem {
  const NotificationItem(this.action, this.read);
  final AttentionItem action;
  final bool read;
  String get id => action.id;
  String get day {
    final instant = PortalTime.parseInstant(action.date);
    return instant == null ? action.date : PortalTime.dateKey(instant);
  }

  String get dateLabel {
    final instant = PortalTime.parseInstant(action.date);
    return instant == null
        ? PortalTime.day(action.date)
        : '${PortalTime.instant(instant)} · Кызылорда';
  }

  String get kindLabel => switch (action.kind) {
    'signed' => 'Подписан',
    'rejected' => 'Отказано',
    _ => action.kindLabel,
  };
  NotificationItem asRead() => NotificationItem(action, true);
  String? target(SessionUser user) {
    if (!{'signed', 'rejected'}.contains(action.kind)) {
      return action.target(user);
    }
    final path = mobileTargetForServerHref(action.href);
    return path != null &&
            routeFor(path)?.page == 20 &&
            routeFor(path)!.allows(user)
        ? path
        : null;
  }

  // Enable only when these object pages have a real implementation.
  bool get destinationImplemented => false;

  static List<NotificationItem> parseList(Object? value) {
    try {
      final items = (value as List).map((entry) {
        final action = AttentionItem.parse(entry);
        if (!PortalTime.validDay(action.date) &&
            PortalTime.parseInstant(action.date) == null) {
          throw const FormatException();
        }
        return NotificationItem(action, (entry as Map)['read'] as bool);
      }).toList();
      if (items.map((item) => item.id).toSet().length != items.length) {
        throw const FormatException();
      }
      DateTime timestamp(NotificationItem item) =>
          PortalTime.parseInstant(item.action.date) ??
          DateTime.parse('${item.action.date}T00:00:00Z');
      items.sort((a, b) => timestamp(b).compareTo(timestamp(a)));
      return List.unmodifiable(items);
    } catch (_) {
      throw const ApiFailure(ApiErrorKind.invalidResponse);
    }
  }
}
