import 'lesson_detail.dart';

class AdaptiveNextResponse {
  final ItemModel? item;
  final double mastery;
  final double ability;
  final String lessonId;

  const AdaptiveNextResponse({
    this.item,
    required this.mastery,
    required this.ability,
    required this.lessonId,
  });

  factory AdaptiveNextResponse.fromJson(Map<String, dynamic> json) =>
      AdaptiveNextResponse(
        item: json['item'] != null
            ? ItemModel.fromJson(json['item'] as Map<String, dynamic>)
            : null,
        mastery: (json['mastery'] as num?)?.toDouble() ?? 0.0,
        ability: (json['ability'] as num?)?.toDouble() ?? 0.0,
        lessonId: json['lessonId'] as String? ?? '',
      );
}
