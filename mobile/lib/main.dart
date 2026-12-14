import 'package:flutter/material.dart';
import 'app/app.dart';
import 'core/config/app_config.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  try {
    runApp(AsConnectApp(config: AppConfig.fromEnvironment()));
  } on FormatException {
    runApp(const ConfigurationErrorApp());
  }
}
