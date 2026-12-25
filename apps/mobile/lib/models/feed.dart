class FeedItem {
  final String id;
  final String sourceName;
  final String title;
  final String description;
  final String url;
  final List<String> topics;
  final String publishedAt;

  const FeedItem({
    required this.id,
    required this.sourceName,
    required this.title,
    required this.description,
    required this.url,
    required this.topics,
    required this.publishedAt,
  });

  factory FeedItem.fromJson(Map<String, dynamic> json) => FeedItem(
        id: json['id'] as String,
        sourceName: json['sourceName'] as String? ?? '',
        title: json['title'] as String,
        description: json['description'] as String? ?? '',
        url: json['url'] as String,
        topics: (json['topics'] as List<dynamic>? ?? []).cast<String>(),
        publishedAt: json['publishedAt'] as String,
      );
}

class FeedPrefs {
  final List<String> topics;
  final List<String> mutedSources;

  const FeedPrefs({required this.topics, required this.mutedSources});

  factory FeedPrefs.fromJson(Map<String, dynamic> json) => FeedPrefs(
        topics: (json['topics'] as List<dynamic>? ?? []).cast<String>(),
        mutedSources:
            (json['mutedSources'] as List<dynamic>? ?? []).cast<String>(),
      );

  Map<String, dynamic> toJson() => {
        'topics': topics,
        'mutedSources': mutedSources,
      };
}
