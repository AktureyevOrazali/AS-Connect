import 'package:flutter/material.dart';
import 'core/theme/app_theme.dart';
import 'features/visual_contract/visual_contract.dart';

// Explicit QA entry point. Never imported by main.dart or the production router.
void main() => runApp(
  MaterialApp(
    title: 'A08 — визуальные макеты',
    debugShowCheckedModeBanner: false,
    theme: AppTheme.light(),
    darkTheme: AppTheme.dark(),
    home: const VisualContractLauncher(),
  ),
);
