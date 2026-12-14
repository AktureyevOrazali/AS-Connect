import 'dart:async';
import 'dart:convert';
import 'package:http/http.dart' as http;
import '../config/app_config.dart';

enum ApiErrorKind {
  validation,
  unauthorized,
  forbidden,
  notFound,
  conflict,
  rateLimited,
  server,
  network,
  timeout,
  invalidResponse,
  stale,
  storage,
}

/// Deliberately excludes response bodies, URLs, headers and transport errors.
class ApiFailure implements Exception {
  const ApiFailure(this.kind);
  final ApiErrorKind kind;
  String get message => switch (kind) {
    ApiErrorKind.validation => 'Проверьте введённые данные.',
    ApiErrorKind.unauthorized => 'Проверьте данные входа или войдите снова.',
    ApiErrorKind.forbidden => 'Нет доступа. Проверьте актуальные права.',
    ApiErrorKind.notFound => 'Объект не найден или недоступен.',
    ApiErrorKind.conflict => 'Данные изменились. Обновите их перед повтором.',
    ApiErrorKind.rateLimited => 'Слишком много запросов. Повторите позже.',
    ApiErrorKind.server => 'Сервер временно недоступен. Повторите позже.',
    ApiErrorKind.network => 'Нет подключения. Проверьте сеть и повторите.',
    ApiErrorKind.timeout => 'Время ожидания истекло. Повторите вручную.',
    ApiErrorKind.invalidResponse => 'Не удалось прочитать ответ сервера.',
    ApiErrorKind.stale => 'Сеанс изменился. Откройте данные заново.',
    ApiErrorKind.storage => 'Защищённое хранилище недоступно. Доступ закрыт.',
  };
  @override
  String toString() => 'ApiFailure(${kind.name})';
}

class ApiClient {
  ApiClient(
    this.client,
    this.config, {
    this.timeout = const Duration(seconds: 30),
  });
  final http.Client client;
  final AppConfig config;
  final Duration timeout;

  /// One attempt for every method. Callers explicitly retry safe reads only.
  Future<Object?> send(
    String method,
    String path, {
    String? token,
    Map<String, Object?>? body,
    Future<void>? abortTrigger,
    http.MultipartFile? upload,
  }) async {
    final relative = Uri.parse(path);
    if (!path.startsWith('/') ||
        path.startsWith('//') ||
        relative.hasAuthority ||
        relative.hasScheme ||
        relative.hasFragment ||
        relative.pathSegments.any((s) => s == '..' || s == '.')) {
      throw const ApiFailure(ApiErrorKind.validation);
    }
    final abort = Completer<void>();
    void cancel() {
      if (!abort.isCompleted) abort.complete();
    }

    abortTrigger?.then((_) => cancel());
    final request =
        http.AbortableRequest(
            method,
            Uri.parse('${config.apiBaseUrl}$path'),
            abortTrigger: abort.future,
          )
          ..followRedirects = false
          ..headers['Accept'] = 'application/json';
    if (token != null) request.headers['Authorization'] = 'Bearer $token';
    if (body != null) {
      request.headers['Content-Type'] = 'application/json';
      request.body = jsonEncode(body);
    }
    try {
      if (upload != null) {
        if (body != null || method != 'POST' || path != '/upload') {
          throw const ApiFailure(ApiErrorKind.validation);
        }
        final multipart = http.MultipartRequest(method, request.url)
          ..files.add(upload);
        request.bodyBytes = await multipart.finalize().toBytes();
        request.headers.addAll(multipart.headers);
      }
      final response = await (() async => http.Response.fromStream(
        await client.send(request),
      ))().timeout(timeout);
      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw ApiFailure(switch (response.statusCode) {
          400 || 422 => ApiErrorKind.validation,
          401 => ApiErrorKind.unauthorized,
          403 => ApiErrorKind.forbidden,
          404 => ApiErrorKind.notFound,
          409 || 412 => ApiErrorKind.conflict,
          429 => ApiErrorKind.rateLimited,
          >= 500 => ApiErrorKind.server,
          _ => ApiErrorKind.invalidResponse,
        });
      }
      if (response.statusCode == 204) return null;
      return jsonDecode(utf8.decode(response.bodyBytes));
    } on ApiFailure {
      rethrow;
    } on TimeoutException {
      cancel();
      throw const ApiFailure(ApiErrorKind.timeout);
    } on http.RequestAbortedException {
      throw const ApiFailure(ApiErrorKind.stale);
    } on FormatException {
      throw const ApiFailure(ApiErrorKind.invalidResponse);
    } catch (_) {
      throw const ApiFailure(ApiErrorKind.network);
    }
  }
}
