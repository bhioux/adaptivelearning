import 'dart:convert';
import 'package:http/http.dart' as http;
import 'token_store.dart';

class ApiException implements Exception {
  final int status;
  final String message;
  const ApiException(this.status, this.message);
  @override
  String toString() => 'ApiException($status): $message';
}

class ApiClient {
  final String baseUrl;
  final TokenStore _store;
  final http.Client _http;
  bool _refreshing = false;

  ApiClient({
    String? baseUrl,
    TokenStore? store,
    http.Client? httpClient,
  })  : baseUrl = baseUrl ??
            const String.fromEnvironment('API_BASE_URL',
                defaultValue: 'http://10.0.2.2:8000'),
        _store = store ?? TokenStore(),
        _http = httpClient ?? http.Client();

  Future<Map<String, String>> _headers() async {
    final token = await _store.getAccessToken();
    return {
      'Content-Type': 'application/json',
      if (token != null) 'Authorization': 'Bearer $token',
    };
  }

  Future<dynamic> get(String path) async {
    return _withRetry(() async {
      final resp = await _http.get(
        Uri.parse('$baseUrl$path'),
        headers: await _headers(),
      );
      return _handle(resp);
    });
  }

  Future<dynamic> post(String path, [Map<String, dynamic>? body]) async {
    return _withRetry(() async {
      final resp = await _http.post(
        Uri.parse('$baseUrl$path'),
        headers: await _headers(),
        body: body != null ? jsonEncode(body) : null,
      );
      return _handle(resp);
    });
  }

  Future<dynamic> put(String path, [Map<String, dynamic>? body]) async {
    return _withRetry(() async {
      final resp = await _http.put(
        Uri.parse('$baseUrl$path'),
        headers: await _headers(),
        body: body != null ? jsonEncode(body) : null,
      );
      return _handle(resp);
    });
  }

  dynamic _handle(http.Response resp) {
    if (resp.statusCode >= 200 && resp.statusCode < 300) {
      if (resp.body.isEmpty) return null;
      return jsonDecode(resp.body);
    }
    throw ApiException(resp.statusCode,
        resp.body.isNotEmpty ? resp.body : 'HTTP ${resp.statusCode}');
  }

  Future<dynamic> _withRetry(Future<dynamic> Function() fn) async {
    try {
      return await fn();
    } on ApiException catch (e) {
      if (e.status == 401 && !_refreshing) {
        _refreshing = true;
        try {
          await _doRefresh();
          _refreshing = false;
          return await fn();
        } catch (_) {
          _refreshing = false;
          await _store.clear();
          rethrow;
        }
      }
      rethrow;
    }
  }

  Future<void> _doRefresh() async {
    final refreshToken = await _store.getRefreshToken();
    if (refreshToken == null) throw const ApiException(401, 'No refresh token');
    final resp = await _http.post(
      Uri.parse('$baseUrl/auth/refresh'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'refreshToken': refreshToken}),
    );
    if (resp.statusCode != 200) {
      throw ApiException(resp.statusCode, 'Token refresh failed');
    }
    final data = jsonDecode(resp.body) as Map<String, dynamic>;
    await _store.saveTokens(
      data['accessToken'] as String,
      data['refreshToken'] as String? ?? refreshToken,
    );
  }

  Future<void> logout() async {
    await _store.clear();
  }
}
