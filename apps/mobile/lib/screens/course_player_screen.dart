import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../core/api_client.dart';
import '../controllers/auth_controller.dart';
import '../models/course.dart';
import '../models/adaptive.dart';
import '../models/progress.dart';
import '../widgets/error_state.dart';

class CoursePlayerScreen extends StatefulWidget {
  final CourseModel course;
  const CoursePlayerScreen({super.key, required this.course});

  @override
  State<CoursePlayerScreen> createState() => _CoursePlayerScreenState();
}

class _CoursePlayerScreenState extends State<CoursePlayerScreen> {
  final List<Map<String, dynamic>> _sessionItems = [];
  AdaptiveNextResponse? _current;
  String? _selectedAnswer;
  bool _loading = true;
  bool _submitting = false;
  String? _error;
  CertificateResult? _certificate;
  bool _done = false;

  @override
  void initState() {
    super.initState();
    _startSession();
  }

  Future<void> _startSession() async {
    setState(() { _loading = true; _error = null; });
    final api = context.read<ApiClient>();
    try {
      await api.post('/proctoring/sessions', {
        'courseId': widget.course.id,
      });
      await _fetchNext();
    } on ApiException catch (e) {
      setState(() { _error = e.message; _loading = false; });
    }
  }

  Future<void> _fetchNext() async {
    final api = context.read<ApiClient>();
    try {
      final data = await api.post('/adaptive/next', {
        'courseId': widget.course.id,
        'sessionItems': _sessionItems,
      }) as Map<String, dynamic>;
      final resp = AdaptiveNextResponse.fromJson(data);
      setState(() {
        _current = resp;
        _selectedAnswer = null;
        _loading = false;
      });
      if (resp.mastery >= 0.9 || resp.item == null) {
        await _completeLesson(resp.lessonId);
      }
    } on ApiException catch (e) {
      setState(() { _error = e.message; _loading = false; });
    }
  }

  Future<void> _submitAnswer() async {
    if (_selectedAnswer == null || _current?.item == null) return;
    setState(() => _submitting = true);
    _sessionItems.add({'itemId': _current!.item!.id, 'answer': _selectedAnswer});
    await _fetchNext();
    setState(() => _submitting = false);
  }

  Future<void> _completeLesson(String lessonId) async {
    final api = context.read<ApiClient>();
    final userId = context.read<AuthController>().currentUser?.id ?? '';
    try {
      await api.post('/api/v1/progress', {
        'lessonId': lessonId,
        'sessionItems': _sessionItems,
      });
      await api.post('/api/v1/progress/complete', {'lessonId': lessonId});
      final certData = await api.get(
          '/api/v1/certificates/${widget.course.id}/$userId') as Map<String, dynamic>;
      setState(() {
        _certificate = CertificateResult.fromJson(certData);
        _done = true;
        _loading = false;
      });
    } on ApiException catch (e) {
      setState(() { _error = e.message; _loading = false; });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(widget.course.title)),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? ErrorState(message: _error!)
              : _done
                  ? _buildResult()
                  : _buildQuiz(),
    );
  }

  Widget _buildResult() {
    final cert = _certificate;
    if (cert == null) return const Center(child: Text('Course complete!'));
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              cert.complete ? Icons.verified : Icons.check_circle_outline,
              size: 64,
              color: cert.complete ? Colors.amber : Colors.green,
            ),
            const SizedBox(height: 16),
            Text(
              cert.complete ? 'Certificate Earned!' : 'Lesson Complete',
              style: Theme.of(context).textTheme.headlineSmall,
            ),
            if (cert.completedLessons != null && cert.totalLessons != null)
              Text('${cert.completedLessons} / ${cert.totalLessons} lessons completed'),
          ],
        ),
      ),
    );
  }

  Widget _buildQuiz() {
    final item = _current?.item;
    if (item == null) return const Center(child: Text('No items available'));
    final questionText =
        item.question['text'] as String? ?? item.question.toString();
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            height: 200,
            color: Colors.black12,
            alignment: Alignment.center,
            child: const Text('Video playback deferred',
                style: TextStyle(color: Colors.grey)),
          ),
          const SizedBox(height: 16),
          Text(questionText, style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 8),
          RadioGroup<String>(
            groupValue: _selectedAnswer,
            onChanged: (v) => setState(() => _selectedAnswer = v),
            child: Column(
              children: item.options.map((opt) {
                final optStr = opt.toString();
                return RadioListTile<String>(
                  value: optStr,
                  title: Text(optStr),
                );
              }).toList(),
            ),
          ),
          const SizedBox(height: 16),
          ElevatedButton(
            onPressed:
                (_selectedAnswer == null || _submitting) ? null : _submitAnswer,
            child: _submitting
                ? const CircularProgressIndicator()
                : const Text('Submit Answer'),
          ),
        ],
      ),
    );
  }
}
