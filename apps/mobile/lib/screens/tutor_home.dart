import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../controllers/auth_controller.dart';
import '../core/api_client.dart';
import '../widgets/stat_card.dart';
import '../widgets/section_header.dart';
import '../widgets/error_state.dart';

class TutorHome extends StatefulWidget {
  const TutorHome({super.key});

  @override
  State<TutorHome> createState() => _TutorHomeState();
}

class _TutorHomeState extends State<TutorHome> {
  List<dynamic> _classes = [];
  int _pendingCount = 0;
  Map<String, dynamic>? _stats;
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
    final userId = context.read<AuthController>().currentUser?.id ?? '';
    try {
      final classesData = await api.get('/api/v1/classes?tutorId=$userId') as List<dynamic>;
      final pendingData = await api.get('/api/v1/submissions/pending') as List<dynamic>;
      final statsData = await api.get('/api/v1/billing/tutor-stats/$userId') as Map<String, dynamic>;
      setState(() {
        _classes = classesData;
        _pendingCount = pendingData.length;
        _stats = statsData;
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
    return ListView(
      children: [
        const SectionHeader(title: 'My Classes'),
        ..._classes.map((c) => ListTile(
              title: Text((c as Map<String, dynamic>)['name'] as String? ?? ''),
            )),
        const SectionHeader(title: 'Pending Submissions'),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: StatCard(title: 'Pending', value: _pendingCount.toString()),
        ),
        const SectionHeader(title: 'Earnings'),
        if (_stats != null)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: StatCard(
                title: 'Total Amount',
                value: '\$${_stats!["totalAmount"]}'),
          ),
      ],
    );
  }
}
