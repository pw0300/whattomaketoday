import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import 'package:share_plus/share_plus.dart';
import '../models/models.dart';
import '../services/services.dart';
import '../state/app_state.dart';
import 'receipt_screen.dart';

class DragMealData {
  final int dayIndex;
  final bool isLunch;
  final Dish dish;
  DragMealData({
    required this.dayIndex,
    required this.isLunch,
    required this.dish,
  });
}

class _CookBriefComposerResult {
  final String language;
  final String notes;

  const _CookBriefComposerResult({
    required this.language,
    required this.notes,
  });
}

class PlannerScreen extends StatelessWidget {
  final List<Dish> approvedDishes;

  const PlannerScreen({super.key, required this.approvedDishes});

  @override
  Widget build(BuildContext context) {
    final appState = context.watch<AppState>();
    final plan = appState.mealPlan;
    final settings = appState.reminderSettings;
    final hasDishes = _plannerCandidates(appState).isNotEmpty;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Meal Planner'),
        actions: [
          IconButton(
            icon: const Icon(Icons.receipt_long_outlined),
            tooltip: 'View Weekly Receipt',
            onPressed: () {
              Navigator.push(
                context,
                MaterialPageRoute(builder: (context) => const ReceiptScreen()),
              );
            },
          ),
          IconButton(
            icon: const Icon(Icons.auto_awesome),
            tooltip: 'Auto-fill empty slots',
            onPressed: () => _autoFillPlan(context),
          ),
          IconButton(
            icon: const Icon(Icons.delete_sweep_outlined),
            tooltip: 'Clear entire plan',
            onPressed: () => _clearPlan(context),
          ),
          IconButton(
            icon: const Icon(Icons.share_outlined),
            onPressed: () {
              if (plan.isEmpty) return;
              context.read<AnalyticsService>().logEvent('plan_share');
              final content = plan
                  .map((day) {
                    final lunch = day.lunch?.localName ?? '--';
                    final dinner = day.dinner?.localName ?? '--';
                    return '${day.day}: Lunch - $lunch | Dinner - $dinner';
                  })
                  .join('\n');
              SharePlus.instance.share(
                ShareParams(text: 'My Meal Plan:\n$content'),
              );
            },
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Padding(
            padding: const EdgeInsets.only(bottom: 16),
            child: _buildTodayCookCard(context, appState, plan),
          ),
          Padding(
            padding: const EdgeInsets.only(bottom: 16),
            child: _buildSavedRecipesCard(context, appState),
          ),
          if (!hasDishes)
            const Padding(
              padding: EdgeInsets.only(bottom: 16),
              child: Text(
                'Generate a menu first, then like dishes to fine-tune your plan.',
              ),
            ),
          ...plan.asMap().entries.map((entry) {
            final planIndex = entry.key;
            final dayPlan = entry.value;
            return Card(
              margin: const EdgeInsets.only(bottom: 16),
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      dayPlan.day,
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    const SizedBox(height: 8),
                    _buildMealRow(
                      context,
                      dayIndex: planIndex,
                      isLunch: true,
                      label: 'Lunch',
                      dish: dayPlan.lunch,
                      onPick: () =>
                          _selectDish(context, planIndex, isLunch: true),
                      onCalendar: dayPlan.lunch == null
                          ? null
                          : () => _addToCalendar(
                              context,
                              planIndex,
                              'Lunch',
                              dayPlan.lunch!,
                              settings.lunchTime,
                            ),
                      onDefrost:
                          !settings.defrostRemindersEnabled ||
                              dayPlan.lunch == null
                          ? null
                          : () => _addDefrostReminder(
                              context,
                              planIndex,
                              'Lunch',
                              dayPlan.lunch!,
                              settings.lunchTime,
                              settings.defrostLeadHours,
                            ),
                    ),
                    _buildMealRow(
                      context,
                      dayIndex: planIndex,
                      isLunch: false,
                      label: 'Dinner',
                      dish: dayPlan.dinner,
                      onPick: () =>
                          _selectDish(context, planIndex, isLunch: false),
                      onCalendar: dayPlan.dinner == null
                          ? null
                          : () => _addToCalendar(
                              context,
                              planIndex,
                              'Dinner',
                              dayPlan.dinner!,
                              settings.dinnerTime,
                            ),
                      onDefrost:
                          !settings.defrostRemindersEnabled ||
                              dayPlan.dinner == null
                          ? null
                          : () => _addDefrostReminder(
                              context,
                              planIndex,
                              'Dinner',
                              dayPlan.dinner!,
                              settings.dinnerTime,
                              settings.defrostLeadHours,
                            ),
                    ),
                  ],
                ),
              ),
            );
          }),
        ],
      ),
    );
  }

  Widget _buildTodayCookCard(
    BuildContext context,
    AppState appState,
    List<DayPlan> plan,
  ) {
    final todayIndex = _todayIndexForPlan(plan.length);
    final todayPlan = plan.isNotEmpty ? plan[todayIndex] : null;
    final tomorrowPlan = plan.isNotEmpty
        ? plan[(todayIndex + 1) % plan.length]
        : null;
    final todayMeals = _mealSummary(todayPlan);
    final tomorrowMeals = _mealSummary(tomorrowPlan);
    final hasTodayMeals = todayMeals.isNotEmpty;

    return Card(
      color: Theme.of(context).colorScheme.primaryContainer,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const Icon(Icons.today_outlined),
                const SizedBox(width: 8),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'What to make today',
                        style: Theme.of(context).textTheme.titleLarge,
                      ),
                      Text(
                        todayPlan?.day ?? 'Today',
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    ],
                  ),
                ),
                if (hasTodayMeals)
                  FilledButton.icon(
                    onPressed: () => _shareCookBrief(context, todayPlan),
                    icon: const Icon(Icons.message_outlined),
                    label: const Text('Send to Cook'),
                  ),
              ],
            ),
            const SizedBox(height: 16),
            if (hasTodayMeals)
              ...todayMeals.map(
                (meal) => Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Container(
                    width: double.infinity,
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 10,
                    ),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.8),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Text(meal),
                  ),
                ),
              )
            else
              Text(
                'Today is not planned yet. Auto-fill the week or add dishes to start your cook brief.',
                style: Theme.of(context).textTheme.bodyMedium,
              ),
            const SizedBox(height: 8),
            Text(
              tomorrowMeals.isEmpty
                  ? 'Tomorrow prep appears here once the plan is filled.'
                  : 'Tomorrow prep: ${tomorrowMeals.take(2).join(' • ')}',
              style: Theme.of(context).textTheme.bodySmall,
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                OutlinedButton.icon(
                  onPressed: hasTodayMeals
                      ? () {
                          Navigator.push(
                            context,
                            MaterialPageRoute(
                              builder: (context) => const ReceiptScreen(),
                            ),
                          );
                        }
                      : () => _autoFillPlan(context),
                  icon: Icon(
                    hasTodayMeals
                        ? Icons.receipt_long_outlined
                        : Icons.auto_awesome,
                  ),
                  label: Text(
                    hasTodayMeals ? 'Weekly Receipt' : 'Auto-fill Plan',
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildSavedRecipesCard(BuildContext context, AppState appState) {
    final recipes = appState.savedRecipes;
    final readyCount = recipes.where((recipe) => recipe.parseStatus == 'parsed').length;

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const Icon(Icons.bookmark_added_outlined),
                const SizedBox(width: 8),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Saved recipe inbox',
                        style: Theme.of(context).textTheme.titleLarge,
                      ),
                      Text(
                        'Save links or quick notes, then turn them into safe planned meals.',
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    ],
                  ),
                ),
                FilledButton.icon(
                  onPressed: () => _showAddSavedRecipeDialog(context),
                  icon: const Icon(Icons.add),
                  label: const Text('Add'),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 12,
              runSpacing: 12,
              children: [
                _buildInboxStat('Inbox', recipes.length.toString()),
                _buildInboxStat('Ready', readyCount.toString()),
                _buildInboxStat('Flow', 'Save • Parse • Plan'),
              ],
            ),
            const SizedBox(height: 12),
            if (recipes.isEmpty)
              Text(
                'Your saved recipes will show up here after the first link or manual note.',
                style: Theme.of(context).textTheme.bodyMedium,
              )
            else
              ...recipes.map(
                (recipe) => Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Container(
                    decoration: BoxDecoration(
                      color: Theme.of(context).colorScheme.surfaceContainerHighest,
                      borderRadius: BorderRadius.circular(16),
                    ),
                    padding: const EdgeInsets.all(12),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            Chip(
                              label: Text(
                                recipe.sourceType == 'url'
                                    ? 'Link saved'
                                    : 'Manual note',
                              ),
                              materialTapTargetSize:
                                  MaterialTapTargetSize.shrinkWrap,
                            ),
                            Chip(
                              label: Text(
                                recipe.parseStatus == 'parsed'
                                    ? 'Ready'
                                    : recipe.parseStatus == 'failed'
                                    ? 'Needs edits'
                                    : 'Draft',
                              ),
                              backgroundColor: recipe.parseStatus == 'parsed'
                                  ? Colors.green.shade100
                                  : recipe.parseStatus == 'failed'
                                  ? Colors.orange.shade100
                                  : null,
                              materialTapTargetSize:
                                  MaterialTapTargetSize.shrinkWrap,
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Text(
                          recipe.title,
                          style: Theme.of(context).textTheme.titleMedium,
                        ),
                        if ((recipe.sourceUrl ?? '').trim().isNotEmpty)
                          Padding(
                            padding: const EdgeInsets.only(top: 4),
                            child: Text(
                              recipe.sourceUrl!,
                              style: Theme.of(context).textTheme.bodySmall,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        if ((recipe.notes ?? '').trim().isNotEmpty)
                          Padding(
                            padding: const EdgeInsets.only(top: 6),
                            child: Text(recipe.notes!),
                          ),
                        if (recipe.parsedDish != null)
                          Padding(
                            padding: const EdgeInsets.only(top: 6),
                            child: Text(
                              'Parsed as: ${recipe.parsedDish!.localName}',
                              style: Theme.of(context).textTheme.bodyMedium
                                  ?.copyWith(fontWeight: FontWeight.w700),
                            ),
                          ),
                        if ((recipe.parseError ?? '').trim().isNotEmpty)
                          Padding(
                            padding: const EdgeInsets.only(top: 6),
                            child: Text(
                              recipe.parseError!,
                              style: TextStyle(color: Colors.orange.shade800),
                            ),
                          ),
                        const SizedBox(height: 10),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: [
                            OutlinedButton.icon(
                              onPressed: () => _parseSavedRecipe(
                                context,
                                recipe,
                              ),
                              icon: const Icon(Icons.auto_awesome_outlined),
                              label: const Text('Parse'),
                            ),
                            if (recipe.parsedDish != null)
                              FilledButton.icon(
                                onPressed: () => _useSavedRecipeInMenu(
                                  context,
                                  recipe,
                                ),
                                icon: const Icon(Icons.check_circle_outline),
                                label: const Text('Add to menu'),
                              ),
                            IconButton(
                              onPressed: () =>
                                  appState.removeSavedRecipe(recipe.id),
                              icon: const Icon(Icons.delete_outline),
                              tooltip: 'Remove saved recipe',
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _buildInboxStat(String label, String value) {
    return Container(
      constraints: const BoxConstraints(minWidth: 96),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.9),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: const Color(0xFF1B4332).withValues(alpha: 0.08)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label.toUpperCase(),
            style: const TextStyle(
              fontSize: 10,
              fontWeight: FontWeight.bold,
              letterSpacing: 1.2,
              color: Color(0x801B4332),
            ),
          ),
          const SizedBox(height: 4),
          Text(
            value,
            style: const TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w800,
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _showAddSavedRecipeDialog(BuildContext context) async {
    final titleController = TextEditingController();
    final urlController = TextEditingController();
    final notesController = TextEditingController();
    var sourceType = 'url';

    final saved = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (context) {
        return StatefulBuilder(
          builder: (context, setModalState) {
            return Padding(
              padding: EdgeInsets.only(
                left: 20,
                right: 20,
                top: 8,
                bottom: MediaQuery.of(context).viewInsets.bottom + 20,
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Save a recipe',
                    style: Theme.of(context).textTheme.titleLarge,
                  ),
                  const SizedBox(height: 6),
                  Text(
                    'Paste a link or save a quick note. You can structure it into a safe meal later.',
                    style: Theme.of(context).textTheme.bodyMedium,
                  ),
                  const SizedBox(height: 16),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: ['url', 'manual'].map((option) {
                      return ChoiceChip(
                        label: Text(
                          option == 'url' ? 'Paste link' : 'Quick note',
                        ),
                        selected: sourceType == option,
                        onSelected: (_) {
                          setModalState(() => sourceType = option);
                        },
                      );
                    }).toList(growable: false),
                  ),
                  const SizedBox(height: 16),
                  TextField(
                    controller: titleController,
                    decoration: const InputDecoration(
                      labelText: 'Recipe title',
                      hintText: 'Example: Paneer reels recipe',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  if (sourceType == 'url') ...[
                    const SizedBox(height: 12),
                    TextField(
                      controller: urlController,
                      keyboardType: TextInputType.url,
                      decoration: const InputDecoration(
                        labelText: 'Recipe link',
                        hintText: 'https://...',
                        border: OutlineInputBorder(),
                      ),
                    ),
                  ],
                  const SizedBox(height: 12),
                  TextField(
                    controller: notesController,
                    maxLines: 3,
                    decoration: const InputDecoration(
                      labelText: 'Notes',
                      hintText:
                          'Example: make lighter, no onion-garlic, Friday dinner idea.',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 16),
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton(
                      onPressed: () {
                        final hasAnyInput =
                            titleController.text.trim().isNotEmpty ||
                            urlController.text.trim().isNotEmpty ||
                            notesController.text.trim().isNotEmpty;
                        if (!hasAnyInput) {
                          return;
                        }
                        Navigator.of(context).pop(true);
                      },
                      child: const Text('Save draft'),
                    ),
                  ),
                ],
              ),
            );
          },
        );
      },
    );

    if (saved != true || !context.mounted) {
      return;
    }

    final sourceUrl = urlController.text.trim();
    final uri = Uri.tryParse(sourceUrl);
    final titleSegments =
        uri?.pathSegments
            .where((segment) => segment.trim().isNotEmpty)
            .toList(growable: false) ??
        const <String>[];
    final derivedTitle =
        titleSegments.isEmpty
            ? ''
            : titleSegments.last
                  .replaceAll(RegExp(r'[-_]+'), ' ')
                  .trim()
                  .split(' ')
                  .where((segment) => segment.isNotEmpty)
                  .map(
                    (segment) =>
                        '${segment[0].toUpperCase()}${segment.substring(1)}',
                  )
                  .join(' ');
    final now = DateTime.now().millisecondsSinceEpoch;
    final resolvedTitle =
        titleController.text.trim().isNotEmpty
            ? titleController.text.trim()
            : (derivedTitle.isNotEmpty ? derivedTitle : 'Saved recipe');

    final recipe = SavedRecipe(
      id: 'saved_$now',
      title: resolvedTitle,
      sourceType: sourceType,
      sourceUrl: sourceUrl.isEmpty ? null : sourceUrl,
      notes: notesController.text.trim().isEmpty
          ? null
          : notesController.text.trim(),
      createdAt: now,
      updatedAt: now,
      parseStatus: 'draft',
    );

    final appState = context.read<AppState>();
    final analytics = context.read<AnalyticsService>();
    final messenger = ScaffoldMessenger.of(context);

    await appState.addSavedRecipe(recipe);
    if (!context.mounted) return;
    await analytics.logEvent(
      'saved_recipe_added',
      parameters: {
        'source_type': sourceType,
        'has_url': recipe.sourceUrl != null,
      },
    );
    messenger.showSnackBar(
      const SnackBar(content: Text('Saved recipe added to inbox.')),
    );
  }

  Future<void> _parseSavedRecipe(
    BuildContext context,
    SavedRecipe recipe,
  ) async {
    final appState = context.read<AppState>();
    final gemini = context.read<GeminiService>();
    final analytics = context.read<AnalyticsService>();
    final messenger = ScaffoldMessenger.of(context);
    final profile = appState.profile;
    if (profile == null) {
      messenger.showSnackBar(
        const SnackBar(
          content: Text('Finish setup first so saved recipes can be checked safely.'),
        ),
      );
      return;
    }

    messenger.showSnackBar(
      SnackBar(content: Text('Parsing ${recipe.title}...')),
    );

    final parsed = await gemini.parseSavedRecipe(
      recipe,
      profile,
    );
    await appState.updateSavedRecipe(parsed);
    if (!context.mounted) return;
    await analytics.logEvent(
      'saved_recipe_parsed',
      parameters: {
        'success': parsed.parsedDish != null,
        'source_type': recipe.sourceType,
      },
    );
    messenger.showSnackBar(
      SnackBar(
        content: Text(
          parsed.parsedDish != null
              ? '${parsed.title} is ready to add to your menu.'
              : (parsed.parseError ?? 'Could not structure this recipe yet.'),
        ),
      ),
    );
  }

  Future<void> _useSavedRecipeInMenu(
    BuildContext context,
    SavedRecipe recipe,
  ) async {
    final dish = recipe.parsedDish;
    if (dish == null) {
      return;
    }
    final appState = context.read<AppState>();
    final analytics = context.read<AnalyticsService>();
    final messenger = ScaffoldMessenger.of(context);

    await appState.addApprovedDish(dish);
    if (!context.mounted) return;
    await analytics.logEvent(
      'saved_recipe_planned',
      parameters: {
        'recipe_id': recipe.id,
        'dish_id': dish.id,
      },
    );
    messenger.showSnackBar(
      SnackBar(content: Text('${dish.localName} added to your current menu.')),
    );
  }

  Widget _buildMealRow(
    BuildContext context, {
    required int dayIndex,
    required bool isLunch,
    required String label,
    required Dish? dish,
    required VoidCallback onPick,
    VoidCallback? onCalendar,
    VoidCallback? onDefrost,
  }) {
    return DragTarget<DragMealData>(
      onWillAcceptWithDetails: (details) =>
          details.data.dayIndex != dayIndex || details.data.isLunch != isLunch,
      onAcceptWithDetails: (details) {
        final source = details.data;
        _handleDrop(context, source, dayIndex, isLunch);
      },
      builder: (context, candidateData, rejectedData) {
        final isHovering = candidateData.isNotEmpty;

        return Container(
          decoration: BoxDecoration(
            color: isHovering ? Colors.blue.withValues(alpha: 0.1) : null,
            borderRadius: BorderRadius.circular(8),
          ),
          child: ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(label),
            subtitle: Text(dish?.localName ?? 'Tap to add'),
            leading: dish == null
                ? const Icon(Icons.add_circle_outline)
                : LongPressDraggable<DragMealData>(
                    data: DragMealData(
                      dayIndex: dayIndex,
                      isLunch: isLunch,
                      dish: dish,
                    ),
                    feedback: Material(
                      elevation: 4,
                      borderRadius: BorderRadius.circular(24),
                      child: _buildDishAvatar(context, dish, radius: 24),
                    ),
                    childWhenDragging: Opacity(
                      opacity: 0.5,
                      child: _buildDishAvatar(context, dish),
                    ),
                    child: _buildDishAvatar(context, dish),
                  ),
            trailing: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (onDefrost != null)
                  IconButton(
                    icon: const Icon(Icons.ac_unit),
                    onPressed: onDefrost,
                  ),
                if (onCalendar != null)
                  IconButton(
                    icon: const Icon(Icons.calendar_month_outlined),
                    onPressed: onCalendar,
                  ),
                IconButton(
                  icon: const Icon(Icons.swap_horiz),
                  onPressed: onPick,
                ),
              ],
            ),
            onTap: onPick,
          ),
        );
      },
    );
  }

  void _handleDrop(
    BuildContext context,
    DragMealData source,
    int targetDayIndex,
    bool targetIsLunch,
  ) {
    final appState = context.read<AppState>();
    final newPlan = List<DayPlan>.from(appState.mealPlan);

    final sourceDay = newPlan[source.dayIndex];
    final targetDay = newPlan[targetDayIndex];

    // Get current values
    final sourceDish = source.dish;
    final targetDish = targetIsLunch ? targetDay.lunch : targetDay.dinner;

    // Update target
    newPlan[targetDayIndex] = DayPlan(
      day: targetDay.day,
      lunch: targetIsLunch ? sourceDish : targetDay.lunch,
      dinner: targetIsLunch ? targetDay.dinner : sourceDish,
      isLocked: targetDay.isLocked,
    );

    // Update source (swap or move)
    newPlan[source.dayIndex] = DayPlan(
      day: sourceDay.day,
      lunch: source.isLunch ? targetDish : sourceDay.lunch,
      dinner: source.isLunch ? sourceDay.dinner : targetDish,
      isLocked: sourceDay.isLocked,
    );

    appState.setMealPlan(newPlan);
    HapticFeedback.lightImpact();
  }

  Future<void> _selectDish(
    BuildContext context,
    int dayIndex, {
    required bool isLunch,
  }) async {
    final appState = context.read<AppState>();
    var dishes = _plannerCandidates(
      appState,
      mealType: isLunch ? DishType.lunch : DishType.dinner,
    );
    if (dishes.isEmpty) {
      dishes = _plannerCandidates(appState);
    }
    if (dishes.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Generate a menu first to start planning.'),
        ),
      );
      return;
    }

    await showModalBottomSheet(
      context: context,
      builder: (context) => ListView.builder(
        itemCount: dishes.length,
        itemBuilder: (context, index) {
          final dish = dishes[index];
          return ListTile(
            leading: _buildDishAvatar(context, dish),
            title: Text(dish.localName),
            subtitle: Text(dish.cuisine),
            onTap: () {
              final current = appState.mealPlan[dayIndex];
              final updated = DayPlan(
                day: current.day,
                lunch: isLunch ? dish : current.lunch,
                dinner: isLunch ? current.dinner : dish,
                isLocked: current.isLocked,
              );
              appState.updateDayPlan(dayIndex, updated);
              context.read<AnalyticsService>().logEvent(
                'plan_select_dish',
                parameters: {
                  'day_index': dayIndex,
                  'meal_type': isLunch ? 'lunch' : 'dinner',
                  'dish_id': dish.id,
                },
              );
              HapticFeedback.selectionClick();
              Navigator.pop(context);
            },
          );
        },
      ),
    );
  }

  Future<void> _addToCalendar(
    BuildContext context,
    int dayIndex,
    String mealLabel,
    Dish dish,
    TimeOfDay time,
  ) async {
    final analytics = context.read<AnalyticsService>();
    final date = _dateForIndex(dayIndex);
    final start = DateTime(
      date.year,
      date.month,
      date.day,
      time.hour,
      time.minute,
    );
    await CalendarService.addMealEvent(
      title: '$mealLabel: ${dish.localName}',
      start: start,
      description: dish.description,
    );
    analytics.logEvent(
      'plan_add_calendar',
      parameters: {
        'day_index': dayIndex,
        'meal_type': mealLabel.toLowerCase(),
        'dish_id': dish.id,
      },
    );
    HapticFeedback.lightImpact();
  }

  Future<void> _addDefrostReminder(
    BuildContext context,
    int dayIndex,
    String mealLabel,
    Dish dish,
    TimeOfDay time,
    int leadHours,
  ) async {
    final analytics = context.read<AnalyticsService>();
    final notifications = context.read<NotificationService>();
    final date = _dateForIndex(dayIndex);
    final mealTime = DateTime(
      date.year,
      date.month,
      date.day,
      time.hour,
      time.minute,
    );
    final defrostTime = mealTime.subtract(Duration(hours: leadHours));
    final id = 20000 + (dayIndex * 10) + (mealLabel == 'Lunch' ? 1 : 2);
    await notifications.scheduleDefrostReminder(
      id: id,
      mealTime: defrostTime,
      title: 'Defrost reminder',
      body: '$mealLabel: ${dish.localName}',
    );
    analytics.logEvent(
      'plan_defrost_reminder',
      parameters: {
        'day_index': dayIndex,
        'meal_type': mealLabel.toLowerCase(),
        'dish_id': dish.id,
        'lead_hours': leadHours,
      },
    );
    HapticFeedback.lightImpact();
  }

  DateTime _dateForIndex(int index) {
    final now = DateTime.now();
    final startOfWeek = now.subtract(Duration(days: now.weekday - 1));
    var date = startOfWeek.add(Duration(days: index));
    final today = DateTime(now.year, now.month, now.day);
    if (date.isBefore(today)) {
      date = date.add(const Duration(days: 7));
    }
    return date;
  }

  int _todayIndexForPlan(int length) {
    if (length <= 0) return 0;
    return (DateTime.now().weekday - 1) % length;
  }

  List<String> _mealSummary(DayPlan? dayPlan) {
    if (dayPlan == null) return const <String>[];
    return <String>[
      if (dayPlan.lunch != null) 'Lunch: ${dayPlan.lunch!.localName}',
      if (dayPlan.dinner != null) 'Dinner: ${dayPlan.dinner!.localName}',
    ];
  }

  Future<_CookBriefComposerResult?> _showCookBriefComposer(
    BuildContext context,
  ) {
    final notesController = TextEditingController();
    var selectedLanguage = 'Hindi';

    return showModalBottomSheet<_CookBriefComposerResult>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (context) {
        return StatefulBuilder(
          builder: (context, setModalState) {
            return Padding(
              padding: EdgeInsets.only(
                left: 20,
                right: 20,
                top: 8,
                bottom: MediaQuery.of(context).viewInsets.bottom + 20,
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Cook brief setup',
                    style: Theme.of(context).textTheme.titleLarge,
                  ),
                  const SizedBox(height: 6),
                  Text(
                    'Choose the language and add any kitchen-specific modifications before sharing.',
                    style: Theme.of(context).textTheme.bodyMedium,
                  ),
                  const SizedBox(height: 16),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: ['Hindi', 'English', 'Marathi'].map((language) {
                      final isSelected = selectedLanguage == language;
                      return ChoiceChip(
                        label: Text(language),
                        selected: isSelected,
                        onSelected: (_) => setModalState(
                          () => selectedLanguage = language,
                        ),
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: 16),
                  TextField(
                    controller: notesController,
                    maxLines: 3,
                    decoration: const InputDecoration(
                      labelText: 'Optional cook note',
                      hintText:
                          'Example: less oil, no onion-garlic, make extra rotis.',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 16),
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton(
                      onPressed: () {
                        Navigator.of(context).pop(
                          _CookBriefComposerResult(
                            language: selectedLanguage,
                            notes: notesController.text.trim(),
                          ),
                        );
                      },
                      child: const Text('Create brief'),
                    ),
                  ),
                ],
              ),
            );
          },
        );
      },
    );
  }

  String _cookBriefTitle(String language) {
    switch (language) {
      case 'English':
        return "Today's Menu:";
      case 'Marathi':
        return 'Aajcha Menu:';
      default:
        return 'Aaj ka Menu:';
    }
  }

  String _cookBriefNotesHeading(String language) {
    switch (language) {
      case 'English':
        return "Today's changes:";
      case 'Marathi':
        return 'Aajche badal:';
      default:
        return 'Aaj ke changes:';
    }
  }

  String _buildFallbackCookBrief(
    DayPlan dayPlan, {
    required String language,
    required String notes,
  }) {
    final lines = <String>[
      _cookBriefTitle(language),
      if (dayPlan.lunch != null) 'Lunch: ${dayPlan.lunch!.localName}',
      if (dayPlan.dinner != null) 'Dinner: ${dayPlan.dinner!.localName}',
    ];

    if (notes.trim().isNotEmpty) {
      lines
        ..add('')
        ..add(_cookBriefNotesHeading(language))
        ..addAll(
          notes
              .split('\n')
              .map((line) => line.trim())
              .where((line) => line.isNotEmpty)
              .map((line) => '- $line'),
        );
    }

    lines
      ..add('')
      ..add(
        language == 'English'
            ? 'Important: follow the dietary and safety rules in the profile.'
            : language == 'Marathi'
            ? 'Mahatvache: profile madhil dietary ani safety rules follow kara.'
            : 'Zaroori Baat: profile ke dietary aur safety rules follow karna.',
      );

    return lines.join('\n');
  }

  Future<void> _showCookBriefPreview(
    BuildContext context, {
    required String language,
    required String brief,
  }) async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (context) {
        return Padding(
          padding: EdgeInsets.only(
            left: 20,
            right: 20,
            top: 8,
            bottom: MediaQuery.of(context).viewInsets.bottom + 20,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Cook brief preview',
                style: Theme.of(context).textTheme.titleLarge,
              ),
              const SizedBox(height: 6),
              Text(
                'Language: $language',
                style: Theme.of(context).textTheme.bodySmall,
              ),
              const SizedBox(height: 16),
              Container(
                width: double.infinity,
                constraints: const BoxConstraints(maxHeight: 320),
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: Theme.of(context).colorScheme.surfaceContainerHighest,
                  borderRadius: BorderRadius.circular(16),
                ),
                child: SingleChildScrollView(child: Text(brief)),
              ),
              const SizedBox(height: 16),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: () async {
                        await Clipboard.setData(ClipboardData(text: brief));
                        if (context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            const SnackBar(
                              content: Text('Cook brief copied.'),
                            ),
                          );
                        }
                      },
                      icon: const Icon(Icons.copy_outlined),
                      label: const Text('Copy'),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: FilledButton.icon(
                      onPressed: () async {
                        await SharePlus.instance.share(
                          ShareParams(text: brief),
                        );
                      },
                      icon: const Icon(Icons.share_outlined),
                      label: const Text('Share / WhatsApp'),
                    ),
                  ),
                ],
              ),
            ],
          ),
        );
      },
    );
  }

  Future<void> _shareCookBrief(BuildContext context, DayPlan? dayPlan) async {
    if (dayPlan == null || (dayPlan.lunch == null && dayPlan.dinner == null)) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Plan today first to send a cook brief.')),
      );
      return;
    }

    final selection = await _showCookBriefComposer(context);
    if (selection == null) {
      return;
    }
    if (!context.mounted) return;

    final appState = context.read<AppState>();
    final profile = appState.profile;
    final analytics = context.read<AnalyticsService>();
    final gemini = context.read<GeminiService>();

    analytics.logEvent(
      'plan_share_cook_brief',
      parameters: {
        'scope': 'today',
        'day': dayPlan.day,
        'language': selection.language,
        'has_custom_notes': selection.notes.isNotEmpty,
      },
    );

    final brief =
        profile == null
            ? _buildFallbackCookBrief(
                dayPlan,
                language: selection.language,
                notes: selection.notes,
              )
            : await gemini.generateCookInstructions(
                    [dayPlan],
                    profile,
                    language: selection.language,
                    cookNotes: selection.notes,
                  ) ??
                _buildFallbackCookBrief(
                  dayPlan,
                  language: selection.language,
                  notes: selection.notes,
                );

    if (!context.mounted) return;
    await _showCookBriefPreview(
      context,
      language: selection.language,
      brief: brief,
    );
  }

  Future<void> _autoFillPlan(BuildContext context) async {
    final appState = context.read<AppState>();
    final preferred = _candidatePool(approvedDishes);
    final fallback = _plannerCandidates(appState)
        .where(
          (dish) =>
              !preferred.any((current) => _dishKey(current) == _dishKey(dish)),
        )
        .toList(growable: false);

    if (preferred.isEmpty && fallback.isEmpty) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Generate a menu first!')));
      return;
    }

    final changed = await appState.autoFillMealPlan(
      preferredDishes: preferred,
      fallbackDishes: fallback,
    );
    if (!context.mounted) return;
    HapticFeedback.mediumImpact();
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          changed
              ? 'Plan auto-filled from your current menu.'
              : 'Your plan is already filled.',
        ),
      ),
    );
  }

  void _clearPlan(BuildContext context) {
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Clear Plan?'),
        content: const Text(
          'This will remove all dishes from your weekly plan.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('CANCEL'),
          ),
          TextButton(
            onPressed: () {
              final appState = context.read<AppState>();
              final cleared = appState.mealPlan
                  .map(
                    (day) => DayPlan(day: day.day, lunch: null, dinner: null),
                  )
                  .toList();
              appState.setMealPlan(cleared);
              Navigator.pop(context);
              HapticFeedback.heavyImpact();
            },
            child: const Text('CLEAR', style: TextStyle(color: Colors.red)),
          ),
        ],
      ),
    );
  }

  List<Dish> _plannerCandidates(AppState appState, {DishType? mealType}) {
    final exactMatches = _candidatePool(<Dish>[
      ...approvedDishes,
      ...appState.cachedDishes,
    ], mealType: mealType);
    if (exactMatches.isNotEmpty || mealType == null) {
      return exactMatches;
    }
    return _candidatePool(<Dish>[...approvedDishes, ...appState.cachedDishes]);
  }

  List<Dish> _candidatePool(Iterable<Dish> dishes, {DishType? mealType}) {
    final unique = <Dish>[];
    final seen = <String>{};
    for (final dish in dishes) {
      if (dish.type == DishType.breakfast || dish.type == DishType.snack) {
        continue;
      }
      if (mealType != null && dish.type != mealType) {
        continue;
      }
      final key = _dishKey(dish);
      if (key.isEmpty || !seen.add(key)) continue;
      unique.add(dish);
    }
    return unique;
  }

  String _dishKey(Dish dish) {
    final local = dish.localName.trim().toLowerCase();
    if (local.isNotEmpty) return local;
    return dish.name.trim().toLowerCase();
  }

  Widget _buildDishAvatar(
    BuildContext context,
    Dish dish, {
    double radius = 20,
  }) {
    if (!dish.hasPlaceholderImage) {
      return CircleAvatar(
        radius: radius,
        backgroundImage: NetworkImage(dish.image),
      );
    }

    final theme = Theme.of(context);
    return CircleAvatar(
      radius: radius,
      backgroundColor: theme.colorScheme.primaryContainer.withValues(
        alpha: 0.95,
      ),
      child: Icon(
        _dishIcon(dish.type),
        size: radius,
        color: theme.colorScheme.onPrimaryContainer,
      ),
    );
  }

  IconData _dishIcon(DishType type) {
    switch (type) {
      case DishType.breakfast:
        return Icons.breakfast_dining;
      case DishType.lunch:
        return Icons.lunch_dining;
      case DishType.dinner:
        return Icons.dinner_dining;
      case DishType.snack:
        return Icons.local_cafe_outlined;
    }
  }
}

