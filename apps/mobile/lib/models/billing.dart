class TutorStats {
  final String tutorId;
  final double totalHours;
  final double totalAmount;
  final double pendingPayouts;

  const TutorStats({
    required this.tutorId,
    required this.totalHours,
    required this.totalAmount,
    required this.pendingPayouts,
  });

  factory TutorStats.fromJson(Map<String, dynamic> json) => TutorStats(
        tutorId: json['tutorId'] as String,
        totalHours: (json['totalHours'] as num?)?.toDouble() ?? 0.0,
        totalAmount: (json['totalAmount'] as num?)?.toDouble() ?? 0.0,
        pendingPayouts: (json['pendingPayouts'] as num?)?.toDouble() ?? 0.0,
      );
}

class PayoutModel {
  final String id;
  final String tutorId;
  final double amount;
  final String method;
  final String status;
  final String createdAt;

  const PayoutModel({
    required this.id,
    required this.tutorId,
    required this.amount,
    required this.method,
    required this.status,
    required this.createdAt,
  });

  factory PayoutModel.fromJson(Map<String, dynamic> json) => PayoutModel(
        id: json['id'] as String,
        tutorId: json['tutorId'] as String,
        amount: (json['amount'] as num?)?.toDouble() ?? 0.0,
        method: json['method'] as String? ?? '',
        status: json['status'] as String? ?? '',
        createdAt: json['createdAt'] as String,
      );
}
