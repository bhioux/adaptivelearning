import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../core/api_client.dart';
import '../widgets/section_header.dart';
import '../widgets/error_state.dart';
import '../widgets/empty_state.dart';

class ParentHome extends StatefulWidget {
  const ParentHome({super.key});

  @override
  State<ParentHome> createState() => _ParentHomeState();
}

class _ParentHomeState extends State<ParentHome> {
  List<dynamic> _students = [];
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
      final data = await api.get('/api/v1/parents/students') as List<dynamic>;
      setState(() { _students = data; _loading = false; });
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
        const SectionHeader(title: 'Linked Students'),
        if (_students.isEmpty)
          const Expanded(
              child: EmptyState(icon: Icons.people, message: 'No linked students'))
        else
          Expanded(
            child: ListView.builder(
              itemCount: _students.length,
              itemBuilder: (_, i) {
                final s = _students[i] as Map<String, dynamic>;
                return ListTile(
                  leading: const Icon(Icons.person),
                  title: Text(s['displayName'] as String? ?? s['email'] as String? ?? ''),
                  subtitle: const Text('Active session: —'),
                );
              },
            ),
          ),
      ],
    );
  }
}
