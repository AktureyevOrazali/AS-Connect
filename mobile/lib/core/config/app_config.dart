enum AppEnvironment { dev, staging, prod }

class AppConfig {
  const AppConfig._(this.environment, this.apiBaseUrl);

  factory AppConfig.parse({
    required String environment,
    required String apiUrl,
  }) {
    final env = AppEnvironment.values.where((e) => e.name == environment);
    if (env.isEmpty) throw const FormatException('Unknown environment');
    final uri = Uri.tryParse(apiUrl);
    if (uri == null ||
        !uri.hasAuthority ||
        uri.host.isEmpty ||
        uri.userInfo.isNotEmpty ||
        uri.hasQuery ||
        uri.hasFragment ||
        uri.path != '/api' ||
        !{'http', 'https'}.contains(uri.scheme) ||
        (env.single != AppEnvironment.dev && uri.scheme != 'https')) {
      throw const FormatException('Expected an API base URL ending in /api');
    }
    return AppConfig._(env.single, uri);
  }

  factory AppConfig.fromEnvironment() => AppConfig.parse(
    environment: const String.fromEnvironment('APP_ENV', defaultValue: 'dev'),
    apiUrl: const String.fromEnvironment(
      'API_BASE_URL',
      defaultValue: 'http://10.0.2.2:3001/api',
    ),
  );

  final AppEnvironment environment;
  final Uri apiBaseUrl;
}
