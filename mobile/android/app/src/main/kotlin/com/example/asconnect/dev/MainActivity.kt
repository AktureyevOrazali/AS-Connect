package com.example.asconnect.dev

import android.content.pm.ApplicationInfo
import android.content.Intent
import android.net.Uri
import android.os.Build
import io.flutter.embedding.android.FlutterFragmentActivity
import io.flutter.embedding.android.RenderMode
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterFragmentActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "as_connect/settings")
            .setMethodCallHandler { call, result ->
                when (call.method) {
                    "version" -> {
                        val info = packageManager.getPackageInfo(packageName, 0)
                        result.success("${info.versionName} (${info.versionCode})")
                    }
                    "permissions" -> {
                        try {
                            startActivity(Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                Uri.fromParts("package", packageName, null)))
                            result.success(true)
                        } catch (_: android.content.ActivityNotFoundException) { result.success(false) }
                          catch (_: SecurityException) { result.success(false) }
                    }
                    else -> result.notImplemented()
                }
            }
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "as_connect/profile_contact")
            .setMethodCallHandler { call, result ->
                if (call.method != "email") {
                    result.notImplemented()
                } else {
                    val email = call.arguments as? String
                    val valid = email != null && email.length <= 254 &&
                        Regex("^[a-zA-Z0-9._+\\-]+@[a-zA-Z0-9\\-]+(?:\\.[a-zA-Z0-9\\-]+)+$").matches(email) &&
                        !email.endsWith("@accounts.azia.local", ignoreCase = true)
                    if (!valid) result.success(false) else {
                        try {
                            startActivity(Intent(Intent.ACTION_SENDTO, Uri.fromParts("mailto", email, null)))
                            result.success(true)
                        } catch (_: android.content.ActivityNotFoundException) {
                            result.success(false)
                        } catch (_: SecurityException) {
                            result.success(false)
                        }
                    }
                }
            }
    }

    // API 37 emulator can leave Flutter's SurfaceView hidden after the first frame.
    // Keep release rendering unchanged while allowing local debug acceptance.
    override fun getRenderMode(): RenderMode =
        if (Build.VERSION.SDK_INT >= 37 &&
            applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0
        ) RenderMode.texture else super.getRenderMode()
}
