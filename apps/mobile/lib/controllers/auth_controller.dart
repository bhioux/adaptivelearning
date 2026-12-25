import 'package:flutter/foundation.dart';
import '../core/api_client.dart';
import '../core/token_store.dart';
import '../models/auth.dart';
import '../models/user.dart';

class AuthController extends ChangeNotifier {
  final ApiClient _api;
  final TokenStore _store;

  UserModel? _currentUser;
  bool _isLoading = false;
  String? _error;
  String? _pendingSessionId;

  AuthController(this._api) : _store = TokenStore() {
    _loadFromStorage();
  }

  bool get isAuthenticated => _currentUser != null;
  UserModel? get currentUser => _currentUser;
  Role? get role => _currentUser?.role;
  bool get isLoading => _isLoading;
  String? get error => _error;
  String? get pendingSessionId => _pendingSessionId;

  Future<void> _loadFromStorage() async {
    final userData = await _store.getUser();
    if (userData != null) {
      _currentUser = UserModel.fromJson(userData);
      notifyListeners();
    }
  }

  Future<bool> login(String email, String password) async {
    _isLoading = true;
    _error = null;
    notifyListeners();
    try {
      final data = await _api.post('/api/v1/auth/login', {
        'email': email,
        'password': password,
      }) as Map<String, dynamic>;
      final resp = LoginResponse.fromJson(data);
      if (resp.tfaRequired) {
        _pendingSessionId = resp.sessionId;
        _isLoading = false;
        notifyListeners();
        return false;
      }
      await _finishLogin(resp);
      return true;
    } on ApiException catch (e) {
      _error = e.message;
      _isLoading = false;
      notifyListeners();
      return false;
    }
  }

  Future<bool> verifyTfa(String sessionId, String code) async {
    _isLoading = true;
    _error = null;
    notifyListeners();
    try {
      final data = await _api.post('/api/v1/auth/verify-2fa', {
        'sessionId': sessionId,
        'code': code,
      }) as Map<String, dynamic>;
      final resp = LoginResponse.fromJson(data);
      await _finishLogin(resp);
      return true;
    } on ApiException catch (e) {
      _error = e.message;
      _isLoading = false;
      notifyListeners();
      return false;
    }
  }

  Future<void> _finishLogin(LoginResponse resp) async {
    if (resp.accessToken != null && resp.refreshToken != null) {
      await _store.saveTokens(resp.accessToken!, resp.refreshToken!);
    }
    if (resp.user != null) {
      _currentUser = UserModel.fromJson(resp.user!);
      await _store.saveUser(resp.user!);
    }
    _pendingSessionId = null;
    _isLoading = false;
    notifyListeners();
  }

  Future<void> logout() async {
    await _api.logout();
    _currentUser = null;
    _pendingSessionId = null;
    notifyListeners();
  }

  Future<void> refresh() async {
    try {
      await _api.post('/auth/refresh');
    } on ApiException {
      await logout();
    }
  }
}
