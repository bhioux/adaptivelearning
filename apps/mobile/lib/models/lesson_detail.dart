class ItemModel {
  final String id;
  final Map<String, dynamic> question;
  final List<dynamic> options;
  final List<dynamic> correctAnswer;
  final int points;
  final String difficulty;

  const ItemModel({
    required this.id,
    required this.question,
    required this.options,
    required this.correctAnswer,
    required this.points,
    required this.difficulty,
  });

  factory ItemModel.fromJson(Map<String, dynamic> json) => ItemModel(
        id: json['id'] as String,
        question: json['question'] as Map<String, dynamic>? ?? {},
        options: json['options'] as List<dynamic>? ?? [],
        correctAnswer: json['correctAnswer'] as List<dynamic>? ?? [],
        points: json['points'] as int? ?? 1,
        difficulty: json['difficulty'] as String? ?? 'medium',
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'question': question,
        'options': options,
        'correctAnswer': correctAnswer,
        'points': points,
        'difficulty': difficulty,
      };
}

class LessonDetail {
  final String id;
  final String moduleId;
  final String title;
  final List<dynamic> assessments;
  final List<ItemModel> items;

  const LessonDetail({
    required this.id,
    required this.moduleId,
    required this.title,
    required this.assessments,
    required this.items,
  });

  factory LessonDetail.fromJson(Map<String, dynamic> json) => LessonDetail(
        id: json['id'] as String,
        moduleId: json['moduleId'] as String,
        title: json['title'] as String,
        assessments: json['assessments'] as List<dynamic>? ?? [],
        items: (json['items'] as List<dynamic>? ?? [])
            .map((e) => ItemModel.fromJson(e as Map<String, dynamic>))
            .toList(),
      );
}
