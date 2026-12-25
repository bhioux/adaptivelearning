import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../controllers/auth_controller.dart';
import '../models/user.dart';
import 'student_home.dart';
import 'tutor_home.dart';
import 'parent_home.dart';
import 'admin_home.dart';
import 'course_list_screen.dart';
import 'feed_screen.dart';
import 'live_screen.dart';
import 'profile_screen.dart';

class HomeShell extends StatefulWidget {
  const HomeShell({super.key});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _index = 0;

  Widget _homeTab(Role? role) {
    switch (role) {
      case Role.tutor:
        return const TutorHome();
      case Role.parent:
        return const ParentHome();
      case Role.admin:
        return const AdminHome();
      default:
        return const StudentHome();
    }
  }

  @override
  Widget build(BuildContext context) {
    final role = context.watch<AuthController>().role;
    final tabs = [
      _homeTab(role),
      const CourseListScreen(),
      const FeedScreen(),
      const LiveScreen(),
      const ProfileScreen(),
    ];
    return Scaffold(
      body: IndexedStack(index: _index, children: tabs),
      bottomNavigationBar: BottomNavigationBar(
        currentIndex: _index,
        onTap: (i) => setState(() => _index = i),
        type: BottomNavigationBarType.fixed,
        items: const [
          BottomNavigationBarItem(icon: Icon(Icons.home), label: 'Home'),
          BottomNavigationBarItem(icon: Icon(Icons.school), label: 'Courses'),
          BottomNavigationBarItem(icon: Icon(Icons.rss_feed), label: 'Feed'),
          BottomNavigationBarItem(icon: Icon(Icons.live_tv), label: 'Live'),
          BottomNavigationBarItem(icon: Icon(Icons.person), label: 'Profile'),
        ],
      ),
    );
  }
}
