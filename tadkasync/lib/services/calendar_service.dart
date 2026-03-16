import 'package:add_2_calendar/add_2_calendar.dart';

class CalendarService {
  static Future<void> addMealEvent({
    required String title,
    required DateTime start,
    Duration duration = const Duration(hours: 1),
    String? description,
  }) async {
    final event = Event(
      title: title,
      description: description,
      startDate: start,
      endDate: start.add(duration),
    );
    await Add2Calendar.addEvent2Cal(event);
  }
}
