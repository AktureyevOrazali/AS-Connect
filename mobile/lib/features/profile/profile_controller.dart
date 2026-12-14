import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import '../../core/network/api_client.dart';
import '../../core/session/session_controller.dart';

/// Only a plain mailbox can leave the app; never server-supplied URI/query data.
String? publicMailbox(String? value) {
  final email = value?.trim();
  if (email == null ||
      email.length > 254 ||
      email.toLowerCase().endsWith('@accounts.azia.local') ||
      !RegExp(
        r'^[a-zA-Z0-9._+\-]+@[a-zA-Z0-9\-]+(?:\.[a-zA-Z0-9\-]+)+$',
      ).hasMatch(email)) {
    return null;
  }
  return email;
}

class ProfileContact {
  static const channel = MethodChannel('as_connect/profile_contact');
  static bool get supported =>
      !kIsWeb &&
      (defaultTargetPlatform == TargetPlatform.android ||
          defaultTargetPlatform == TargetPlatform.iOS);
  static Future<bool> open(String email) async {
    if (!supported || publicMailbox(email) != email) return false;
    try {
      return await channel.invokeMethod<bool>('email', email) == true;
    } on PlatformException {
      return false;
    } on MissingPluginException {
      return false;
    }
  }
}

class EmployeeProfile {
  EmployeeProfile(
    this.name,
    this.position,
    this.department,
    this.organization,
    this.photo,
  );
  final String? name, position, department, organization;
  final Uint8List? photo;

  factory EmployeeProfile.parse(Object? value, String personId) {
    try {
      final json = value as Map;
      if (json['id'] != personId) throw const FormatException();
      String? text(Object? value) {
        if (value == null) return null;
        final result = (value as String).trim();
        return result.isEmpty ? null : result;
      }

      final department = json['department'] as Map?;
      final organization = department?['organization'] as Map?;
      // Inline raster only: no third-party tracking, auth headers or SVG/file URI.
      Uint8List? photo;
      final rawPhoto = json['photo'];
      if (rawPhoto is String &&
          rawPhoto.length <= 2800000 &&
          RegExp(r'^data:image/(?:png|jpeg|webp);base64,').hasMatch(rawPhoto)) {
        try {
          photo = base64Decode(rawPhoto.substring(rawPhoto.indexOf(',') + 1));
        } on FormatException {
          /* Initials remain available. */
        }
      }
      return EmployeeProfile(
        text(json['name']),
        text(json['position']),
        text(department?['name']),
        text(organization?['name']),
        photo,
      );
    } catch (_) {
      throw const ApiFailure(ApiErrorKind.invalidResponse);
    }
  }
}

class ProfileController extends ChangeNotifier {
  ProfileController(this.session) {
    session.addListener(_changed);
    _changed();
  }
  final SessionController session;
  EmployeeProfile? employee;
  ApiFailure? failure;
  bool loading = false, _disposed = false;
  String? _scope;
  int _epoch = 0;
  bool get ready => session.authorized && !session.user!.mustChangePassword;
  String get name =>
      employee?.name ??
      (session.user?.name?.trim().isNotEmpty == true
          ? session.user!.name!.trim()
          : 'Пользователь');
  String? get email => publicMailbox(session.user?.email);
  String get login {
    final value = session.user?.login?.trim();
    if (value != null &&
        value.isNotEmpty &&
        !value.toLowerCase().endsWith('@accounts.azia.local')) {
      return value;
    }
    return email ?? 'Не указан';
  }

  String get initials => name
      .split(RegExp(r'\s+'))
      .take(2)
      .map((word) => String.fromCharCode(word.runes.first))
      .join()
      .toUpperCase();

  void _changed() {
    if (_disposed) return;
    if (!ready || _scope != session.cacheScope) {
      _epoch++;
      employee = null;
      failure = null;
      loading = false;
      _scope = session.cacheScope;
      if (ready && session.user!.personId != null) unawaited(load());
    }
    notifyListeners();
  }

  Future<void> load() async {
    if (_disposed || !ready || loading || session.user!.personId == null) {
      return;
    }
    final epoch = ++_epoch;
    final scope = session.cacheScope;
    final personId = session.user!.personId!;
    // Discard previous HR data on refresh/failure; no persistent profile cache.
    employee = null;
    loading = true;
    failure = null;
    notifyListeners();
    try {
      if (!RegExp(
        r'^[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}$',
      ).hasMatch(personId)) {
        throw const ApiFailure(ApiErrorKind.invalidResponse);
      }
      final value = await session.request(
        'GET',
        '/people/$personId',
        revalidateOnForbidden: false,
      );
      final fresh = EmployeeProfile.parse(value, personId);
      if (!_current(epoch, scope)) return;
      employee = fresh;
    } on ApiFailure catch (error) {
      if (!_current(epoch, scope)) return;
      failure = error;
    }
    loading = false;
    notifyListeners();
  }

  bool _current(int epoch, String? scope) =>
      !_disposed && ready && epoch == _epoch && session.cacheScope == scope;

  @override
  void dispose() {
    _disposed = true;
    _epoch++;
    employee = null;
    session.removeListener(_changed);
    super.dispose();
  }
}
