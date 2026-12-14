import 'package:timezone/data/latest.dart' as tz_data;
import 'package:timezone/timezone.dart' as tz;

/// Named IANA zone: never the device zone or a fixed offset for all years.
abstract final class PortalTime {
  static final _location = () {
    tz_data.initializeTimeZones();
    return tz.getLocation('Asia/Qyzylorda');
  }();
  static String _two(int value) => '$value'.padLeft(2, '0');
  static String day(String value) {
    final date = value.substring(0, 10);
    return '${date.substring(8)}.${date.substring(5, 7)}.${date.substring(0, 4)}';
  }

  static bool validDay(String value) {
    if (!RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(value)) return false;
    final parsed = DateTime.tryParse('${value}T00:00:00Z');
    return parsed != null && parsed.toIso8601String().startsWith(value);
  }

  static DateTime? parseInstant(String value) {
    if (!RegExp(
          r'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$',
        ).hasMatch(value) ||
        !validDay(value.substring(0, 10))) {
      return null;
    }
    final hour = int.parse(value.substring(11, 13));
    final minute = int.parse(value.substring(14, 16));
    final second = int.parse(value.substring(17, 19));
    if (hour > 23 || minute > 59 || second > 59) return null;
    return DateTime.tryParse(value);
  }

  static String instant(DateTime value) {
    final local = tz.TZDateTime.from(value, _location);
    return '${_two(local.day)}.${_two(local.month)}.${local.year} ${_two(local.hour)}:${_two(local.minute)}';
  }

  static String dateKey(DateTime value) {
    final local = tz.TZDateTime.from(value, _location);
    return '${local.year.toString().padLeft(4, '0')}-${_two(local.month)}-${_two(local.day)}';
  }
}
