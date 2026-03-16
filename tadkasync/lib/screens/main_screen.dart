import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/models.dart';
import '../services/services.dart';
import '../state/app_state.dart';
import '../widgets/daily_list_ready_popup.dart';
import '../widgets/profile_nudge_banner.dart';
import 'swipe_screen.dart';
import 'planner_screen.dart';
import 'shopping_screen.dart';
import 'pantry_screen.dart';
import 'profile_screen.dart';

class MainScreen extends StatefulWidget {
  final UserProfile userProfile;

  const MainScreen({super.key, required this.userProfile});

  @override
  State<MainScreen> createState() => _MainScreenState();
}

class _MainScreenState extends State<MainScreen> {
  int _currentIndex = 1;
  final Set<int> _loadedTabs = <int>{1};
  String? _dismissedNudgeKey;

  String _tabName(int index) {
    switch (index) {
      case 0:
        return 'discover';
      case 1:
        return 'plan';
      case 2:
        return 'shop';
      case 3:
        return 'pantry';
      case 4:
        return 'profile';
      default:
        return 'discover';
    }
  }

  AppView _currentView(int index) {
    switch (index) {
      case 1:
        return AppView.planner;
      case 2:
        return AppView.shopping;
      case 3:
        return AppView.pantry;
      case 4:
        return AppView.profile;
      case 0:
      default:
        return AppView.swipe;
    }
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<AnalyticsService>().logScreenView(
        _tabName(_currentIndex),
        screenClass: 'MainScreen',
      );
    });
  }

  void _onDishLiked(Dish dish) {
    unawaited(_persistApprovedDish(dish));
  }

  Future<void> _persistApprovedDish(Dish dish) async {
    final appState = context.read<AppState>();
    await appState.addApprovedDish(dish);
    if (!mounted) return;
    await _checkDailyListReady(appState.approvedDishes.length);
  }

  Future<void> _checkDailyListReady(int approvedCount) async {
    final profile = context.read<AppState>().profile ?? widget.userProfile;
    final mealsPerDay = profile.mealsPerDay ?? 2;
    final threshold = mealsPerDay * 7;

    if (approvedCount >= threshold) {
      final prefs = await SharedPreferences.getInstance();
      final seen = prefs.getBool('daily_list_ready_seen') ?? false;

      if (!seen && mounted) {
        await prefs.setBool('daily_list_ready_seen', true);
        _showDailyListReadyDialog();
      }
    }
  }

  void _showDailyListReadyDialog() {
    showGeneralDialog(
      context: context,
      barrierDismissible: true,
      barrierLabel: 'Dismiss',
      barrierColor: Colors.black.withValues(alpha: 0.6),
      transitionDuration: const Duration(milliseconds: 300),
      pageBuilder: (context, animation, secondaryAnimation) =>
          DailyListReadyPopup(
            onOpenPlanner: () {
              Navigator.pop(context);
              _onTabTapped(1); // Go to Plan tab
            },
            onDismiss: () => Navigator.pop(context),
          ),
      transitionBuilder: (context, animation, secondaryAnimation, child) {
        return FadeTransition(
          opacity: animation,
          child: ScaleTransition(
            scale: CurvedAnimation(
              parent: animation,
              curve: Curves.easeOutBack,
            ),
            child: child,
          ),
        );
      },
    );
  }

  void _onTabTapped(int index) {
    setState(() {
      _currentIndex = index;
      _loadedTabs.add(index);
    });
    // Haptic feedback for premium feel
    HapticFeedback.selectionClick();
    final analytics = context.read<AnalyticsService>();
    analytics.logScreenView(_tabName(index), screenClass: 'MainScreen');
    analytics.logEvent('tab_change', parameters: {'tab': _tabName(index)});
  }

  @override
  Widget build(BuildContext context) {
    final profile =
        context.select<AppState, UserProfile?>((state) => state.profile) ??
        widget.userProfile;
    final approvedDishes = context.select<AppState, List<Dish>>(
      (state) => state.approvedDishes,
    );
    final screens = <Widget>[
      _loadedTabs.contains(0)
          ? SwipeScreen(userProfile: profile, onDishLiked: _onDishLiked)
          : const SizedBox.shrink(),
      _loadedTabs.contains(1)
          ? PlannerScreen(approvedDishes: approvedDishes)
          : const SizedBox.shrink(),
      _loadedTabs.contains(2)
          ? const ShoppingScreen()
          : const SizedBox.shrink(),
      _loadedTabs.contains(3) ? const PantryScreen() : const SizedBox.shrink(),
      _loadedTabs.contains(4)
          ? ProfileScreen(userProfile: profile)
          : const SizedBox.shrink(),
    ];
    final currentView = _currentView(_currentIndex);
    final nudge = selectProfileNudge(
      view: currentView,
      userProfile: profile,
      pantryCount: context.select<AppState, int>((state) => state.pantry.length),
      approvedCount: approvedDishes.length,
    );
    final visibleNudge =
        nudge != null && _dismissedNudgeKey != nudge.key ? nudge : null;

    return Scaffold(
      body: Column(
        children: [
          if (visibleNudge != null)
            ProfileNudgeBanner(
              nudge: visibleNudge,
              onDismiss: () {
                setState(() => _dismissedNudgeKey = visibleNudge.key);
              },
              onAction: () async {
                final analytics = context.read<AnalyticsService>();
                switch (visibleNudge.key) {
                  case 'pantry':
                    _onTabTapped(3);
                    break;
                  case 'health':
                  case 'favorites':
                  case 'diabetes_preferences':
                  case 'pcos_preferences':
                  case 'hypertension_preferences':
                    _onTabTapped(4);
                    break;
                  case 'strict_medical':
                    final appState = context.read<AppState>();
                    final messenger = ScaffoldMessenger.of(context);
                    final current = appState.profile;
                    if (current == null) return;
                    await appState.setProfile(
                      current.copyWith(strictMedical: true),
                    );
                    if (!mounted) return;
                    analytics.logEvent(
                      'profile_nudge_complete',
                      parameters: {'nudge': 'strict_medical'},
                    );
                    messenger.showSnackBar(
                      const SnackBar(
                        content: Text('Safer filtering is now on.'),
                      ),
                    );
                    break;
                }
              },
            ),
          Expanded(child: IndexedStack(index: _currentIndex, children: screens)),
        ],
      ),
      bottomNavigationBar: Container(
        decoration: BoxDecoration(
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.2),
              blurRadius: 10,
              offset: const Offset(0, -5),
            ),
          ],
        ),
        child: NavigationBar(
          selectedIndex: _currentIndex,
          onDestinationSelected: _onTabTapped,
          backgroundColor: Theme.of(context).canvasColor,
          elevation: 0,
          indicatorColor: Theme.of(context).primaryColor.withValues(alpha: 0.2),
          destinations: const [
            NavigationDestination(
              icon: Icon(Icons.flash_on_outlined),
              selectedIcon: Icon(Icons.flash_on),
              label: 'Discover',
            ),
            NavigationDestination(
              icon: Icon(Icons.calendar_month_outlined),
              selectedIcon: Icon(Icons.calendar_month),
              label: 'Plan',
            ),
            NavigationDestination(
              icon: Icon(Icons.shopping_bag_outlined),
              selectedIcon: Icon(Icons.shopping_bag),
              label: 'Shop',
            ),
            NavigationDestination(
              icon: Icon(Icons.kitchen_outlined),
              selectedIcon: Icon(Icons.kitchen),
              label: 'Pantry',
            ),
            NavigationDestination(
              icon: Icon(Icons.person_outline),
              selectedIcon: Icon(Icons.person),
              label: 'Profile',
            ),
          ],
        ),
      ),
    );
  }
}
