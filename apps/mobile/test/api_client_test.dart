import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:adaptive_learning/core/api_client.dart';
import 'package:adaptive_learning/core/token_store.dart';

class _FakeStore extends TokenStore {
  String? access;
  String? refresh;

  @override
  Future<String?> getAccessToken() async => access;
  @override
  Future<String?> getRefreshToken() async => refresh;
  @override
  Future<void> saveTokens(String a, String r) async {
    access = a;
    refresh = r;
  }
  @override
  Future<void> clear() async {
    access = null;
    refresh = null;
  }
  @override
  Future<Map<String, dynamic>?> getUser() async => null;
  @override
  Future<void> saveUser(Map<String, dynamic> json) async {}
}

void main() {
  group('ApiClient', () {
    test('injects Bearer header', () async {
      final store = _FakeStore()..access = 'tok123';
      String? capturedAuth;
      final mock = MockClient((req) async {
        capturedAuth = req.headers['Authorization'];
        return http.Response(jsonEncode({'ok': true}), 200);
      });
      final client =
          ApiClient(baseUrl: 'http://localhost', store: store, httpClient: mock);
      await client.get('/test');
      expect(capturedAuth, 'Bearer tok123');
    });

    test('encodes JSON body correctly', () async {
      final store = _FakeStore();
      Map<String, dynamic>? capturedBody;
      final mock = MockClient((req) async {
        capturedBody = jsonDecode(req.body) as Map<String, dynamic>;
        return http.Response(jsonEncode({'ok': true}), 200);
      });
      final client =
          ApiClient(baseUrl: 'http://localhost', store: store, httpClient: mock);
      await client.post('/test', {'key': 'value'});
      expect(capturedBody, {'key': 'value'});
    });

    test('401 triggers refresh-once-retry and succeeds', () async {
      final store = _FakeStore()..access = 'old'..refresh = 'ref1';
      int callCount = 0;
      final mock = MockClient((req) async {
        if (req.url.path == '/auth/refresh') {
          return http.Response(
              jsonEncode({'accessToken': 'new', 'refreshToken': 'ref2'}), 200);
        }
        callCount++;
        if (callCount == 1) return http.Response('Unauthorized', 401);
        return http.Response(jsonEncode({'data': 'ok'}), 200);
      });
      final client =
          ApiClient(baseUrl: 'http://localhost', store: store, httpClient: mock);
      final result = await client.get('/protected');
      expect(result, {'data': 'ok'});
      expect(store.access, 'new');
      expect(callCount, 2);
    });

    test('throws ApiException on non-200 without retry trigger', () async {
      final store = _FakeStore();
      final mock = MockClient((req) async {
        return http.Response('Not Found', 404);
      });
      final client =
          ApiClient(baseUrl: 'http://localhost', store: store, httpClient: mock);
      expect(() => client.get('/missing'), throwsA(isA<ApiException>()));
    });
  });
}
