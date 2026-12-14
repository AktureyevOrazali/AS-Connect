import 'dart:convert';
import 'package:http/http.dart' as http;
import '../../../core/config/app_config.dart';

/// Public connectivity probe only. Authenticated networking belongs to A06.
class HealthService {
  HealthService(this._client, AppConfig config)
    : _url = Uri.parse('${config.apiBaseUrl}/health');
  final http.Client _client;
  final Uri _url;

  Future<bool> check() async {
    final response = await _client
        .get(_url, headers: {'Accept': 'application/json'})
        .timeout(const Duration(seconds: 10));
    if (response.statusCode != 200) return false;
    final body = jsonDecode(utf8.decode(response.bodyBytes));
    return body is Map && body['status'] == 'ok' && body['database'] == 'up';
  }
}
