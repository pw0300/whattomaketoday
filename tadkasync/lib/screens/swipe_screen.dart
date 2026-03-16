import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../models/models.dart';
import '../services/services.dart';
import '../state/app_state.dart';
import 'dish_card.dart';
import '../widgets/dish_generation_loader.dart';
import '../widgets/swipe_tutorial_overlay.dart';
import '../widgets/dish_detail_modal.dart';

class SwipeScreen extends StatefulWidget {
  final UserProfile userProfile;
  final Function(Dish) onDishLiked;

  const SwipeScreen({
    super.key,
    required this.userProfile,
    required this.onDishLiked,
  });

  @override
  State<SwipeScreen> createState() => _SwipeScreenState();
}

class _SwipeScreenState extends State<SwipeScreen> {
  // ... existing state variables

  void _showDishDetail(Dish dish) {
    final appState = context.read<AppState>();
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (context) => DishDetailModal(
        dish: dish,
        onSave: (updatedDish) {
          if (!mounted) return;
          setState(() {
            _dishes = _dishes
                .map(
                  (current) =>
                      current.id == updatedDish.id ? updatedDish : current,
                )
                .toList(growable: false);
            _reasonTagCache.remove(updatedDish.id);
          });

          final mergedCache = appState.cachedDishes
              .map(
                (current) =>
                    current.id == updatedDish.id ? updatedDish : current,
              )
              .toList(growable: true);
          if (!mergedCache.any((current) => current.id == updatedDish.id)) {
            mergedCache.add(updatedDish);
          }
          unawaited(appState.cacheDishes(mergedCache));
        },
      ),
    );
  }

  List<Dish> _dishes = [];
  bool _isLoading = true;
  bool _loadingInFlight = false;
  bool _isBackgroundRefreshing = false;
  bool _showTutorial = false;
  static const int _prefetchThreshold = 1;
  final Map<String, List<String>> _reasonTagCache = <String, List<String>>{};
  bool _firstDeckReadyMarked = false;
  bool _firstDeckPaintMarked = false;
  String? _lastShownDishId;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      unawaited(_loadDishes());
    });
    _checkTutorialSeen();
  }

  @override
  void dispose() {
    PerfProfiler.instance.markPhase(
      'swipe_screen_dispose',
      extras: {'remaining_dishes': _dishes.length},
    );
    super.dispose();
  }

  Future<void> _checkTutorialSeen() async {
    final prefs = await SharedPreferences.getInstance();
    final seen = prefs.getBool('swipe_tutorial_seen') ?? false;
    if (!seen && mounted) {
      setState(() => _showTutorial = true);
    }
  }

  Future<void> _dismissTutorial() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool('swipe_tutorial_seen', true);
    if (mounted) {
      setState(() => _showTutorial = false);
    }
  }

  void _markDeckReadyIfNeeded({required bool fromCache}) {
    if (_firstDeckReadyMarked || _dishes.isEmpty) return;
    _firstDeckReadyMarked = true;
    PerfProfiler.instance.markPhase(
      'swipe_deck_ready',
      extras: {
        'dish_count': _dishes.length,
        'source': fromCache ? 'cache' : 'network',
      },
    );
  }

  void _markFirstDeckPaintIfNeeded() {
    if (_firstDeckPaintMarked || _dishes.isEmpty) return;
    _firstDeckPaintMarked = true;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      PerfProfiler.instance.markPhase(
        'swipe_deck_first_paint',
        extras: {'dish_count': _dishes.length},
      );
    });
  }

  void _markShownDishIfNeeded(Dish? dish, {required String shownVia}) {
    if (dish == null) return;
    if (_lastShownDishId == dish.id) return;
    _lastShownDishId = dish.id;
    unawaited(
      RecommendationTraceService.instance.recordOutcomeForDish(
        dish,
        'shown',
        extras: <String, Object?>{'shownVia': shownVia},
      ),
    );
  }

  Future<void> _loadDishes({bool background = false}) async {
    if (_loadingInFlight) return;
    _loadingInFlight = true;
    final loadStopwatch = Stopwatch()..start();
    PerfProfiler.instance.markPhase(
      'swipe_load_start',
      extras: {'background': background, 'current_dishes': _dishes.length},
    );
    if (background && _dishes.isNotEmpty && mounted) {
      setState(() => _isBackgroundRefreshing = true);
    }

    final gemini = context.read<GeminiService>();
    final appState = context.read<AppState>();
    final hadCachedBeforeLoad = appState.cachedDishes.isNotEmpty;
    final hadPlannedMealsBeforeLoad = appState.hasPlannedMeals;
    // Collect names of dishes already in the meal plan to exclude from recommendations
    final seenNames = <String>{};
    for (final day in appState.mealPlan) {
      if (day.lunch != null) seenNames.add(day.lunch!.name);
      if (day.lunch != null) seenNames.add(day.lunch!.localName);
      if (day.dinner != null) seenNames.add(day.dinner!.name);
      if (day.dinner != null) seenNames.add(day.dinner!.localName);
    }
    final cached = _filterExcludedDishes(appState.cachedDishes, seenNames);
    if (cached.isNotEmpty && mounted) {
      setState(() {
        if (_dishes.isEmpty) {
          _dishes = cached;
        }
        _isLoading = false;
      });
      _markDeckReadyIfNeeded(fromCache: true);
      _markFirstDeckPaintIfNeeded();
      _markShownDishIfNeeded(cached.first, shownVia: 'cached_seed');
      PerfProfiler.instance.markPhase(
        'swipe_cached_seeded',
        extras: {'dish_count': cached.length},
      );
    }

    try {
      final fetched = await gemini.generateNewDishes(
        5,
        widget.userProfile,
        exclude: seenNames.toList(),
      );
      final newDishes = _filterExcludedDishes(fetched, seenNames);
      if (newDishes.isNotEmpty) {
        unawaited(appState.cacheDishes(newDishes));
      }
      final fallback = cached;
      final dishesToShow = newDishes.isNotEmpty ? newDishes : fallback;
      final shouldSeedInitialPlan =
          !background &&
          !hadCachedBeforeLoad &&
          !hadPlannedMealsBeforeLoad &&
          dishesToShow.isNotEmpty;
      if (mounted) {
        final resolvedDishes = background && _dishes.isNotEmpty
            ? _mergeDishLists(_dishes, dishesToShow)
            : dishesToShow;
        setState(() {
          _dishes = resolvedDishes;
          _isLoading = false;
          _isBackgroundRefreshing = false;
        });
        _markDeckReadyIfNeeded(fromCache: newDishes.isEmpty);
        _markFirstDeckPaintIfNeeded();
        _markShownDishIfNeeded(
          resolvedDishes.isNotEmpty ? resolvedDishes.first : null,
          shownVia: background ? 'background_refresh' : 'load_complete',
        );
        PerfProfiler.instance.markPhase(
          'swipe_load_complete',
          extras: {
            'background': background,
            'dish_count': _dishes.length,
            'new_dishes': newDishes.length,
            'elapsed_ms': loadStopwatch.elapsedMilliseconds,
          },
        );
        context.read<AnalyticsService>().logGenerated(dishesToShow.length);
      }
      if (shouldSeedInitialPlan) {
        unawaited(
          appState.seedMealPlanFromDishes(
            dishesToShow,
            refreshWidgets: false,
            notify: false,
          ),
        );
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          _isLoading = false;
          _isBackgroundRefreshing = false;
        });
      }
      PerfProfiler.instance.markPhase(
        'swipe_load_failed',
        extras: {
          'background': background,
          'elapsed_ms': loadStopwatch.elapsedMilliseconds,
        },
      );
    } finally {
      _loadingInFlight = false;
    }
  }

  void _onSwipe(bool liked) {
    if (_dishes.isEmpty) return;

    final dish = _dishes.first;
    final analytics = context.read<AnalyticsService>();
    final remainingDishes = _dishes.skip(1).toList(growable: true);

    setState(() {
      _dishes = remainingDishes;
    });
    PerfProfiler.instance.markPhase(
      'swipe_action',
      extras: {'liked': liked, 'remaining_dishes': _dishes.length},
    );

    if (liked) {
      widget.onDishLiked(dish);
      analytics.logSwipe(dish.id, 'right');
      unawaited(
        RecommendationTraceService.instance.recordOutcomeForDish(
          dish,
          'liked',
          extras: const <String, Object?>{'surface': 'swipe_screen'},
        ),
      );
    } else {
      analytics.logSwipe(dish.id, 'left');
      unawaited(_showRejectedUndo(dish));
    }
    if (remainingDishes.isEmpty) {
      _lastShownDishId = null;
    } else {
      _markShownDishIfNeeded(remainingDishes.first, shownVia: 'post_swipe');
    }
    HapticFeedback.selectionClick();
    if (_dishes.length <= _prefetchThreshold && !_loadingInFlight) {
      unawaited(_loadDishes(background: true));
    }

    if (_dishes.isEmpty) {
      setState(() => _isLoading = true);
      unawaited(_loadDishes());
    }
  }

  Future<void> _showRejectedUndo(Dish dish) async {
    final messenger = ScaffoldMessenger.of(context);
    messenger.removeCurrentSnackBar();
    final controller = messenger.showSnackBar(
      SnackBar(
        content: Text('Skipped ${dish.localName}'),
        duration: const Duration(seconds: 4),
        action: SnackBarAction(
          label: 'UNDO',
          onPressed: () {
            if (!mounted) return;
            setState(() {
              if (_dishes.any((current) => current.id == dish.id)) {
                return;
              }
              _dishes = [dish, ..._dishes];
              _isLoading = false;
            });
            _markShownDishIfNeeded(dish, shownVia: 'undo_restore');
            context.read<AnalyticsService>().logEvent('swipe_reject_undo');
          },
        ),
      ),
    );

    final reason = await controller.closed;
    if (reason == SnackBarClosedReason.action || !mounted) {
      return;
    }

    await context.read<AppState>().applyRecommendationOutcome(
      dish,
      'disliked',
      notify: false,
    );
    await RecommendationTraceService.instance.recordOutcomeForDish(
      dish,
      'disliked',
      extras: const <String, Object?>{'surface': 'swipe_screen'},
    );
  }

  String _normalizeDishName(String value) {
    return value.trim().toLowerCase();
  }

  List<Dish> _filterExcludedDishes(
    List<Dish> dishes,
    Set<String> excludeNames,
  ) {
    if (excludeNames.isEmpty) return dishes;
    final blocked = excludeNames
        .map(_normalizeDishName)
        .where((name) => name.isNotEmpty)
        .toSet();
    if (blocked.isEmpty) return dishes;
    return dishes
        .where((dish) {
          final english = _normalizeDishName(dish.name);
          final local = _normalizeDishName(dish.localName);
          return !blocked.contains(english) && !blocked.contains(local);
        })
        .toList(growable: false);
  }

  List<Dish> _mergeDishLists(List<Dish> current, List<Dish> incoming) {
    if (incoming.isEmpty) return current;
    final merged = <Dish>[...current];
    final seenNames = <String>{};
    for (final dish in merged) {
      seenNames.add(_normalizeDishName(dish.name));
      seenNames.add(_normalizeDishName(dish.localName));
    }
    for (final dish in incoming) {
      final english = _normalizeDishName(dish.name);
      final local = _normalizeDishName(dish.localName);
      if (seenNames.contains(english) || seenNames.contains(local)) continue;
      seenNames.add(english);
      seenNames.add(local);
      merged.add(dish);
    }
    return merged;
  }

  List<String> _buildWhyTags(Dish dish) {
    final cached = _reasonTagCache[dish.id];
    if (cached != null) return cached;

    final reasons = <String>[];
    final profile = widget.userProfile;
    final combinedTags = <String>[
      ...dish.tags,
      ...(dish.healthTags ?? const <String>[]),
    ].map((tag) => tag.trim().toLowerCase()).toList(growable: false);

    final preference = profile.dietaryPreference.trim();
    if (preference.isNotEmpty && preference.toLowerCase() != 'any') {
      final target = preference.toLowerCase();
      if (combinedTags.any((tag) => tag.contains(target))) {
        reasons.add('$preference fit');
      }
    }

    if (profile.cuisines.any(
      (cuisine) => cuisine.toLowerCase() == dish.cuisine.toLowerCase(),
    )) {
      reasons.add('${dish.cuisine} pick');
    }

    if ((dish.healthTags ?? const <String>[]).isNotEmpty) {
      reasons.add(dish.healthTags!.first);
    }

    final primary = dish.primaryIngredient?.trim();
    if (primary != null && primary.isNotEmpty) {
      reasons.add('Uses $primary');
    }

    if (dish.prepTime != null && dish.prepTime! > 0 && dish.prepTime! <= 30) {
      reasons.add('Quick ${dish.prepTime} min');
    }

    if (reasons.isEmpty) {
      reasons.add('Based on your profile');
    }
    final resolved = reasons.take(2).toList(growable: false);
    if (_reasonTagCache.length > 120) {
      _reasonTagCache.remove(_reasonTagCache.keys.first);
    }
    _reasonTagCache[dish.id] = resolved;
    return resolved;
  }

  @override
  Widget build(BuildContext context) {
    final screenSize = MediaQuery.sizeOf(context);
    final compactLayout = screenSize.height < 720 || screenSize.width < 360;

    return Scaffold(
      body: Stack(
        children: [
          SafeArea(
            child: Column(
              children: [
                // Custom Header
                Padding(
                  padding: EdgeInsets.all(compactLayout ? 16.0 : 20.0),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              "Hello, ${widget.userProfile.name}",
                              style: Theme.of(context).textTheme.bodyLarge,
                            ),
                            Text(
                              "What to make today?",
                              style: Theme.of(context).textTheme.displaySmall
                                  ?.copyWith(
                                    fontWeight: FontWeight.w900,
                                    color: Theme.of(context).primaryColor,
                                  ),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ],
                        ),
                      ),
                      // Credits Badge
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 6,
                        ),
                        decoration: BoxDecoration(
                          color: Theme.of(context).colorScheme.surface,
                          borderRadius: BorderRadius.circular(20),
                          border: Border.all(
                            color: Theme.of(
                              context,
                            ).primaryColor.withValues(alpha: 0.3),
                          ),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(
                              Icons.token,
                              size: 16,
                              color: Theme.of(context).primaryColor,
                            ),
                            const SizedBox(width: 4),
                            Text(
                              "${widget.userProfile.credits}",
                              style: const TextStyle(
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),

                // Main Content
                Expanded(
                  child: _isLoading
                      ? const SizedBox.shrink()
                      : _dishes.isEmpty
                      ? Center(
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              const Icon(
                                Icons.check_circle_outline,
                                size: 80,
                                color: Colors.green,
                              ),
                              const SizedBox(height: 20),
                              Text(
                                "You're all caught up!",
                                style: Theme.of(context).textTheme.titleLarge,
                              ),
                              const SizedBox(height: 20),
                              ElevatedButton.icon(
                                onPressed: () {
                                  setState(() => _isLoading = true);
                                  unawaited(_loadDishes());
                                },
                                icon: const Icon(Icons.refresh),
                                label: const Text('Refresh'),
                              ),
                            ],
                          ),
                        )
                      : Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 16.0),
                          child: Stack(
                            children: [
                              // Top Card
                              RepaintBoundary(
                                child: Dismissible(
                                  key: ValueKey(_dishes[0].id),
                                  resizeDuration: null,
                                  movementDuration: const Duration(
                                    milliseconds: 220,
                                  ),
                                  onDismissed: (direction) {
                                    _onSwipe(
                                      direction == DismissDirection.startToEnd,
                                    ); // Right swipe is Like
                                  },
                                  background: Container(
                                    decoration: BoxDecoration(
                                      color: Colors.green.withValues(
                                        alpha: 0.2,
                                      ),
                                      borderRadius: BorderRadius.circular(32),
                                      border: Border.all(
                                        color: Colors.green.withValues(
                                          alpha: 0.5,
                                        ),
                                        width: 2,
                                      ),
                                    ),
                                    alignment: Alignment.centerLeft,
                                    padding: const EdgeInsets.only(left: 32),
                                    child: const Icon(
                                      Icons.favorite,
                                      color: Colors.green,
                                      size: 50,
                                    ),
                                  ),
                                  secondaryBackground: Container(
                                    decoration: BoxDecoration(
                                      color: Colors.red.withValues(alpha: 0.2),
                                      borderRadius: BorderRadius.circular(32),
                                      border: Border.all(
                                        color: Colors.red.withValues(
                                          alpha: 0.5,
                                        ),
                                        width: 2,
                                      ),
                                    ),
                                    alignment: Alignment.centerRight,
                                    padding: const EdgeInsets.only(right: 32),
                                    child: const Icon(
                                      Icons.close,
                                      color: Colors.red,
                                      size: 50,
                                    ),
                                  ),
                                  child: DishCard(
                                    dish: _dishes[0],
                                    reasonTags: _buildWhyTags(_dishes[0]),
                                    onInfoPressed: () =>
                                        _showDishDetail(_dishes[0]),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                ),

                // Action Buttons
                if (!_isLoading && _dishes.isNotEmpty)
                  Padding(
                    padding: EdgeInsets.all(compactLayout ? 16.0 : 24.0),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                      children: [
                        _buildActionButton(
                          context,
                          Icons.close,
                          Colors.red,
                          () => _onSwipe(false),
                          compactLayout: compactLayout,
                        ),
                        // Small 'Super Like' or 'Info' middle button could go here
                        _buildActionButton(
                          context,
                          Icons.favorite,
                          Colors.green,
                          () => _onSwipe(true),
                          compactLayout: compactLayout,
                        ),
                      ],
                    ),
                  ),
                SizedBox(height: compactLayout ? 4 : 10),
              ],
            ),
          ),
          // Lightweight top progress while refreshing in background.
          if (_isBackgroundRefreshing && _dishes.isNotEmpty)
            const SafeArea(
              child: Align(
                alignment: Alignment.topCenter,
                child: LinearProgressIndicator(minHeight: 2),
              ),
            ),

          // Full-screen Loading Overlay
          if (_isLoading && _dishes.isEmpty)
            Positioned.fill(
              child: Container(
                color: Theme.of(context).scaffoldBackgroundColor,
                child: const DishGenerationLoader(),
              ),
            ),

          // Tutorial Overlay (shown on first launch)
          if (_showTutorial && !_isLoading && _dishes.isNotEmpty)
            SwipeTutorialOverlay(onDismiss: _dismissTutorial),
        ],
      ),
    );
  }

  Widget _buildActionButton(
    BuildContext context,
    IconData icon,
    Color color,
    VoidCallback onPressed, {
    required bool compactLayout,
  }) {
    final buttonSize = compactLayout ? 62.0 : 70.0;
    return Material(
      color: Colors.white,
      shape: const CircleBorder(),
      elevation: 4,
      shadowColor: Colors.black.withValues(alpha: 0.1),
      child: InkWell(
        onTap: onPressed,
        customBorder: const CircleBorder(),
        child: SizedBox(
          width: buttonSize,
          height: buttonSize,
          child: Icon(icon, color: color, size: compactLayout ? 28 : 32),
        ),
      ),
    );
  }
}






