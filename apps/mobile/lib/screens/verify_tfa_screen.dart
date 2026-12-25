import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../controllers/auth_controller.dart';

class VerifyTfaScreen extends StatefulWidget {
  final String sessionId;
  const VerifyTfaScreen({super.key, required this.sessionId});

  @override
  State<VerifyTfaScreen> createState() => _VerifyTfaScreenState();
}

class _VerifyTfaScreenState extends State<VerifyTfaScreen> {
  final _ctrl = TextEditingController();

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  Future<void> _verify() async {
    final auth = context.read<AuthController>();
    await auth.verifyTfa(widget.sessionId, _ctrl.text.trim());
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Two-Factor Auth')),
      body: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          children: [
            const Text('Enter your 6-character code'),
            const SizedBox(height: 16),
            TextFormField(
              controller: _ctrl,
              decoration: const InputDecoration(labelText: 'Code'),
              maxLength: 6,
            ),
            const SizedBox(height: 16),
            Consumer<AuthController>(
              builder: (_, auth, __) {
                if (auth.error != null) {
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: Text(auth.error!,
                        style: const TextStyle(color: Colors.red)),
                  );
                }
                return const SizedBox.shrink();
              },
            ),
            Consumer<AuthController>(
              builder: (_, auth, __) => ElevatedButton(
                onPressed: auth.isLoading ? null : _verify,
                child: auth.isLoading
                    ? const CircularProgressIndicator()
                    : const Text('Verify'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
