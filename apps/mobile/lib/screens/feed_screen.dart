import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../core/api_client.dart';
import '../models/feed.dart';
import '../widgets/error_state.dart';
import '../widgets/empty_state.dart';

class FeedScreen extends StatefulWidget {
  const FeedScreen({super.key});

  @override
  State<FeedScreen> createState() => _FeedScreenState();
}

class _FeedScreenState extends State<FeedScreen> {
  List<FeedItem> _items = [];
  FeedPrefs _prefs = const FeedPrefs(topics: [], mutedSources: []);
  bool _loading = true;
  String? _error;
  int _page = 1;
  bool _hasMore = true;
  final _scroll = ScrollController();

  @override
  void initState() {
    super.initState();
    _load();
    _scroll.addListener(() {
      if (_scroll.position.pixels >= _scroll.position.maxScrollExtent - 100 &&
          _hasMore) {
        _loadMore();
      }
    });
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() { _loading = true; _error = null; _page = 1; });
    final api = context.read<ApiClient>();
    try {
      final data = await api.get('/api/v1/feed?page=1') as List<dynamic>;
      final prefsData = await api.get('/api/v1/feed/prefs') as Map<String, dynamic>;
      setState(() {
        _items = data
            .map((e) => FeedItem.fromJson(e as Map<String, dynamic>))
            .toList();
        _prefs = FeedPrefs.fromJson(prefsData);
        _hasMore = data.length >= 20;
        _loading = false;
      });
    } on ApiException catch (e) {
      setState(() { _error = e.message; _loading = false; });
    }
  }

  Future<void> _loadMore() async {
    _page++;
    final api = context.read<ApiClient>();
    try {
      final data = await api.get('/api/v1/feed?page=$_page') as List<dynamic>;
      setState(() {
        _items.addAll(data.map((e) => FeedItem.fromJson(e as Map<String, dynamic>)));
        _hasMore = data.length >= 20;
      });
    } on ApiException {
      _page--;
    }
  }

  Future<void> _savePrefs() async {
    final api = context.read<ApiClient>();
    try {
      await api.put('/api/v1/feed/prefs', _prefs.toJson());
    } on ApiException {
      // non-fatal
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Center(child: CircularProgressIndicator());
    if (_error != null) return ErrorState(message: _error!, onRetry: _load);
    return Column(
      children: [
        ExpansionTile(
          title: const Text('Topic Preferences'),
          children: [
            Wrap(
              children: [
                ..._prefs.topics.map((t) => FilterChip(
                      label: Text(t),
                      selected: true,
                      onSelected: (_) {
                        setState(() {
                          _prefs = FeedPrefs(
                            topics: _prefs.topics.where((x) => x != t).toList(),
                            mutedSources: _prefs.mutedSources,
                          );
                        });
                        _savePrefs();
                      },
                    )),
              ],
            ),
          ],
        ),
        if (_items.isEmpty)
          const Expanded(
              child: EmptyState(icon: Icons.rss_feed, message: 'No feed items'))
        else
          Expanded(
            child: ListView.builder(
              controller: _scroll,
              itemCount: _items.length + (_hasMore ? 1 : 0),
              itemBuilder: (_, i) {
                if (i == _items.length) {
                  return const Center(child: CircularProgressIndicator());
                }
                final f = _items[i];
                return ListTile(
                  title: Text(f.title),
                  subtitle: Text(
                      '${f.sourceName} • ${f.publishedAt.length >= 10 ? f.publishedAt.substring(0, 10) : f.publishedAt}'),
                  onTap: () {},
                );
              },
            ),
          ),
      ],
    );
  }
}
