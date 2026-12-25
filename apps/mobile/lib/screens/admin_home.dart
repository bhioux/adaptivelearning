import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../core/api_client.dart';
import '../widgets/stat_card.dart';
import '../widgets/section_header.dart';
import '../widgets/error_state.dart';

class AdminHome extends StatefulWidget {
  const AdminHome({super.key});

  @override
  State<AdminHome> createState() => _AdminHomeState();
}

class _AdminHomeState extends State<AdminHome> {
  int _userCount = 0;
  int _pendingApps = 0;
  int _pendingNews = 0;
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
      final users = await api.get('/api/v1/users') as List<dynamic>;
      final apps = await api.get('/api/v1/tutor/applications?status=pending') as List<dynamic>;
      final news = await api.get('/api/v1/news?status=pending') as List<dynamic>;
      setState(() {
        _userCount = users.length;
        _pendingApps = apps.length;
        _pendingNews = news.length;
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
        const SectionHeader(title: 'Platform Overview'),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: Row(
            children: [
              Expanded(child: StatCard(title: 'Users', value: _userCount.toString())),
              const SizedBox(width: 8),
              Expanded(child: StatCard(title: 'Pending Tutor Apps', value: _pendingApps.toString())),
              const SizedBox(width: 8),
              Expanded(child: StatCard(title: 'Pending News', value: _pendingNews.toString())),
            ],
          ),
        ),
      ],
    );
  }
}
