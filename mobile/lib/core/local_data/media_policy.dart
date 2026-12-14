import 'dart:typed_data';
import 'package:mime/mime.dart';
import 'local_models.dart';

class MediaPolicy {
  static int limit(UploadPurpose purpose) =>
      (purpose == UploadPurpose.chat ? 50 : 20) * 1024 * 1024;
  static String endpoint(UploadPurpose purpose) =>
      purpose == UploadPurpose.chat ? '/community/upload' : '/upload';
  static String safeName(String name) {
    final base = name
        .split(RegExp(r'[/\\]'))
        .last
        .replaceAll(RegExp(r'[\x00-\x1f\x7f]'), '');
    if (base.isEmpty || base.length > 255) {
      throw const LocalFailure(LocalError.unsupportedType);
    }
    return base;
  }

  static String validate(String name, Uint8List bytes, UploadPurpose purpose) {
    safeName(name);
    if (bytes.isEmpty) throw const LocalFailure(LocalError.unsupportedType);
    if (bytes.length > limit(purpose)) {
      throw const LocalFailure(LocalError.tooLarge);
    }
    final mime =
        lookupMimeType(name, headerBytes: bytes.take(32).toList()) ??
        'application/octet-stream';
    if (purpose == UploadPurpose.receipt) {
      final extension = name.split('.').last.toLowerCase();
      bool prefix(List<int> signature) =>
          bytes.length >= signature.length &&
          List.generate(
            signature.length,
            (i) => i,
          ).every((i) => bytes[i] == signature[i]);
      final valid = switch (extension) {
        'pdf' => prefix([37, 80, 68, 70, 45]),
        'png' => prefix([137, 80, 78, 71, 13, 10, 26, 10]),
        'jpg' || 'jpeg' => prefix([255, 216]),
        'webp' =>
          bytes.length >= 12 &&
              prefix([82, 73, 70, 70]) &&
              bytes[8] == 87 &&
              bytes[9] == 69 &&
              bytes[10] == 66 &&
              bytes[11] == 80,
        _ => false,
      };
      if (!valid) throw const LocalFailure(LocalError.unsupportedType);
      return switch (extension) {
        'pdf' => 'application/pdf',
        'png' => 'image/png',
        'webp' => 'image/webp',
        _ => 'image/jpeg',
      };
    }
    if (purpose == UploadPurpose.chat &&
        !const [
          'audio/',
          'video/',
          'image/',
          'application/pdf',
          'application/msword',
          'application/vnd.openxmlformats-officedocument',
          'application/vnd.ms-excel',
          'text/plain',
        ].any(mime.startsWith)) {
      throw const LocalFailure(LocalError.unsupportedType);
    }
    return mime;
  }
}
