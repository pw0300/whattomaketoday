import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../models/models.dart';
import '../services/services.dart';
import '../state/app_state.dart';

class RemindersScreen extends StatefulWidget {
  const RemindersScreen({super.key});

  @override
  State<RemindersScreen> createState() => _RemindersScreenState();
}

class _RemindersScreenState extends State<RemindersScreen> {
  late ReminderSettings _settings;

  @override
  void initState() {
    super.initState();
    _settings = context.read<AppState>().reminderSettings;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Reminders')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          SwitchListTile(
            title: const Text('Meal reminders'),
            value: _settings.mealRemindersEnabled,
            onChanged: (val) {
              _updateSettings(_settings.copyWith(mealRemindersEnabled: val));
            },
          ),
          if (_settings.mealRemindersEnabled) ...[
            _timeRow(
              label: 'Breakfast',
              time: _settings.breakfastTime,
              onTap: () => _pickTime(
                _settings.breakfastTime,
                (picked) => _updateSettings(
                  _settings.copyWith(
                    breakfastMinutes: ReminderSettings.toMinutes(picked),
                  ),
                ),
              ),
            ),
            _timeRow(
              label: 'Lunch',
              time: _settings.lunchTime,
              onTap: () => _pickTime(
                _settings.lunchTime,
                (picked) => _updateSettings(
                  _settings.copyWith(
                    lunchMinutes: ReminderSettings.toMinutes(picked),
                  ),
                ),
              ),
            ),
            _timeRow(
              label: 'Dinner',
              time: _settings.dinnerTime,
              onTap: () => _pickTime(
                _settings.dinnerTime,
                (picked) => _updateSettings(
                  _settings.copyWith(
                    dinnerMinutes: ReminderSettings.toMinutes(picked),
                  ),
                ),
              ),
            ),
          ],
          const Divider(),
          SwitchListTile(
            title: const Text('Pantry expiry alerts'),
            value: _settings.pantryExpiryEnabled,
            onChanged: (val) {
              _updateSettings(_settings.copyWith(pantryExpiryEnabled: val));
            },
          ),
          SwitchListTile(
            title: const Text('Defrost reminders'),
            value: _settings.defrostRemindersEnabled,
            onChanged: (val) {
              _updateSettings(_settings.copyWith(defrostRemindersEnabled: val));
            },
          ),
        ],
      ),
    );
  }

  Widget _timeRow({
    required String label,
    required TimeOfDay time,
    required VoidCallback onTap,
  }) {
    return ListTile(
      title: Text(label),
      trailing: Text(time.format(context)),
      onTap: onTap,
    );
  }

  Future<void> _pickTime(
    TimeOfDay initial,
    ValueChanged<TimeOfDay> onPicked,
  ) async {
    final picked = await showTimePicker(context: context, initialTime: initial);
    if (!mounted) return;
    if (picked != null) {
      onPicked(picked);
    }
  }

  Future<void> _updateSettings(ReminderSettings updated) async {
    final previous = _settings;
    setState(() => _settings = updated);
    final appState = context.read<AppState>();
    final notificationService = context.read<NotificationService>();

    context.read<AnalyticsService>().logEvent(
      'reminders_update',
      parameters: {
        'meal_enabled': updated.mealRemindersEnabled ? 1 : 0,
        'pantry_enabled': updated.pantryExpiryEnabled ? 1 : 0,
        'defrost_enabled': updated.defrostRemindersEnabled ? 1 : 0,
      },
    );
    final enablingAnyReminder =
        (!previous.mealRemindersEnabled && updated.mealRemindersEnabled) ||
        (!previous.pantryExpiryEnabled && updated.pantryExpiryEnabled) ||
        (!previous.defrostRemindersEnabled && updated.defrostRemindersEnabled);
    if (enablingAnyReminder) {
      await notificationService.requestPermissions();
    }
    await appState.updateReminderSettings(updated);
    await notificationService.scheduleMealReminders(updated);
    if (updated.pantryExpiryEnabled) {
      await notificationService.schedulePantryExpiry(appState.pantry);
    } else {
      await notificationService.clearPantryExpiryReminders();
    }
    if (!updated.defrostRemindersEnabled) {
      await notificationService.clearDefrostReminders();
    }
  }
}
