class CourseModel {
  final String id;
  final String title;
  final String slug;
  final String description;
  final String level;
  final bool isPublished;

  const CourseModel({
    required this.id,
    required this.title,
    required this.slug,
    required this.description,
    required this.level,
    required this.isPublished,
  });

  factory CourseModel.fromJson(Map<String, dynamic> json) => CourseModel(
        id: json['id'] as String,
        title: json['title'] as String,
        slug: json['slug'] as String,
        description: json['description'] as String? ?? '',
        level: json['level'] as String? ?? '',
        isPublished: json['isPublished'] as bool? ?? false,
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'title': title,
        'slug': slug,
        'description': description,
        'level': level,
        'isPublished': isPublished,
      };
}

class ModuleModel {
  final String id;
  final String title;
  final int order;

  const ModuleModel({
    required this.id,
    required this.title,
    required this.order,
  });

  factory ModuleModel.fromJson(Map<String, dynamic> json) => ModuleModel(
        id: json['id'] as String,
        title: json['title'] as String,
        order: json['order'] as int? ?? 0,
      );

  Map<String, dynamic> toJson() => {'id': id, 'title': title, 'order': order};
}

class LessonSummary {
  final String id;
  final String title;
  final String moduleId;

  const LessonSummary({
    required this.id,
    required this.title,
    required this.moduleId,
  });

  factory LessonSummary.fromJson(Map<String, dynamic> json) => LessonSummary(
        id: json['id'] as String,
        title: json['title'] as String,
        moduleId: json['moduleId'] as String,
      );

  Map<String, dynamic> toJson() =>
      {'id': id, 'title': title, 'moduleId': moduleId};
}
