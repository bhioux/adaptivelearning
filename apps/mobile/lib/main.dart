import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'core/api_client.dart';
import 'controllers/auth_controller.dart';
import 'screens/login_screen.dart';
import 'screens/home_shell.dart';

void main() {
  runApp(const AdaptiveLearningApp());
}

class AdaptiveLearningApp extends StatelessWidget {
  const AdaptiveLearningApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        Provider<ApiClient>(create: (_) => ApiClient()),
        ChangeNotifierProxyProvider<ApiClient, AuthController>(
          create: (ctx) => AuthController(ctx.read<ApiClient>()),
          update: (ctx, api, prev) => prev ?? AuthController(api),
        ),
      ],
      child: MaterialApp(
        title: 'Adaptive Learning',
        theme: ThemeData(
          colorScheme: ColorScheme.fromSeed(
            seedColor: const Color(0xFFeb7441),
            primary: const Color(0xFFeb7441),
            secondary: const Color(0xFF0056d2),
          ),
          fontFamily: 'Inter',
          useMaterial3: true,
        ),
        home: Consumer<AuthController>(
          builder: (ctx, auth, _) {
            if (auth.isAuthenticated) return const HomeShell();
            return const LoginScreen();
          },
        ),
      ),
    );
  }
}
