import 'dart:math' as math;

import 'package:home_widget/home_widget.dart';
import 'package:flutter/foundation.dart';
import '../models/models.dart';

class HomeWidgetService {
  static const _providerName = 'HomeWidgetProvider';

  static Future<void> updateWidgets({
    required List<DayPlan> plan,
    required List<ShoppingItem> shopping,
  }) async {
    try {
      final today = _todayPlan(plan);
      final lunch = today?.lunch?.localName ?? '--';
      final dinner = today?.dinner?.localName ?? '--';
      final groceries = shopping.take(4).map((e) => e.name).join(', ');
      final previewLength = math.min(groceries.length, 72);
      final shoppingPreview = groceries.isEmpty
          ? 'No items'
          : groceries.substring(0, previewLength);

      await HomeWidget.saveWidgetData('plan_lunch', lunch);
      await HomeWidget.saveWidgetData('plan_dinner', dinner);
      await HomeWidget.saveWidgetData('shopping_preview', shoppingPreview);
      await HomeWidget.updateWidget(name: _providerName);
    } catch (e) {
      debugPrint('Home widget update failed: $e');
    }
  }

  static DayPlan? _todayPlan(List<DayPlan> plan) {
    if (plan.isEmpty) return null;
    final weekday = DateTime.now().weekday; // Mon=1
    final index = (weekday - 1).clamp(0, plan.length - 1);
    return plan[index];
  }
}
