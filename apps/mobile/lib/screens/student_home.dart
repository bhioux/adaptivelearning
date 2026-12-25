import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../core/api_client.dart';
import '../models/course.dart';
import '../models/progress.dart';
import '../models/feed.dart';
import '../widgets/stat_card.dart';
import '../widgets/section_header.dart';
import '../widgets/error_state.dart';
import '../widgets/empty_state.dart';

class StudentHome extends StatefulWidget {
  const StudentHome({super.key});

  @override
  State<StudentHome> createState() => _StudentHomeState();
}

class _StudentHomeState extends State<StudentHome> {
  List<CourseModel> _courses = [];
  List<ProgressEntry> _progress = [];
  List<FeedItem> _feed = [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() { _loading = true; _error = null; });
    final api = context.read<ApiClient>();
    try {
      final coursesData = await api.get('/api/v1/courses') as List<dynamic>;
      final progressData = await api.get('/api/v1/progress') as List<dynamic>;
      final feedData = await api.get('/api/v1/feed') as List<dynamic>;
      setState(() {
        _courses = coursesData
            .map((e) => CourseModel.fromJson(e as Map<String, dynamic>))
            .toList();
        _progress = progressData
            .map((e) => ProgressEntry.fromJson(e as Map<String, dynamic>))
            .toList();
        _feed = feedData
            .take(3)
            .map((e) => FeedItem.fromJson(e as Map<String, dynamic>))
            .toList();
        _loading = false;
      });
    } on ApiException catch (e) {
      setState(() { _error = e.message; _loading = false; });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Center(child: CircularProgressIndicator());
    if (_error != null) return ErrorState(message: _error!, onRetry: _load);
    final completions = _progress.where((p) => p.status == 'completed').length;
    return ListView(
      children: [
        const SectionHeader(title: 'My Courses'),
        if (_courses.isEmpty)
          const EmptyState(icon: Icons.school, message: 'No courses yet')
        else
          GridView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            padding: const EdgeInsets.symmetric(horizontal: 16),
            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: 2,
              childAspectRatio: 1.5,
              crossAxisSpacing: 8,
              mainAxisSpacing: 8,
            ),
            itemCount: _courses.length,
            itemBuilder: (_, i) =>
                StatCard(title: _courses[i].title, value: _courses[i].level),
          ),
        const SectionHeader(title: 'Progress'),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: StatCard(
              title: 'Completed Lessons', value: completions.toString()),
        ),
        const SectionHeader(title: 'Latest News'),
        ..._feed.map((f) => ListTile(
              title: Text(f.title),
              subtitle: Text(f.sourceName),
            )),
      ],
    );
  }
}
