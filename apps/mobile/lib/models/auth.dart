class LoginResponse {
  final bool tfaRequired;
  final String? sessionId;
  final Map<String, dynamic>? user;
  final String? accessToken;
  final String? refreshToken;

  const LoginResponse({
    required this.tfaRequired,
    this.sessionId,
    this.user,
    this.accessToken,
    this.refreshToken,
  });

  factory LoginResponse.fromJson(Map<String, dynamic> json) => LoginResponse(
        tfaRequired: json['tfaRequired'] as bool? ?? false,
        sessionId: json['sessionId'] as String?,
        user: json['user'] as Map<String, dynamic>?,
        accessToken: json['accessToken'] as String?,
        refreshToken: json['refreshToken'] as String?,
      );

  Map<String, dynamic> toJson() => {
        'tfaRequired': tfaRequired,
        if (sessionId != null) 'sessionId': sessionId,
        if (user != null) 'user': user,
        if (accessToken != null) 'accessToken': accessToken,
        if (refreshToken != null) 'refreshToken': refreshToken,
      };
}
