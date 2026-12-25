class ProgressEntry {
  final String submissionId;
  final String lessonId;
  final double? score;
  final String status;
  final String? submittedAt;

  const ProgressEntry({
    required this.submissionId,
    required this.lessonId,
    this.score,
    required this.status,
    this.submittedAt,
  });

  factory ProgressEntry.fromJson(Map<String, dynamic> json) => ProgressEntry(
        submissionId: json['submissionId'] as String,
        lessonId: json['lessonId'] as String,
        score: (json['score'] as num?)?.toDouble(),
        status: json['status'] as String? ?? '',
        submittedAt: json['submittedAt'] as String?,
      );
}

class LessonCompletion {
  final String lessonId;
  final String completedAt;

  const LessonCompletion({
    required this.lessonId,
    required this.completedAt,
  });

  factory LessonCompletion.fromJson(Map<String, dynamic> json) =>
      LessonCompletion(
        lessonId: json['lessonId'] as String,
        completedAt: json['completedAt'] as String,
      );
}

class CertificateResult {
  final bool complete;
  final String? certificateId;
  final String? issuedAt;
  final int? completedLessons;
  final int? totalLessons;

  const CertificateResult({
    required this.complete,
    this.certificateId,
    this.issuedAt,
    this.completedLessons,
    this.totalLessons,
  });

  factory CertificateResult.fromJson(Map<String, dynamic> json) =>
      CertificateResult(
        complete: json['complete'] as bool? ?? false,
        certificateId: json['certificateId'] as String?,
        issuedAt: json['issuedAt'] as String?,
        completedLessons: json['completedLessons'] as int?,
        totalLessons: json['totalLessons'] as int?,
      );
}
