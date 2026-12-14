import 'dart:async';
import 'dart:convert';
import 'package:as_connect_mobile/app/app.dart';
import 'package:as_connect_mobile/core/network/api_client.dart';
import 'package:as_connect_mobile/core/session/session_controller.dart';
import 'package:as_connect_mobile/features/settings/settings_controller.dart';
import 'package:as_connect_mobile/features/settings/settings_services.dart';
import 'package:as_connect_mobile/features/settings/settings_view.dart';
import 'package:as_connect_mobile/shared/widgets/app_root_navigation.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;
import 'support/session_fixtures.dart' as f;

class MemoryPreferences implements PreferencesStore {
  final data = <String, String>{};
  bool failRead = false, failWrite = false;
  int writes = 0;
  Completer<void>? readGate, writeGate;
  @override
  Future<LocalPreferences> read(String id) async {
    await readGate?.future;
    if (failRead) throw StateError('private storage error');
    return LocalPreferences.decode(data[id]);
  }

  @override
  Future<void> write(String id, LocalPreferences value) async {
    writes++;
    await writeGate?.future;
    if (failWrite) throw StateError('private storage error');
    data[id] = value.encode();
  }
}

class Device implements SettingsDevice {
  BiometricsAvailability available = BiometricsAvailability.available;
  bool accepted = true, permissions = true;
  String? authError;
  Completer<bool>? authGate;
  final authCalls = <bool>[];
  int cancelled = 0, permissionCalls = 0;
  @override
  Future<BiometricsAvailability> biometrics() async => available;
  @override
  Future<bool> authenticate({required bool biometricOnly}) async {
    authCalls.add(biometricOnly);
    if (authError != null) throw LocalAuthFailure(authError!);
    return authGate == null ? accepted : authGate!.future;
  }

  @override
  Future<void> cancel() async {
    cancelled++;
  }

  @override
  Future<bool> openPermissions() async {
    permissionCalls++;
    return permissions;
  }

  @override
  Future<String?> version() async => '0.1.0 (1)';
}

http.Response json(Object? value, [int code = 200]) => http.Response.bytes(
  utf8.encode(jsonEncode(value)),
  code,
  headers: {'content-type': 'application/json'},
);
Future<void> settle() async {
  for (var i = 0; i < 4; i++) {
    await Future<void>.delayed(Duration.zero);
  }
}

class Harness {
  Harness({
    MemoryPreferences? store,
    this.lock = false,
    this.drafts = false,
    this.readDrafts,
    this.handler,
  }) : store = store ?? MemoryPreferences() {
    if (lock) {
      this.store.data['A'] = const LocalPreferences(lock: true).encode();
    }
    session = f.sessionFor(f.MemoryTokens('token-A'), (r) async {
      paths.add(r.url.path);
      if (handler != null) return handler!(r);
      final user = {...f.userJson(account), 'name': 'Текущий пользователь'};
      if (r.url.path.endsWith('/login')) {
        return json({'access_token': 'token-$account', 'user': user});
      }
      return json(user, meStatus);
    });
    model = SettingsController(
      session,
      this.store,
      device,
      readDrafts: () async {
        draftReads++;
        return readDrafts == null ? drafts : readDrafts!();
      },
    );
    addTearDown(model.dispose);
  }
  final MemoryPreferences store;
  final Device device = Device();
  final bool lock;
  bool drafts;
  final Future<bool> Function()? readDrafts;
  final Future<http.Response> Function(http.Request)? handler;
  String account = 'A';
  int meStatus = 200, draftReads = 0;
  final paths = <String>[];
  late final SessionController session;
  late final SettingsController model;
  Future<void> start() async {
    await session.restore();
    await settle();
  }
}

Future<void> mount(
  WidgetTester tester,
  Harness h, {
  double width = 390,
  double scale = 1,
  bool dark = false,
  String target = '/settings',
}) async {
  tester.view.physicalSize = Size(width, 844);
  tester.view.devicePixelRatio = 1;
  tester.platformDispatcher.textScaleFactorTestValue = scale;
  tester.platformDispatcher.platformBrightnessTestValue = dark
      ? Brightness.dark
      : Brightness.light;
  tester.platformDispatcher.accessibilityFeaturesTestValue =
      FakeAccessibilityFeatures(boldText: scale == 2, disableAnimations: true);
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  addTearDown(tester.platformDispatcher.clearAllTestValues);
  await tester.pumpWidget(
    RepaintBoundary(
      key: const ValueKey('capture'),
      child: AsConnectApp(
        config: f.testConfig,
        session: h.session,
        settings: h.model,
        initialLocation: target,
      ),
    ),
  );
  await tester.pumpAndSettle();
}

Future<void> scrollTo(WidgetTester tester, Finder finder) async {
  await tester.scrollUntilVisible(
    finder,
    220,
    scrollable: find.byType(Scrollable).first,
  );
  await tester.ensureVisible(finder);
  await tester.pumpAndSettle();
}

Future<void> capture(WidgetTester tester, String name) async {
  if (const bool.fromEnvironment('CAPTURE_S11')) {
    await expectLater(
      find.byKey(const ValueKey('capture')),
      matchesGoldenFile('../../outputs/mobile/S11/$name.png'),
    );
  }
}

void main() {
  setUpAll(() async {
    await (FontLoader(
      'Inter',
    )..addFont(rootBundle.load('assets/fonts/InterVariable.ttf'))).load();
    await (FontLoader(
      'MaterialIcons',
    )..addFont(rootBundle.load('fonts/MaterialIcons-Regular.otf'))).load();
  });
  test('empty settings default to system/off and all modes round-trip', () {
    expect(LocalPreferences.decode(null).theme, ThemeMode.system);
    expect(LocalPreferences.decode(null).lock, false);
    for (final theme in ThemeMode.values) {
      for (final lock in [false, true]) {
        final value = LocalPreferences.decode(
          LocalPreferences(theme: theme, lock: lock).encode(),
        );
        expect(value.theme, theme);
        expect(value.lock, lock);
      }
    }
  });
  for (final value in [
    '',
    '{}',
    '{"v":2,"theme":"system","lock":true}',
    '{"v":1,"theme":"unknown","lock":false}',
    '{"v":1,"theme":"system","lock":"false"}',
  ]) {
    test(
      'corrupt preferences never silently disable lock ${value.hashCode}',
      () {
        expect(() => LocalPreferences.decode(value), throwsA(anything));
      },
    );
  }
  test(
    'settings load gate blocks all protected requests until read succeeds',
    () async {
      final h = Harness();
      h.store.readGate = Completer<void>();
      await h.session.restore();
      await settle();
      expect(h.model.loading, true);
      expect(h.session.remoteReady, true);
      expect(h.session.authorized, false);
      await expectLater(
        h.session.request('GET', '/private'),
        throwsA(isA<ApiFailure>()),
      );
      expect(h.paths, ['/api/auth/me']);
      h.store.readGate!.complete();
      await settle();
      expect(h.session.authorized, true);
    },
  );
  test('read failure stays closed and can explicitly retry', () async {
    final h = Harness();
    h.store.failRead = true;
    await h.start();
    expect(h.session.authorized, false);
    expect(h.model.error, isNotNull);
    h.store.failRead = false;
    await h.model.load();
    await settle();
    expect(h.session.authorized, true);
  });
  test('saved theme survives a new controller/process model', () async {
    final h = Harness();
    await h.start();
    await h.model.changeTheme(ThemeMode.dark);
    final next = Harness(store: h.store);
    await next.start();
    expect(next.model.theme, ThemeMode.dark);
    expect(next.model.preferences.lock, false);
  });
  test('failed write preserves confirmed theme and permits retry', () async {
    final h = Harness();
    await h.start();
    h.store.failWrite = true;
    await h.model.changeTheme(ThemeMode.dark);
    expect(h.model.theme, ThemeMode.system);
    expect(h.model.error, isNotNull);
    h.store.failWrite = false;
    await h.model.changeTheme(ThemeMode.dark);
    expect(h.model.theme, ThemeMode.dark);
  });
  test('concurrent theme taps produce one storage write', () async {
    final h = Harness();
    await h.start();
    h.store.writeGate = Completer<void>();
    final writing = h.model.changeTheme(ThemeMode.dark);
    await settle();
    await h.model.changeTheme(ThemeMode.light);
    expect(h.store.writes, 1);
    h.store.writeGate!.complete();
    await writing;
    expect(h.model.theme, ThemeMode.dark);
  });
  for (final available in [
    BiometricsAvailability.noSensor,
    BiometricsAvailability.notEnrolled,
    BiometricsAvailability.unsupported,
    BiometricsAvailability.error,
  ]) {
    test('cannot enable lock when $available', () async {
      final h = Harness();
      h.device.available = available;
      await h.start();
      await h.model.setLock(true);
      expect(h.device.authCalls, isEmpty);
      expect(h.store.writes, 0);
    });
  }
  for (final outcome in ['cancel', 'lockout', 'success']) {
    test('enable lock requires successful OS biometrics: $outcome', () async {
      final h = Harness();
      await h.start();
      h.device.accepted = outcome != 'cancel';
      if (outcome == 'lockout') h.device.authError = 'Биометрия заблокирована';
      await h.model.setLock(true);
      expect(h.device.authCalls, [true]);
      expect(h.model.preferences.lock, outcome == 'success');
      expect(h.store.writes, outcome == 'success' ? 1 : 0);
    });
  }
  test('failed enable write is never shown as enabled', () async {
    final h = Harness();
    await h.start();
    h.store.failWrite = true;
    await h.model.setLock(true);
    expect(h.model.preferences.lock, false);
    expect(h.model.error, isNotNull);
  });
  test(
    'cold restart with lock stays blocked until OS success and fresh me',
    () async {
      final h = Harness(lock: true);
      await h.start();
      expect(h.session.authorized, false);
      expect(h.paths.length, 1);
      await h.model.unlock();
      expect(h.device.authCalls, [false]);
      expect(h.paths, ['/api/auth/me', '/api/auth/me']);
      expect(h.session.authorized, true);
    },
  );
  test(
    'cancelled unlock remains closed, including protected requests',
    () async {
      final h = Harness(lock: true);
      await h.start();
      h.device.accepted = false;
      await h.model.unlock();
      expect(h.session.authorized, false);
      await expectLater(
        h.session.request('GET', '/private'),
        throwsA(isA<ApiFailure>()),
      );
      expect(h.paths.length, 1);
    },
  );
  for (final status in [401, 403, 500]) {
    test('local auth success cannot bypass server me $status', () async {
      final h = Harness(lock: true);
      await h.start();
      h.meStatus = status;
      await h.model.unlock();
      expect(h.session.authorized, false);
      if (status == 401) expect(h.session.user, isNull);
    });
  }
  test('disabling lock also requires OS authentication', () async {
    final h = Harness(lock: true);
    await h.start();
    await h.model.unlock();
    h.device.accepted = false;
    await h.model.setLock(false);
    expect(h.model.preferences.lock, true);
    h.device.accepted = true;
    await h.model.setLock(false);
    expect(h.model.preferences.lock, false);
    expect(h.device.authCalls, [false, false, false]);
  });
  test(
    'pause closes access and resume reloads preferences before unlocking',
    () async {
      final h = Harness(lock: true);
      await h.start();
      await h.model.unlock();
      h.model.lifecycle(AppLifecycleState.paused);
      expect(h.session.active, false);
      expect(h.session.authorized, false);
      h.model.lifecycle(AppLifecycleState.resumed);
      await settle();
      expect(h.session.remoteReady, true);
      expect(h.session.authorized, false);
      await h.model.unlock();
      expect(h.session.authorized, true);
    },
  );
  test(
    'OS prompt inactive/resume does not cancel its own authentication',
    () async {
      final h = Harness(lock: true);
      await h.start();
      h.device.authGate = Completer<bool>();
      final unlocking = h.model.unlock();
      await settle();
      h.model.lifecycle(AppLifecycleState.inactive);
      expect(h.model.promptInactive, true);
      h.model.lifecycle(AppLifecycleState.resumed);
      h.device.authGate!.complete(true);
      await unlocking;
      expect(h.session.authorized, true);
    },
  );
  test('real pause while authenticating invalidates late OS success', () async {
    final h = Harness(lock: true);
    await h.start();
    h.device.authGate = Completer<bool>();
    final unlocking = h.model.unlock();
    await settle();
    h.model.lifecycle(AppLifecycleState.paused);
    h.device.authGate!.complete(true);
    await unlocking;
    h.model.lifecycle(AppLifecycleState.resumed);
    await settle();
    expect(h.session.authorized, false);
    expect(h.device.cancelled, greaterThan(0));
  });
  test(
    'account B cannot inherit theme, lock or a late biometric result from A',
    () async {
      final h = Harness(lock: true);
      await h.start();
      h.device.authGate = Completer<bool>();
      final unlocking = h.model.unlock();
      await settle();
      await h.session.logout();
      h.account = 'B';
      await h.session.login('B', 'fixture');
      await settle();
      h.device.authGate!.complete(true);
      await unlocking;
      expect(h.model.theme, ThemeMode.system);
      expect(h.model.preferences.lock, false);
      expect(h.session.user?.id, 'B');
      expect(h.store.writes, 0);
    },
  );
  test('account switch during a write keeps write scoped to A', () async {
    final h = Harness();
    await h.start();
    h.store.writeGate = Completer<void>();
    final saving = h.model.changeTheme(ThemeMode.dark);
    await settle();
    await h.session.logout();
    h.account = 'B';
    await h.session.login('B', 'fixture');
    h.store.writeGate!.complete();
    await saving;
    await settle();
    expect(h.store.data.containsKey('B'), false);
    expect(h.model.theme, ThemeMode.system);
    expect(LocalPreferences.decode(h.store.data['A']).theme, ThemeMode.dark);
  });
  test(
    'background during lock write rereads saved lock before access',
    () async {
      final h = Harness();
      await h.start();
      h.store.writeGate = Completer<void>();
      final saving = h.model.setLock(true);
      await settle();
      h.model.lifecycle(AppLifecycleState.paused);
      h.store.writeGate!.complete();
      await saving;
      h.model.lifecycle(AppLifecycleState.resumed);
      await settle();
      expect(h.model.preferences.lock, true);
      expect(h.session.authorized, false);
    },
  );
  test(
    'draft inspection is account-scoped, failure local and retryable',
    () async {
      var fail = true;
      final h = Harness(
        readDrafts: () async {
          if (fail) throw StateError('private');
          return true;
        },
      );
      await h.start();
      await h.model.loadDrafts();
      expect(h.model.draftError, isNotNull);
      expect(h.session.authorized, true);
      fail = false;
      await h.model.loadDrafts();
      expect(h.model.hasDrafts, true);
      h.model.lifecycle(AppLifecycleState.paused);
      expect(h.model.hasDrafts, isNull);
    },
  );
  test(
    'draft read cannot run while locked and late result cannot reach B',
    () async {
      final gate = Completer<bool>();
      final h = Harness(lock: true, readDrafts: () => gate.future);
      await h.start();
      await h.model.loadDrafts();
      expect(h.draftReads, 0);
      await h.model.unlock();
      final loading = h.model.loadDrafts();
      await settle();
      await h.session.logout();
      h.account = 'B';
      await h.session.login('B', 'fixture');
      await settle();
      gate.complete(true);
      await loading;
      expect(h.model.hasDrafts, isNull);
    },
  );
  test('permissions failure is local; version comes from device', () async {
    final h = Harness();
    await h.start();
    h.device.permissions = false;
    await h.model.openPermissions();
    expect(h.model.error, isNotNull);
    expect(h.model.version, '0.1.0 (1)');
    expect(h.session.authorized, true);
  });
  test(
    'native metadata channel uses only fixed methods without arbitrary URI',
    () async {
      debugDefaultTargetPlatformOverride = TargetPlatform.android;
      addTearDown(() => debugDefaultTargetPlatformOverride = null);
      final calls = <MethodCall>[];
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(NativeSettingsDevice.channel, (call) async {
            calls.add(call);
            return call.method == 'version' ? '0.1.0 (1)' : true;
          });
      addTearDown(
        () => TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
            .setMockMethodCallHandler(NativeSettingsDevice.channel, null),
      );
      final device = NativeSettingsDevice();
      expect(await device.version(), '0.1.0 (1)');
      expect(await device.openPermissions(), true);
      expect(calls.map((c) => c.method), ['version', 'permissions']);
      expect(calls.every((c) => c.arguments == null), true);
    },
  );
  for (final width in [320.0, 360.0, 390.0, 430.0, 768.0]) {
    for (final scale in [1.0, 1.3, 2.0]) {
      for (final dark in [false, true]) {
        testWidgets('settings layout $width/$scale/dark=$dark', (tester) async {
          final h = Harness(drafts: true);
          await mount(tester, h, width: width, scale: scale, dark: dark);
          expect(find.byType(SettingsView), findsOneWidget);
          expect(find.byType(AppRootNavigation), findsNothing);
          expect(tester.takeException(), isNull);
          final name =
              'settings-${width.toInt()}-$scale-${dark ? 'dark' : 'light'}';
          if (width == 320 || width == 390) await capture(tester, name);
          await scrollTo(tester, find.text('Версия приложения'));
          expect(tester.takeException(), isNull);
          if (width == 320 || width == 390) {
            await capture(tester, '$name-bottom');
          }
        });
      }
    }
  }
  testWidgets('theme applies immediately and system mode tracks OS', (
    tester,
  ) async {
    final h = Harness();
    await mount(tester, h);
    BuildContext view() => tester.element(find.byType(SettingsView));
    await tester.tap(find.byKey(const ValueKey('theme:dark')));
    await tester.pumpAndSettle();
    expect(Theme.of(view()).brightness, Brightness.dark);
    await tester.tap(find.byKey(const ValueKey('theme:system')));
    await tester.pumpAndSettle();
    expect(Theme.of(view()).brightness, Brightness.light);
    tester.platformDispatcher.platformBrightnessTestValue = Brightness.dark;
    await tester.pumpAndSettle();
    expect(Theme.of(view()).brightness, Brightness.dark);
  });
  testWidgets('loading settings never exposes settings content', (
    tester,
  ) async {
    final h = Harness();
    h.store.readGate = Completer<void>();
    await mount(tester, h);
    expect(find.byType(SettingsSkeleton), findsOneWidget);
    expect(find.byType(SettingsView), findsNothing);
    await capture(tester, 'settings-loading');
    h.store.readGate!.complete();
    await tester.pumpAndSettle();
  });
  for (final state in [
    'locked',
    'storage-error',
    'no-sensor',
    'not-enrolled',
  ]) {
    testWidgets('settings state $state at 320/200%/dark', (tester) async {
      final h = Harness(lock: state == 'locked');
      h.store.failRead = state == 'storage-error';
      if (state == 'no-sensor') {
        h.device.available = BiometricsAvailability.noSensor;
      }
      if (state == 'not-enrolled') {
        h.device.available = BiometricsAvailability.notEnrolled;
      }
      await mount(tester, h, width: 320, scale: 2, dark: true);
      if (state == 'no-sensor' || state == 'not-enrolled') {
        await scrollTo(tester, find.byKey(const ValueKey('settings:lock')));
        expect(
          tester.widget<SwitchListTile>(find.byType(SwitchListTile)).onChanged,
          isNull,
        );
      } else {
        expect(find.byType(LocalUnlockView), findsOneWidget);
      }
      expect(tester.takeException(), isNull);
      await capture(tester, state);
    });
  }
  testWidgets('more -> settings -> Back restores more', (tester) async {
    final h = Harness();
    await mount(tester, h, target: '/more');
    await scrollTo(tester, find.byKey(const ValueKey('more:/settings')));
    await tester.tap(find.byKey(const ValueKey('more:/settings')));
    await tester.pumpAndSettle();
    expect(find.byType(SettingsView), findsOneWidget);
    await tester.pageBack();
    await tester.pumpAndSettle();
    expect(find.byType(AppRootNavigation), findsOneWidget);
  });
  testWidgets('cold settings system Back goes to more', (tester) async {
    await mount(tester, Harness());
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(
      GoRouterState.of(tester.element(find.byType(Scaffold).last)).uri.path,
      '/more',
    );
  });
}
