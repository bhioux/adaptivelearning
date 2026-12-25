import 'dart:async';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../core/api_client.dart';
import '../controllers/auth_controller.dart';
import '../models/live.dart';
import '../widgets/error_state.dart';

class LiveScreen extends StatefulWidget {
  final String? sessionId;
  const LiveScreen({super.key, this.sessionId});

  @override
  State<LiveScreen> createState() => _LiveScreenState();
}

class _LiveScreenState extends State<LiveScreen> {
  LiveSession? _session;
  List<AttendanceRow> _attendance = [];
  List<ChatMessageModel> _chat = [];
  bool _loading = true;
  String? _error;
  Timer? _attendanceTimer;
  Timer? _chatTimer;
  final _msgCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    if (widget.sessionId != null) {
      _loadSession();
    } else {
      setState(() => _loading = false);
    }
  }

  @override
  void dispose() {
    _attendanceTimer?.cancel();
    _chatTimer?.cancel();
    _msgCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadSession() async {
    final api = context.read<ApiClient>();
    try {
      final data = await api
          .get('/api/v1/live/sessions/${widget.sessionId}') as Map<String, dynamic>;
      setState(() { _session = LiveSession.fromJson(data); _loading = false; });
      _attendanceTimer =
          Timer.periodic(const Duration(seconds: 30), (_) => _loadAttendance());
      _chatTimer =
          Timer.periodic(const Duration(seconds: 5), (_) => _loadChat());
      await _loadAttendance();
      await _loadChat();
    } on ApiException catch (e) {
      setState(() { _error = e.message; _loading = false; });
    }
  }

  Future<void> _loadAttendance() async {
    if (!mounted) return;
    final api = context.read<ApiClient>();
    try {
      final data = await api
          .get('/api/v1/live/sessions/${widget.sessionId}/attendance') as List<dynamic>;
      if (mounted) {
        setState(() {
          _attendance = data
              .map((e) => AttendanceRow.fromJson(e as Map<String, dynamic>))
              .toList();
        });
      }
    } on ApiException {
      // non-fatal
    }
  }

  Future<void> _loadChat() async {
    if (!mounted) return;
    final api = context.read<ApiClient>();
    try {
      final data = await api
          .get('/api/v1/live/sessions/${widget.sessionId}/messages') as List<dynamic>;
      if (mounted) {
        setState(() {
          _chat = data
              .map((e) => ChatMessageModel.fromJson(e as Map<String, dynamic>))
              .toList();
        });
      }
    } on ApiException {
      // non-fatal
    }
  }

  Future<void> _sendMessage() async {
    final text = _msgCtrl.text.trim();
    if (text.isEmpty) return;
    final api = context.read<ApiClient>();
    try {
      await api.post(
          '/api/v1/live/sessions/${widget.sessionId}/messages', {'message': text});
      _msgCtrl.clear();
      await _loadChat();
    } on ApiException {
      // non-fatal
    }
  }

  Future<void> _join() async {
    final api = context.read<ApiClient>();
    try {
      await api.post('/live/sessions/${widget.sessionId}/attendance');
      await _loadAttendance();
    } on ApiException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(e.message)));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Center(child: CircularProgressIndicator());
    if (widget.sessionId == null) {
      return const Center(
          child: Text('Select a live session from your schedule'));
    }
    if (_error != null) return ErrorState(message: _error!);
    return Scaffold(
      appBar: AppBar(
        title: Text(_session?.roomId ?? 'Live'),
        actions: [
          TextButton(
            onPressed: _join,
            child: const Text('Join', style: TextStyle(color: Colors.white)),
          ),
        ],
      ),
      body: Column(
        children: [
          if (_session != null)
            Padding(
              padding: const EdgeInsets.all(8),
              child: Text('Started: ${_session!.startedAt}'),
            ),
          ExpansionTile(
            title: Text('Attendance (${_attendance.length})'),
            children: _attendance
                .map((a) => ListTile(
                      title: Text(a.userId),
                      subtitle: Text(a.joinedAt),
                    ))
                .toList(),
          ),
          const Divider(),
          Expanded(
            child: ListView.builder(
              itemCount: _chat.length,
              itemBuilder: (_, i) {
                final m = _chat[i];
                final isMe = m.userId ==
                    context.read<AuthController>().currentUser?.id;
                return ListTile(
                  title: Text(m.message),
                  subtitle: Text(m.userId),
                  trailing: Text(m.sentAt.length >= 10
                      ? m.sentAt.substring(0, 10)
                      : m.sentAt),
                  tileColor: isMe ? Colors.blue.shade50 : null,
                );
              },
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(8),
            child: Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _msgCtrl,
                    decoration:
                        const InputDecoration(hintText: 'Type a message'),
                  ),
                ),
                IconButton(
                    onPressed: _sendMessage, icon: const Icon(Icons.send)),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
