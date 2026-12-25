class LiveSession {
  final String id;
  final String classArmId;
  final String roomId;
  final String startedAt;
  final String? endedAt;

  const LiveSession({
    required this.id,
    required this.classArmId,
    required this.roomId,
    required this.startedAt,
    this.endedAt,
  });

  factory LiveSession.fromJson(Map<String, dynamic> json) => LiveSession(
        id: json['id'] as String,
        classArmId: json['classArmId'] as String,
        roomId: json['roomId'] as String,
        startedAt: json['startedAt'] as String,
        endedAt: json['endedAt'] as String?,
      );
}

class AttendanceRow {
  final String id;
  final String userId;
  final String joinedAt;

  const AttendanceRow({
    required this.id,
    required this.userId,
    required this.joinedAt,
  });

  factory AttendanceRow.fromJson(Map<String, dynamic> json) => AttendanceRow(
        id: json['id'] as String,
        userId: json['userId'] as String,
        joinedAt: json['joinedAt'] as String,
      );
}

class ChatMessageModel {
  final String id;
  final String userId;
  final String message;
  final String sentAt;

  const ChatMessageModel({
    required this.id,
    required this.userId,
    required this.message,
    required this.sentAt,
  });

  factory ChatMessageModel.fromJson(Map<String, dynamic> json) =>
      ChatMessageModel(
        id: json['id'] as String,
        userId: json['userId'] as String,
        message: json['message'] as String,
        sentAt: json['sentAt'] as String,
      );
}
