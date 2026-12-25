enum Role { student, tutor, parent, admin }

Role _parseRole(String? s) {
  switch (s) {
    case 'tutor':
      return Role.tutor;
    case 'parent':
      return Role.parent;
    case 'admin':
      return Role.admin;
    default:
      return Role.student;
  }
}

class UserModel {
  final String id;
  final String email;
  final Role role;
  final bool twoFactorEnabled;
  final String? displayName;
  final String? avatar;
  final String? createdAt;

  const UserModel({
    required this.id,
    required this.email,
    required this.role,
    required this.twoFactorEnabled,
    this.displayName,
    this.avatar,
    this.createdAt,
  });

  factory UserModel.fromJson(Map<String, dynamic> json) => UserModel(
        id: json['id'] as String,
        email: json['email'] as String,
        role: _parseRole(json['role'] as String?),
        twoFactorEnabled: json['twoFactorEnabled'] as bool? ?? false,
        displayName: json['displayName'] as String?,
        avatar: json['avatar'] as String?,
        createdAt: json['createdAt'] as String?,
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'email': email,
        'role': role.name,
        'twoFactorEnabled': twoFactorEnabled,
        if (displayName != null) 'displayName': displayName,
        if (avatar != null) 'avatar': avatar,
        if (createdAt != null) 'createdAt': createdAt,
      };
}
