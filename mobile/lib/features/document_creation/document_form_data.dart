import 'dart:convert';
import 'document_lines.dart';

abstract interface class DocumentFormData {
  String get personId;
  set personId(String value);
  String get departmentId;
  set departmentId(String value);
  List<DocumentLine> get lines;
  List<Map<String, Object?>> get attachments;
  bool get validForSave;
  List<String> get saveIssues;
  List<String> get issues;
  Map<String, Object?> changes();
  Map<String, Object?> local();
}

bool sameDocumentChanges(
  Map<String, Object?> expected,
  Map<String, Object?> actual,
) {
  Object? canonical(Object? v) => v is Map
      ? {
          for (final k in (v.keys.cast<String>().toList()..sort()))
            k: canonical(v[k]),
        }
      : v is List
      ? v.map(canonical).toList()
      : v;
  return jsonEncode(canonical(expected)) == jsonEncode(canonical(actual));
}
