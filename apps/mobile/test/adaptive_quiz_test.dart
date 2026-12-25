import 'package:flutter_test/flutter_test.dart';

void main() {
  group('AdaptiveQuiz session logic', () {
    List<Map<String, dynamic>> buildSessionItems(
        List<Map<String, dynamic>> answers) {
      final seen = <String>{};
      final result = <Map<String, dynamic>>[];
      for (final a in answers) {
        final id = a['itemId'] as String;
        if (seen.contains(id)) continue;
        seen.add(id);
        result.add(a);
      }
      return result;
    }

    bool shouldStopForMastery(
        List<Map<String, dynamic>> items, double mastery) {
      return mastery >= 0.9 || items.isEmpty;
    }

    test('no duplicate itemIds in sessionItems', () {
      final answers = [
        {'itemId': 'a1', 'answer': 'A'},
        {'itemId': 'a2', 'answer': 'B'},
        {'itemId': 'a1', 'answer': 'C'},
      ];
      final result = buildSessionItems(answers);
      final ids = result.map((e) => e['itemId']).toList();
      expect(ids.toSet().length, ids.length);
      expect(ids.length, 2);
    });

    test('mastery >= 0.9 short-circuits fetch loop', () {
      final items = [{'itemId': 'a1', 'answer': 'X'}];
      expect(shouldStopForMastery(items, 0.95), isTrue);
    });

    test('mastery < 0.9 does not short-circuit', () {
      final items = [{'itemId': 'a1', 'answer': 'X'}];
      expect(shouldStopForMastery(items, 0.5), isFalse);
    });

    test('empty items list short-circuits', () {
      expect(shouldStopForMastery([], 0.0), isTrue);
    });
  });
}
