import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../core/api_client.dart';
import '../models/course.dart';
import '../widgets/error_state.dart';
import '../widgets/empty_state.dart';
import 'course_player_screen.dart';

class CourseListScreen extends StatefulWidget {
  const CourseListScreen({super.key});

  @override
  State<CourseListScreen> createState() => _CourseListScreenState();
}

class _CourseListScreenState extends State<CourseListScreen> {
  List<CourseModel> _all = [];
  List<CourseModel> _filtered = [];
  bool _loading = true;
  String? _error;
  final _search = TextEditingController();

  @override
  void initState() {
    super.initState();
    _load();
    _search.addListener(_filter);
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  void _filter() {
    final q = _search.text.toLowerCase();
    setState(() {
      _filtered = _all
          .where((c) =>
              c.title.toLowerCase().contains(q) ||
              c.description.toLowerCase().contains(q))
          .toList();
    });
  }

  Future<void> _load() async {
    setState(() { _loading = true; _error = null; });
    final api = context.read<ApiClient>();
    try {
      final data = await api.get('/api/v1/courses') as List<dynamic>;
      final courses = data
          .map((e) => CourseModel.fromJson(e as Map<String, dynamic>))
          .toList();
      setState(() { _all = courses; _filtered = courses; _loading = false; });
    } on ApiException catch (e) {
      setState(() { _error = e.message; _loading = false; });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Center(child: CircularProgressIndicator());
    if (_error != null) return ErrorState(message: _error!, onRetry: _load);
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.all(16),
          child: TextField(
            controller: _search,
            decoration: const InputDecoration(
                hintText: 'Search courses...',
                prefixIcon: Icon(Icons.search)),
          ),
        ),
        if (_filtered.isEmpty)
          const Expanded(
              child: EmptyState(icon: Icons.school, message: 'No courses found'))
        else
          Expanded(
            child: ListView.builder(
              itemCount: _filtered.length,
              itemBuilder: (_, i) {
                final c = _filtered[i];
                return ListTile(
                  title: Text(c.title),
                  subtitle: Text(c.level),
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                        builder: (_) => CoursePlayerScreen(course: c)),
                  ),
                );
              },
            ),
          ),
      ],
    );
  }
}
