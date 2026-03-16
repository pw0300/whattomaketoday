import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/gestures.dart';
import 'package:provider/provider.dart';
import '../models/models.dart';
import '../config/legal.dart';
import '../services/services.dart';
import '../state/app_state.dart';
import 'legal_document_screen.dart';

class OnboardingScreen extends StatefulWidget {
  const OnboardingScreen({super.key});

  @override
  State<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends State<OnboardingScreen> {
  final PageController _pageController = PageController();
  final TextEditingController _nameController = TextEditingController();

  // State for Restricted Items
  final List<String> _selectedAllergens = [];
  final TextEditingController _otherRestrictionsController =
      TextEditingController();

  // State for Health Priority
  final List<String> _selectedConditions = [];
  bool _strictMedicalFiltering = false;
  String? _glycemicMode;
  String? _proteinPriority;
  String? _satietyPriority;
  String? _sodiumSensitivity;
  String? _sweetBreakfastPreference;

  // State for Flavor Profile
  final List<String> _selectedCuisines = [];
  String _spicePreference = 'Medium';
  final TextEditingController _favoriteDishController = TextEditingController();

  // State for Calibration
  String _dietType = 'Vegetarian';
  String _gender = 'Female';
  int _age = 30;
  int _weight = 70;
  int _height = 170;
  String _activityLevel = 'Moderate (3-5 days/week)';
  String _primaryGoal = 'Maintenance';

  // State for Goals
  String _mealsPerDay = '2 Meals (Lunch + Dinner)';
  String _macroMode = 'Adaptive';
  final TextEditingController _extraInfoController = TextEditingController();

  // Consent + legal
  bool _aiProcessingConsent = true;
  bool _cloudSyncConsent = false;
  bool _legalAccepted = false;
  bool _isSubmitting = false;

  int _currentPage = 0;
  bool _isNameEntered = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final analytics = context.read<AnalyticsService>();
      analytics.logScreenView('onboarding', screenClass: 'OnboardingScreen');
      analytics.logEvent('onboarding_start');
    });
    // Auto-advance splash screen after 2 seconds
    Future.delayed(const Duration(seconds: 2), () {
      if (mounted && _currentPage == 0) {
        _pageController.animateToPage(
          1,
          duration: const Duration(milliseconds: 800),
          curve: Curves.easeInOut,
        );
      }
    });
  }

  @override
  void dispose() {
    _pageController.dispose();
    _nameController.dispose();
    _otherRestrictionsController.dispose();
    _favoriteDishController.dispose();
    _extraInfoController.dispose();
    super.dispose();
  }

  void _nextPage() {
    FocusManager.instance.primaryFocus?.unfocus();
    _pageController.nextPage(
      duration: const Duration(milliseconds: 500),
      curve: Curves.easeInOut,
    );
  }

  void _previousPage() {
    FocusManager.instance.primaryFocus?.unfocus();
    _pageController.previousPage(
      duration: const Duration(milliseconds: 500),
      curve: Curves.easeInOut,
    );
  }

  Future<void> _openLegalDoc(String title, String url) async {
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => LegalDocumentScreen(title: title, documentUrl: url),
      ),
    );
  }

  int _estimateDailyCalories() {
    final weight = _weight.toDouble();
    final height = _height.toDouble();
    final age = _age.toDouble();
    final isFemale = _gender.toLowerCase() == 'female';
    final bmr = isFemale
        ? (10 * weight) + (6.25 * height) - (5 * age) - 161
        : (10 * weight) + (6.25 * height) - (5 * age) + 5;

    final activityMultiplier = _activityLevel == 'Sedentary'
        ? 1.2
        : _activityLevel == 'Light'
        ? 1.375
        : _activityLevel == 'Active'
        ? 1.725
        : _activityLevel == 'Very Active'
        ? 1.9
        : 1.55;

    double calories = bmr * activityMultiplier;
    if (_primaryGoal == 'Lose Weight') {
      calories -= 400;
    } else if (_primaryGoal == 'Build Muscle') {
      calories += 300;
    }

    final rounded = calories.round();
    return rounded.clamp(1200, 4200);
  }

  Macros _estimateMacros() {
    final calories = _estimateDailyCalories().toDouble();
    final weight = _weight.toDouble();

    final proteinPerKg = _primaryGoal == 'Build Muscle'
        ? 1.8
        : _primaryGoal == 'Lose Weight'
        ? 1.6
        : 1.4;
    final fatPerKg = _primaryGoal == 'Lose Weight' ? 0.8 : 1.0;

    final protein = (weight * proteinPerKg).round().toDouble();
    final fat = (weight * fatPerKg).round().toDouble();
    final remaining = calories - (protein * 4) - (fat * 9);
    final carbs = (remaining > 0 ? remaining / 4 : 0).round().toDouble();

    return Macros(protein: protein, carbs: carbs, fat: fat, calories: calories);
  }

  Allergen? _parseAllergen(String value) {
    try {
      return Allergen.values.firstWhere(
        (a) => a.name.toLowerCase() == value.toLowerCase(),
      );
    } catch (_) {
      return null;
    }
  }

  HealthCondition? _parseCondition(String value) {
    try {
      return HealthCondition.values.firstWhere(
        (c) => c.name.toLowerCase() == value.toLowerCase(),
      );
    } catch (_) {
      return null;
    }
  }

  Future<void> _finishOnboarding() async {
    if (!_legalAccepted || _isSubmitting) return;
    setState(() => _isSubmitting = true);

    // Construct UserProfile from all state
    final macros = _estimateMacros();
    final mealsPerDay = int.tryParse(_mealsPerDay.split(' ').first) ?? 3;
    final likedDishes = _favoriteDishController.text
        .split(RegExp(r'[,\\n]'))
        .map((dish) => dish.trim())
        .where((dish) => dish.isNotEmpty)
        .toList(growable: false);
    final profile = HealthConditionPlanService.prunePreferences(UserProfile(
      name: _nameController.text.trim(),
      allergens: _selectedAllergens
          .map(_parseAllergen)
          .whereType<Allergen>()
          .toList(),
      allergenNotes: _otherRestrictionsController.text,
      conditions: _selectedConditions
          .map(_parseCondition)
          .whereType<HealthCondition>()
          .toList(),
      conditionNotes: _strictMedicalFiltering ? 'Strict Filtering On' : '',
      cuisines: _selectedCuisines,
      cuisineNotes:
          'Spice: $_spicePreference, Favorites: ${_favoriteDishController.text}',
      dietaryPreference: _dietType,
      customNotes:
          'Meals: $_mealsPerDay, MacroMode: $_macroMode. ${_extraInfoController.text}',
      biometrics: Biometrics(
        age: _age,
        gender: _gender,
        weight: _weight.toDouble(),
        height: _height.toDouble(),
        activityLevel: _activityLevel == 'Moderate (3-5 days/week)'
            ? 'Moderate'
            : _activityLevel == 'Very Active'
            ? 'Active'
            : _activityLevel,
        goal: _primaryGoal == 'Lose Weight'
            ? 'Lose'
            : _primaryGoal == 'Build Muscle'
            ? 'Gain'
            : 'Maintain',
      ),
      dailyTargets: macros,
      isOnboarded: true,
      credits: 10,
      unlockedDishIds: [],
      spicePreference: _spicePreference,
      mealsPerDay: mealsPerDay,
      adaptiveMacros: _macroMode == 'Adaptive',
      strictMedical: _strictMedicalFiltering,
      glycemicMode: _glycemicMode,
      proteinPriority: _proteinPriority,
      satietyPriority: _satietyPriority,
      sodiumSensitivity: _sodiumSensitivity,
      sweetBreakfastPreference: _sweetBreakfastPreference,
      likedDishes: likedDishes,
      dislikedDishes: [],
    ));

    final analytics = context.read<AnalyticsService>();
    analytics.logEvent('onboarding_submit_start');
    analytics.logEvent(
      'onboarding_complete',
      parameters: {
        'meals_per_day': mealsPerDay,
        'dietary_preference': _dietType,
        'cuisines_count': _selectedCuisines.length,
        'conditions_count': _selectedConditions.length,
        'allergens_count': _selectedAllergens.length,
        'ai_processing_consent': _aiProcessingConsent,
        'cloud_sync_consent': _cloudSyncConsent,
        'legal_version': LegalConfig.legalVersion,
      },
    );

    final appState = context.read<AppState>();
    final auth = context.read<FirebaseService>();
    final consentService = context.read<ConsentService>();
    final outbox = context.read<SyncOutboxService>();
    final now = DateTime.now().millisecondsSinceEpoch;
    final consentState = ConsentState(
      aiProcessing: _aiProcessingConsent,
      cloudSync: _cloudSyncConsent,
      acceptedLegalVersion: LegalConfig.legalVersion,
      termsAcceptedAt: now,
      privacyAcceptedAt: now,
      acceptedAt: now,
    );

    try {
      await appState.setProfile(profile);
      await consentService.saveConsentLocal(consentState);
      analytics.logEvent('onboarding_local_done');

      unawaited(
        _syncCloudAfterOnboarding(
          profile: profile,
          consentState: consentState,
          analytics: analytics,
          consentService: consentService,
          auth: auth,
          outbox: outbox,
        ),
      );
    } catch (e) {
      analytics.logEvent(
        'onboarding_cloud_failed',
        parameters: {'stage': 'local', 'error': e.runtimeType.toString()},
      );
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Unable to finish onboarding. Please retry.'),
          ),
        );
        setState(() => _isSubmitting = false);
      }
    }
  }

  Future<void> _syncCloudAfterOnboarding({
    required UserProfile profile,
    required ConsentState consentState,
    required AnalyticsService analytics,
    required ConsentService consentService,
    required FirebaseService auth,
    required SyncOutboxService outbox,
  }) async {
    const timeout = Duration(seconds: 4);
    try {
      var consentSynced = true;
      var profileSynced = false;
      if (_cloudSyncConsent) {
        consentSynced = await consentService.syncConsentToCloudIfPossible(
          consentState,
          timeout: timeout,
        );
        if (!consentSynced) {
          await outbox.enqueueConsentSync(consentState.toJson());
        }

        final user =
            auth.currentUser ?? await auth.ensureSignedIn().timeout(timeout);
        if (user != null) {
          profileSynced = await auth
              .syncStateToCloudWithResult(user.uid, {'profile': profile.toJson()})
              .timeout(timeout);
        }
        if (!profileSynced) {
          await outbox.enqueueProfileSync(profile.toJson());
        }
      }

      final cloudComplete =
          !_cloudSyncConsent || (consentSynced && profileSynced);
      if (!cloudComplete) {
        throw StateError('Cloud sync incomplete');
      }

      analytics.logEvent('onboarding_cloud_done');
    } catch (e) {
      analytics.logEvent(
        'onboarding_cloud_failed',
        parameters: {'stage': 'cloud', 'error': e.runtimeType.toString()},
      );
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Profile setup is complete. Cloud sync will retry when available.',
            ),
          ),
        );
      }
    } finally {
      if (mounted) {
        setState(() => _isSubmitting = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: PageView(
        controller: _pageController,
        physics: const NeverScrollableScrollPhysics(),
        onPageChanged: (index) {
          setState(() => _currentPage = index);
          context.read<AnalyticsService>().logEvent(
            'onboarding_step',
            parameters: {'step': index},
          );
        },
        children: [
          _buildSplashScreen(),
          _buildNameInputScreen(),
          _buildRestrictedItemsPage(),
          _buildFlavorProfilePage(),
          _buildConsentPage(),
        ],
      ),
    );
  }

  Widget _buildSplashScreen() {
    return Container(
      color: const Color(0xFFFAF9F6), // Cream background
      child: SafeArea(
        child: LayoutBuilder(
          builder: (context, constraints) {
            return SingleChildScrollView(
              padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 20),
              child: ConstrainedBox(
                constraints: BoxConstraints(minHeight: constraints.maxHeight),
                child: const Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Icon(
                      Icons.soup_kitchen,
                      size: 80,
                      color: Color(0xFF1B4332),
                    ),
                    SizedBox(height: 16),
                    _PulseDot(),
                    SizedBox(height: 24),
                    Text(
                      'TadkaSync',
                      style: TextStyle(
                        fontFamily: 'Plus Jakarta Sans',
                        fontSize: 32,
                        fontWeight: FontWeight.bold,
                        color: Color(0xFF1B4332),
                      ),
                    ),
                    SizedBox(height: 16),
                    Text(
                      'INITIALIZING KITCHEN OS...',
                      style: TextStyle(
                        fontFamily: 'monospace',
                        fontSize: 12,
                        letterSpacing: 1.5,
                        color: Color(0xFF1B4332),
                      ),
                    ),
                  ],
                ),
              ),
            );
          },
        ),
      ),
    );
  }

  Widget _buildNameInputScreen() {
    return Container(
      color: const Color(0xFFFAF9F6),
      child: SafeArea(
        child: LayoutBuilder(
          builder: (context, constraints) {
            return SingleChildScrollView(
              padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 20),
              child: ConstrainedBox(
                constraints: BoxConstraints(minHeight: constraints.maxHeight),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Container(
                      padding: const EdgeInsets.all(30),
                      decoration: const BoxDecoration(
                        color: Color(0xFFFFEEDD), // Light Orange circle
                        shape: BoxShape.circle,
                      ),
                      child: const Icon(
                        Icons.soup_kitchen,
                        size: 60,
                        color: Color(0xFFE85D04),
                      ),
                    ),
                    const SizedBox(height: 40),
                    RichText(
                      textAlign: TextAlign.center,
                      text: const TextSpan(
                        style: TextStyle(
                          fontFamily: 'Plus Jakarta Sans',
                          fontSize: 32,
                          color: Color(0xFF1B4332),
                          fontWeight: FontWeight.bold,
                          height: 1.2,
                        ),
                        children: [
                          TextSpan(text: "Hi, I'm\n"),
                          TextSpan(
                            text: "TadkaSync.",
                            style: TextStyle(color: Color(0xFFF97316)),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 24),
                    const Text(
                      "I'll help you build a safer weekly plan, shape today's cook brief, and keep meals realistic for your household.",
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 16,
                        color: Color(0xFF4B5563),
                        height: 1.5,
                      ),
                    ),
                    const SizedBox(height: 48),
                    const Text(
                      "WHAT SHOULD I CALL YOU?",
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.bold,
                        color: Color(0xFF6B7280),
                        letterSpacing: 1.2,
                      ),
                    ),
                    const SizedBox(height: 16),
                    TextField(
                      controller: _nameController,
                      textAlign: TextAlign.center,
                      decoration: InputDecoration(
                        hintText: "Enter your name...",
                        hintStyle: TextStyle(color: Colors.grey[400]),
                        filled: true,
                        fillColor: Colors.white,
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                          borderSide: const BorderSide(
                            color: Color(0xFFFFEEDD),
                          ),
                        ),
                        enabledBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                          borderSide: const BorderSide(
                            color: Color(0xFFFFEEDD),
                          ),
                        ),
                        focusedBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                          borderSide: const BorderSide(
                            color: Color(0xFFF97316),
                          ),
                        ),
                      ),
                      onChanged: (value) {
                        setState(() {
                          _isNameEntered = value.trim().isNotEmpty;
                        });
                      },
                    ),
                    const SizedBox(height: 32),
                    SizedBox(
                      width: double.infinity,
                      height: 56,
                      child: ElevatedButton(
                        onPressed: _isNameEntered ? _nextPage : null,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: const Color(
                            0xFF8B8B8B,
                          ), // Grey button like design
                          foregroundColor: Colors.white,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(12),
                          ),
                          elevation: 0,
                        ),
                        child: const Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Text(
                              "CONTINUE",
                              style: TextStyle(
                                fontWeight: FontWeight.bold,
                                letterSpacing: 1.0,
                              ),
                            ),
                            SizedBox(width: 8),
                            Icon(Icons.arrow_forward, size: 20),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            );
          },
        ),
      ),
    );
  }

  // ignore: unused_element
  Widget _buildFeatureSlide({
    required String title,
    required String description,
    required IconData icon,
    required int pageIndex,
    required VoidCallback onNext,
    bool isLast = false,
  }) {
    return Container(
      color: const Color(0xFF1B4332), // Dark Green
      child: SafeArea(
        child: LayoutBuilder(
          builder: (context, constraints) {
            final isCompact = constraints.maxWidth < 390;
            final titleSize = isCompact ? 32.0 : 40.0;
            return SingleChildScrollView(
              padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 20),
              child: ConstrainedBox(
                constraints: BoxConstraints(minHeight: constraints.maxHeight),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Container(
                      width: 120,
                      height: 120,
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.1),
                        shape: BoxShape.circle,
                        border: Border.all(
                          color: Colors.white.withValues(alpha: 0.2),
                        ),
                      ),
                      child: Icon(
                        icon,
                        size: 50,
                        color: const Color(0xFFFBBF24),
                      ),
                    ),
                    const SizedBox(height: 48),
                    Text(
                      title,
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontFamily: 'Plus Jakarta Sans',
                        fontSize: titleSize,
                        fontWeight: FontWeight.w400,
                        color: Colors.white,
                      ),
                    ),
                    const SizedBox(height: 24),
                    Text(
                      description,
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 18,
                        color: Colors.white.withValues(alpha: 0.7),
                        height: 1.5,
                        fontWeight: FontWeight.w300,
                      ),
                    ),
                    const SizedBox(height: 64),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [1, 2, 3].map((i) {
                        bool isActive = i == pageIndex;
                        return Container(
                          margin: const EdgeInsets.symmetric(horizontal: 4),
                          width: isActive ? 24 : 8,
                          height: 4,
                          decoration: BoxDecoration(
                            color: isActive
                                ? const Color(0xFFFBBF24)
                                : Colors.white.withValues(alpha: 0.3),
                            borderRadius: BorderRadius.circular(2),
                          ),
                        );
                      }).toList(),
                    ),
                    const SizedBox(height: 48),
                    SizedBox(
                      width: isCompact ? double.infinity : 220,
                      height: 56,
                      child: ElevatedButton(
                        onPressed: onNext,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: const Color(0xFFFDF6E3),
                          foregroundColor: const Color(0xFF1B4332),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(30),
                          ),
                        ),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Text(
                              isLast ? "ENTER KITCHEN" : "CONTINUE",
                              style: const TextStyle(
                                fontWeight: FontWeight.bold,
                                letterSpacing: 1.0,
                              ),
                            ),
                            const SizedBox(width: 8),
                            const Icon(Icons.arrow_forward, size: 20),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            );
          },
        ),
      ),
    );
  }

  // --- Reusable Layout Wrapper ---
  Widget _buildStepLayout({
    required Widget child,
    required String progressText,
    required double progressValue,
    required VoidCallback onNext,
    bool showNextButton = true,
    bool nextEnabled = true,
    String nextButtonText = 'CONTINUE',
  }) {
    return SafeArea(
      child: Column(
        children: [
          // Header
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 16),
            child: Column(
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      'PROGRESS',
                      style: TextStyle(
                        color: Colors.grey[400],
                        fontWeight: FontWeight.bold,
                        fontSize: 12,
                        letterSpacing: 1.2,
                      ),
                    ),
                    Text(
                      progressText,
                      style: TextStyle(
                        color: Colors.grey[400],
                        fontWeight: FontWeight.bold,
                        fontSize: 12,
                        letterSpacing: 1.2,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                LinearProgressIndicator(
                  value: progressValue,
                  backgroundColor: Colors.grey[200],
                  color: const Color(0xFFFFBC42), // Turmeric Yellow
                  minHeight: 4,
                  borderRadius: BorderRadius.circular(2),
                ),
              ],
            ),
          ),

          Expanded(child: SingleChildScrollView(child: child)),

          // Bottom Bar
          Padding(
            padding: const EdgeInsets.all(24.0),
            child: Row(
              children: [
                InkWell(
                  onTap: _previousPage,
                  borderRadius: BorderRadius.circular(50),
                  child: Container(
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      border: Border.all(color: Colors.grey[300]!),
                    ),
                    child: const Icon(
                      Icons.arrow_back_ios_new,
                      size: 20,
                      color: Colors.black87,
                    ),
                  ),
                ),
                const SizedBox(width: 16),
                if (showNextButton)
                  Expanded(
                    child: ElevatedButton(
                      onPressed: nextEnabled ? onNext : null,
                      style: ElevatedButton.styleFrom(
                        backgroundColor: const Color(0xFF1B4332), // Dark Green
                        foregroundColor: Colors.white,
                        padding: const EdgeInsets.symmetric(vertical: 20),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(30),
                        ),
                        elevation: 0,
                      ),
                      child: Text(
                        nextButtonText,
                        style: const TextStyle(
                          fontWeight: FontWeight.bold,
                          letterSpacing: 1.2,
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  // --- Step 2: Restricted Items ---
  Widget _buildRestrictedItemsPage() {
    final restrictions = [
      'Gluten',
      'Dairy',
      'Nuts',
      'Shellfish',
      'Eggs',
      'Soy',
    ];

    return _buildStepLayout(
      progressText: '2 / 4',
      progressValue: 0.5,
      onNext: _nextPage,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Safety first',
              style: TextStyle(
                fontFamily: 'Plus Jakarta Sans',
                fontSize: 32,
                fontWeight: FontWeight.bold,
                color: Color(0xFF1B4332),
              ),
            ),
            const SizedBox(height: 12),
            Text(
              "Tell us what must stay out of the plan. Health guidance is optional, but it helps the first week feel safer from the start.",
              style: TextStyle(
                fontSize: 16,
                color: Colors.grey[600],
                height: 1.5,
              ),
            ),
            const SizedBox(height: 32),
            LayoutBuilder(
              builder: (context, constraints) {
                const spacing = 16.0;
                final twoColumnWidth = (constraints.maxWidth - spacing) / 2;
                final cardWidth = twoColumnWidth < 150
                    ? constraints.maxWidth
                    : twoColumnWidth;

                return Wrap(
                  spacing: spacing,
                  runSpacing: spacing,
                  children: restrictions.map((item) {
                    final isSelected = _selectedAllergens.contains(item);
                    return GestureDetector(
                      onTap: () {
                        setState(() {
                          if (isSelected) {
                            _selectedAllergens.remove(item);
                          } else {
                            _selectedAllergens.add(item);
                          }
                        });
                      },
                      child: Container(
                        width: cardWidth,
                        padding: const EdgeInsets.symmetric(vertical: 24),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(20),
                          border: Border.all(
                            color: isSelected
                                ? const Color(0xFF1B4332)
                                : Colors.grey[200]!,
                            width: isSelected ? 2 : 1,
                          ),
                          boxShadow: [
                            if (isSelected)
                              BoxShadow(
                                color: const Color(
                                  0xFF1B4332,
                                ).withValues(alpha: 0.1),
                                blurRadius: 10,
                                offset: const Offset(0, 4),
                              ),
                          ],
                        ),
                        child: Center(
                          child: Text(
                            item,
                            style: const TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.bold,
                              fontFamily: 'Plus Jakarta Sans',
                              color: Color(0xFF1B4332),
                            ),
                          ),
                        ),
                      ),
                    );
                  }).toList(),
                );
              },
            ),
            const SizedBox(height: 32),
            TextField(
              controller: _otherRestrictionsController,
              decoration: InputDecoration(
                hintText:
                    "Anything else to avoid? Example: severe peanut allergy, no raw tomatoes.",
                hintStyle: TextStyle(color: Colors.grey[400]),
                filled: true,
                fillColor: const Color(0xFFF9FAFB),
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(16),
                  borderSide: BorderSide.none,
                ),
                contentPadding: const EdgeInsets.all(20),
                suffixIcon: Icon(
                  Icons.shield_outlined,
                  color: Colors.grey[400],
                ),
              ),
              maxLines: 3,
            ),
            const SizedBox(height: 28),
            Text(
              'OPTIONAL HEALTH GUIDANCE',
              style: TextStyle(
                color: Colors.grey[400],
                fontWeight: FontWeight.bold,
                fontSize: 12,
                letterSpacing: 1.2,
              ),
            ),
            const SizedBox(height: 12),
            Text(
              'Use this only if a condition should change how we rank the week.',
              style: TextStyle(
                fontSize: 14,
                color: Colors.grey[600],
                height: 1.5,
              ),
            ),
            const SizedBox(height: 16),
            Wrap(
              spacing: 12,
              runSpacing: 12,
              children: ['Diabetes', 'Hypertension', 'PCOS'].map((item) {
                final isSelected = _selectedConditions.contains(item);
                return FilterChip(
                  label: Text(item),
                  selected: isSelected,
                  onSelected: (selected) {
                    setState(() {
                      if (selected) {
                        _selectedConditions.add(item);
                        _applyConditionDefaultsByLabel(item);
                      } else {
                        _selectedConditions.remove(item);
                        _pruneConditionPreferences();
                      }
                    });
                  },
                  backgroundColor: Colors.white,
                  selectedColor: const Color(
                    0xFF2563EB,
                  ).withValues(alpha: 0.12),
                  checkmarkColor: const Color(0xFF2563EB),
                  labelStyle: TextStyle(
                    color: isSelected
                        ? const Color(0xFF2563EB)
                        : const Color(0xFF1B4332),
                    fontWeight: isSelected
                        ? FontWeight.bold
                        : FontWeight.w500,
                  ),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(20),
                    side: BorderSide(
                      color: isSelected
                          ? const Color(0xFF2563EB)
                          : Colors.grey[300]!,
                    ),
                  ),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 12,
                  ),
                );
              }).toList(),
            ),
            if (_selectedConditions.isNotEmpty) ...[
              const SizedBox(height: 16),
              ..._selectedConditions
                  .map(_conditionFromLabel)
                  .whereType<HealthCondition>()
                  .map(
                    (condition) => Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: _buildConditionPlanCard(condition),
                    ),
                  ),
            ],
            const SizedBox(height: 20),
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: const Color(0xFFEFF6FF),
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: const Color(0xFFBFDBFE)),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Safer filtering',
                          style: TextStyle(
                            fontWeight: FontWeight.bold,
                            color: Color(0xFF1E3A8A),
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          'Filter higher-risk dishes more aggressively for selected conditions.',
                          style: TextStyle(
                            color: Colors.blue[900],
                            fontSize: 13,
                            height: 1.4,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 12),
                  Switch(
                    value: _strictMedicalFiltering,
                    onChanged: (value) =>
                        setState(() => _strictMedicalFiltering = value),
                    activeThumbColor: const Color(0xFF2563EB),
                  ),
                ],
              ),
            ),
            if (_selectedConditions.contains('Diabetes') ||
                _selectedConditions.contains('PCOS')) ...[
              const SizedBox(height: 20),
              Text(
                'GLYCEMIC MODE',
                style: TextStyle(
                  color: Colors.grey[400],
                  fontWeight: FontWeight.bold,
                  fontSize: 12,
                  letterSpacing: 1.2,
                ),
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 12,
                runSpacing: 12,
                children: ['Balanced', 'Tighter Control'].map((item) {
                  final isSelected = _glycemicMode == item;
                  return FilterChip(
                    label: Text(item),
                    selected: isSelected,
                    onSelected: (_) => setState(() => _glycemicMode = item),
                    backgroundColor: Colors.white,
                    selectedColor: const Color(0xFF1B4332).withValues(alpha: 0.12),
                    checkmarkColor: const Color(0xFF1B4332),
                    labelStyle: TextStyle(
                      color: isSelected
                          ? const Color(0xFF1B4332)
                          : const Color(0xFF1B4332),
                      fontWeight: isSelected ? FontWeight.bold : FontWeight.w500,
                    ),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(20),
                      side: BorderSide(
                        color: isSelected
                            ? const Color(0xFF1B4332)
                            : Colors.grey[300]!,
                      ),
                    ),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 12,
                    ),
                  );
                }).toList(),
              ),
            ],
            if (_selectedConditions.contains('PCOS')) ...[
              const SizedBox(height: 20),
              Text(
                'PROTEIN PRIORITY',
                style: TextStyle(
                  color: Colors.grey[400],
                  fontWeight: FontWeight.bold,
                  fontSize: 12,
                  letterSpacing: 1.2,
                ),
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 12,
                runSpacing: 12,
                children: ['Normal', 'High'].map((item) {
                  final isSelected = _proteinPriority == item;
                  return FilterChip(
                    label: Text(item),
                    selected: isSelected,
                    onSelected: (_) => setState(() => _proteinPriority = item),
                    backgroundColor: Colors.white,
                    selectedColor: const Color(0xFF1B4332).withValues(alpha: 0.12),
                    checkmarkColor: const Color(0xFF1B4332),
                    labelStyle: TextStyle(
                      color: const Color(0xFF1B4332),
                      fontWeight: isSelected ? FontWeight.bold : FontWeight.w500,
                    ),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(20),
                      side: BorderSide(
                        color: isSelected
                            ? const Color(0xFF1B4332)
                            : Colors.grey[300]!,
                      ),
                    ),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 12,
                    ),
                  );
                }).toList(),
              ),
              const SizedBox(height: 20),
              Text(
                'SATIETY PRIORITY',
                style: TextStyle(
                  color: Colors.grey[400],
                  fontWeight: FontWeight.bold,
                  fontSize: 12,
                  letterSpacing: 1.2,
                ),
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 12,
                runSpacing: 12,
                children: ['Normal', 'High'].map((item) {
                  final isSelected = _satietyPriority == item;
                  return FilterChip(
                    label: Text(item),
                    selected: isSelected,
                    onSelected: (_) => setState(() => _satietyPriority = item),
                    backgroundColor: Colors.white,
                    selectedColor: const Color(0xFF1B4332).withValues(alpha: 0.12),
                    checkmarkColor: const Color(0xFF1B4332),
                    labelStyle: TextStyle(
                      color: const Color(0xFF1B4332),
                      fontWeight: isSelected ? FontWeight.bold : FontWeight.w500,
                    ),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(20),
                      side: BorderSide(
                        color: isSelected
                            ? const Color(0xFF1B4332)
                            : Colors.grey[300]!,
                      ),
                    ),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 12,
                    ),
                  );
                }).toList(),
              ),
            ],
            if (_selectedConditions.contains('Diabetes') ||
                _selectedConditions.contains('PCOS')) ...[
              const SizedBox(height: 20),
              Text(
                'SWEET BREAKFASTS',
                style: TextStyle(
                  color: Colors.grey[400],
                  fontWeight: FontWeight.bold,
                  fontSize: 12,
                  letterSpacing: 1.2,
                ),
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 12,
                runSpacing: 12,
                children: ['Allow', 'Reduce'].map((item) {
                  final isSelected = _sweetBreakfastPreference == item;
                  return FilterChip(
                    label: Text(item),
                    selected: isSelected,
                    onSelected: (_) =>
                        setState(() => _sweetBreakfastPreference = item),
                    backgroundColor: Colors.white,
                    selectedColor: const Color(0xFF1B4332).withValues(alpha: 0.12),
                    checkmarkColor: const Color(0xFF1B4332),
                    labelStyle: TextStyle(
                      color: const Color(0xFF1B4332),
                      fontWeight: isSelected ? FontWeight.bold : FontWeight.w500,
                    ),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(20),
                      side: BorderSide(
                        color: isSelected
                            ? const Color(0xFF1B4332)
                            : Colors.grey[300]!,
                      ),
                    ),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 12,
                    ),
                  );
                }).toList(),
              ),
            ],
            if (_selectedConditions.contains('Hypertension')) ...[
              const SizedBox(height: 20),
              Text(
                'SODIUM SENSITIVITY',
                style: TextStyle(
                  color: Colors.grey[400],
                  fontWeight: FontWeight.bold,
                  fontSize: 12,
                  letterSpacing: 1.2,
                ),
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 12,
                runSpacing: 12,
                children: ['Normal', 'Low Sodium'].map((item) {
                  final isSelected = _sodiumSensitivity == item;
                  return FilterChip(
                    label: Text(item),
                    selected: isSelected,
                    onSelected: (_) => setState(() => _sodiumSensitivity = item),
                    backgroundColor: Colors.white,
                    selectedColor: const Color(0xFF1B4332).withValues(alpha: 0.12),
                    checkmarkColor: const Color(0xFF1B4332),
                    labelStyle: TextStyle(
                      color: const Color(0xFF1B4332),
                      fontWeight: isSelected ? FontWeight.bold : FontWeight.w500,
                    ),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(20),
                      side: BorderSide(
                        color: isSelected
                            ? const Color(0xFF1B4332)
                            : Colors.grey[300]!,
                      ),
                    ),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 12,
                    ),
                  );
                }).toList(),
              ),
            ],
            const SizedBox(height: 20),
          ],
        ),
      ),
    );
  }

  HealthCondition? _conditionFromLabel(String label) {
    switch (label) {
      case 'Diabetes':
        return HealthCondition.diabetes;
      case 'Hypertension':
        return HealthCondition.hypertension;
      case 'PCOS':
        return HealthCondition.pcos;
      default:
        return null;
    }
  }

  void _applyConditionDefaultsByLabel(String label) {
    final condition = _conditionFromLabel(label);
    if (condition == null) return;
    final seedProfile = UserProfile(
      name: _nameController.text.trim().isEmpty ? 'Chef' : _nameController.text.trim(),
      allergens: _selectedAllergens.map(_parseAllergen).whereType<Allergen>().toList(),
      allergenNotes: _otherRestrictionsController.text.trim(),
      conditions: _selectedConditions
          .map(_conditionFromLabel)
          .whereType<HealthCondition>()
          .toList(),
      conditionNotes: '',
      cuisines: _selectedCuisines,
      cuisineNotes: '',
      dietaryPreference: _dietType,
      customNotes: _extraInfoController.text,
      strictMedical: _strictMedicalFiltering,
      glycemicMode: _glycemicMode,
      proteinPriority: _proteinPriority,
      satietyPriority: _satietyPriority,
      sodiumSensitivity: _sodiumSensitivity,
      sweetBreakfastPreference: _sweetBreakfastPreference,
      dailyTargets: Macros(protein: 120, carbs: 180, fat: 60, calories: 2000),
      isOnboarded: false,
      credits: 0,
      unlockedDishIds: const <String>[],
    );
    final updated = HealthConditionPlanService.applyDefaults(seedProfile, condition);
    _glycemicMode = updated.glycemicMode;
    _proteinPriority = updated.proteinPriority;
    _satietyPriority = updated.satietyPriority;
    _sodiumSensitivity = updated.sodiumSensitivity;
    _sweetBreakfastPreference = updated.sweetBreakfastPreference;
  }

  void _pruneConditionPreferences() {
    final draftProfile = UserProfile(
      name: _nameController.text.trim().isEmpty
          ? 'Chef'
          : _nameController.text.trim(),
      allergens: _selectedAllergens
          .map(_parseAllergen)
          .whereType<Allergen>()
          .toList(),
      allergenNotes: _otherRestrictionsController.text.trim(),
      conditions: _selectedConditions
          .map(_conditionFromLabel)
          .whereType<HealthCondition>()
          .toList(),
      conditionNotes: '',
      cuisines: _selectedCuisines,
      cuisineNotes: '',
      dietaryPreference: _dietType,
      customNotes: _extraInfoController.text,
      strictMedical: _strictMedicalFiltering,
      glycemicMode: _glycemicMode,
      proteinPriority: _proteinPriority,
      satietyPriority: _satietyPriority,
      sodiumSensitivity: _sodiumSensitivity,
      sweetBreakfastPreference: _sweetBreakfastPreference,
      dailyTargets: Macros(protein: 120, carbs: 180, fat: 60, calories: 2000),
      isOnboarded: false,
      credits: 0,
      unlockedDishIds: const <String>[],
    );
    final updated = HealthConditionPlanService.prunePreferences(draftProfile);
    _strictMedicalFiltering = updated.strictMedical ?? false;
    _glycemicMode = updated.glycemicMode;
    _proteinPriority = updated.proteinPriority;
    _satietyPriority = updated.satietyPriority;
    _sodiumSensitivity = updated.sodiumSensitivity;
    _sweetBreakfastPreference = updated.sweetBreakfastPreference;
  }

  Widget _buildConditionPlanCard(HealthCondition condition) {
    final plan = HealthConditionPlanService.forCondition(condition);
    if (plan == null) {
      return const SizedBox.shrink();
    }

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: const Color(0xFF1B4332).withValues(alpha: 0.08)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            plan.label.toUpperCase(),
            style: TextStyle(
              color: Colors.grey[500],
              fontWeight: FontWeight.bold,
              fontSize: 11,
              letterSpacing: 1.2,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            plan.title,
            style: const TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w800,
              color: Color(0xFF1B4332),
            ),
          ),
          const SizedBox(height: 6),
          Text(
            plan.summary,
            style: TextStyle(
              fontSize: 14,
              color: Colors.grey[700],
              height: 1.45,
            ),
          ),
          const SizedBox(height: 10),
          ...plan.planningRules.map(
            (rule) => Padding(
              padding: const EdgeInsets.only(bottom: 4),
              child: Text(
                '\u2022 $rule',
                style: TextStyle(
                  fontSize: 13,
                  color: Colors.grey[700],
                  height: 1.35,
                ),
              ),
            ),
          ),
          const SizedBox(height: 12),
          OutlinedButton(
            onPressed: () {
              setState(() => _applyConditionDefaultsByLabel(condition.name[0].toUpperCase() + condition.name.substring(1)));
            },
            child: const Text('APPLY PLAN DEFAULTS'),
          ),
        ],
      ),
    );
  }

  // --- Step 3: Health Priority ---
  // ignore: unused_element
  Widget _buildHealthPriorityPage() {
    final conditions = ['Diabetes', 'Hypertension', 'PCOS'];

    return _buildStepLayout(
      progressText: '3 / 5',
      progressValue: 0.6,
      onNext: _nextPage,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Health Priority',
              style: TextStyle(
                fontFamily: 'Plus Jakarta Sans',
                fontSize: 32,
                fontWeight: FontWeight.bold,
                color: Color(0xFF1B4332),
              ),
            ),
            const SizedBox(height: 12),
            Text(
              "Select conditions to tailor your nutrition plan.",
              style: TextStyle(
                fontSize: 16,
                color: Colors.grey[600],
                height: 1.5,
              ),
            ),
            const SizedBox(height: 32),
            ...conditions.map((item) {
              final isSelected = _selectedConditions.contains(item);
              return Padding(
                padding: const EdgeInsets.only(bottom: 16),
                child: GestureDetector(
                  onTap: () {
                    setState(() {
                      if (isSelected) {
                        _selectedConditions.remove(item);
                      } else {
                        _selectedConditions.add(item);
                      }
                    });
                  },
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 24,
                      vertical: 20,
                    ),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(
                        color: isSelected
                            ? const Color(0xFF1B4332)
                            : Colors.grey[200]!,
                        width: isSelected ? 2 : 1,
                      ),
                    ),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          item,
                          style: const TextStyle(
                            fontSize: 20,
                            fontWeight: FontWeight.w600,
                            fontFamily: 'Plus Jakarta Sans',
                            color: Color(0xFF1B4332),
                          ),
                        ),
                        Icon(
                          isSelected
                              ? Icons.check_circle
                              : Icons.check_circle_outline,
                          color: isSelected
                              ? const Color(0xFF1B4332)
                              : Colors.grey[300],
                          size: 28,
                        ),
                      ],
                    ),
                  ),
                ),
              );
            }),
            const SizedBox(height: 32),
            Text(
              'STRICT MEDICAL FILTERING',
              style: TextStyle(
                color: Colors.grey[400],
                fontWeight: FontWeight.bold,
                fontSize: 12,
                letterSpacing: 1.2,
              ),
            ),
            const SizedBox(height: 16),
            Container(
              padding: const EdgeInsets.all(4),
              decoration: BoxDecoration(
                color: Colors.grey[100],
                borderRadius: BorderRadius.circular(30),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: GestureDetector(
                      onTap: () =>
                          setState(() => _strictMedicalFiltering = false),
                      child: Container(
                        padding: const EdgeInsets.symmetric(vertical: 12),
                        decoration: BoxDecoration(
                          color: !_strictMedicalFiltering
                              ? Colors.white
                              : Colors.transparent,
                          borderRadius: BorderRadius.circular(26),
                          boxShadow: !_strictMedicalFiltering
                              ? [
                                  BoxShadow(
                                    color: Colors.black.withValues(alpha: 0.05),
                                    blurRadius: 4,
                                  ),
                                ]
                              : [],
                        ),
                        child: const Center(
                          child: Text(
                            "OFF",
                            style: TextStyle(fontWeight: FontWeight.bold),
                          ),
                        ),
                      ),
                    ),
                  ),
                  Expanded(
                    child: GestureDetector(
                      onTap: () =>
                          setState(() => _strictMedicalFiltering = true),
                      child: Container(
                        padding: const EdgeInsets.symmetric(vertical: 12),
                        decoration: BoxDecoration(
                          color: _strictMedicalFiltering
                              ? const Color(0xFF2563EB)
                              : Colors.transparent,
                          borderRadius: BorderRadius.circular(26),
                        ),
                        child: Center(
                          child: Text(
                            "ON",
                            style: TextStyle(
                              fontWeight: FontWeight.bold,
                              color: _strictMedicalFiltering
                                  ? Colors.white
                                  : Colors.black,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),
            Text(
              'When on, high-risk dishes are filtered out for selected conditions (e.g. high GI for diabetes).',
              style: TextStyle(
                color: Colors.grey[400],
                fontStyle: FontStyle.italic,
                fontSize: 14,
              ),
            ),
            const SizedBox(height: 32),
            Container(
              padding: const EdgeInsets.all(24),
              decoration: BoxDecoration(
                border: Border.all(
                  color: Colors.grey[300]!,
                  style: BorderStyle.none,
                ),
                color: Colors.white,
                borderRadius: BorderRadius.circular(20),
              ),
              child: const DottedBorderPlaceholder(
                text: "UPLOAD LAB REPORT (IMAGE)",
              ),
            ),
          ],
        ),
      ),
    );
  }

  // --- Step 4: Flavor Profile ---
  Widget _buildFlavorProfilePage() {
    final popularCuisines = [
      'North Indian',
      'South Indian',
      'Gujarati',
      'Punjabi',
      'Italian',
      'Chinese',
      'Mediterranean',
      'Thai',
    ];
    final dietaryOptions = ['Vegetarian', 'Non-Vegetarian', 'Vegan', 'Any'];
    final mealPatterns = [
      '1 Meal',
      '2 Meals (Lunch + Dinner)',
      '3 Meals',
    ];
    final spiceLevels = ['Any', 'Mild', 'Medium', 'Hot'];

    return _buildStepLayout(
      progressText: '3 / 4',
      progressValue: 0.75,
      onNext: _nextPage,
      nextButtonText: 'CONTINUE',
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Planning basics',
              style: TextStyle(
                fontFamily: 'Plus Jakarta Sans',
                fontSize: 32,
                fontWeight: FontWeight.bold,
                color: Color(0xFF1B4332),
              ),
            ),
            const SizedBox(height: 12),
            Text(
              'Just enough detail to make the first week feel right. Pantry and deeper tuning can come later.',
              style: TextStyle(
                fontSize: 16,
                color: Colors.grey[600],
                height: 1.5,
              ),
            ),
            const SizedBox(height: 32),
            Text(
              'DIET AND MEALS',
              style: TextStyle(
                color: Colors.grey[400],
                fontWeight: FontWeight.bold,
                fontSize: 12,
                letterSpacing: 1.2,
              ),
            ),
            const SizedBox(height: 16),
            Wrap(
              spacing: 12,
              runSpacing: 12,
              children: dietaryOptions.map((item) {
                final isSelected = _dietType == item;
                return ChoiceChip(
                  label: Text(item),
                  selected: isSelected,
                  onSelected: (_) => setState(() => _dietType = item),
                  selectedColor: const Color(0xFF1B4332),
                  backgroundColor: Colors.white,
                  labelStyle: TextStyle(
                    color: isSelected ? Colors.white : const Color(0xFF1B4332),
                    fontWeight: FontWeight.bold,
                  ),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(20),
                    side: BorderSide(
                      color: isSelected
                          ? const Color(0xFF1B4332)
                          : Colors.grey[300]!,
                    ),
                  ),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 10,
                  ),
                );
              }).toList(),
            ),
            const SizedBox(height: 16),
            Wrap(
              spacing: 12,
              runSpacing: 12,
              children: mealPatterns.map((item) {
                final isSelected = _mealsPerDay == item;
                return ChoiceChip(
                  label: Text(item),
                  selected: isSelected,
                  onSelected: (_) => setState(() => _mealsPerDay = item),
                  selectedColor: const Color(0xFFFBBF24),
                  backgroundColor: Colors.white,
                  labelStyle: TextStyle(
                    color: isSelected ? const Color(0xFF1B4332) : Colors.black87,
                    fontWeight: FontWeight.bold,
                  ),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(20),
                    side: BorderSide(
                      color: isSelected
                          ? const Color(0xFFFBBF24)
                          : Colors.grey[300]!,
                    ),
                  ),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 10,
                  ),
                );
              }).toList(),
            ),
            const SizedBox(height: 32),
            Text(
              'POPULAR CUISINES',
              style: TextStyle(
                color: Colors.grey[400],
                fontWeight: FontWeight.bold,
                fontSize: 12,
                letterSpacing: 1.2,
              ),
            ),
            const SizedBox(height: 16),
            Wrap(
              spacing: 12,
              runSpacing: 12,
              children: popularCuisines.map((item) {
                final isSelected = _selectedCuisines.contains(item);
                return FilterChip(
                  label: Text(item),
                  selected: isSelected,
                  onSelected: (val) {
                    setState(() {
                      if (val) {
                        _selectedCuisines.add(item);
                      } else {
                        _selectedCuisines.remove(item);
                      }
                    });
                  },
                  backgroundColor: Colors.white,
                  selectedColor: const Color(0xFF1B4332).withValues(alpha: 0.1),
                  checkmarkColor: const Color(0xFF1B4332),
                  labelStyle: TextStyle(
                    color: isSelected
                        ? const Color(0xFF1B4332)
                        : Colors.black87,
                    fontWeight: isSelected
                        ? FontWeight.bold
                        : FontWeight.normal,
                  ),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(20),
                    side: BorderSide(
                      color: isSelected
                          ? const Color(0xFF1B4332)
                          : Colors.grey[300]!,
                    ),
                  ),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 12,
                  ),
                );
              }).toList(),
            ),
            const SizedBox(height: 32),
            Text(
              'FAVORITES AND NOTES',
              style: TextStyle(
                color: Colors.grey[400],
                fontWeight: FontWeight.bold,
                fontSize: 12,
                letterSpacing: 1.2,
              ),
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _favoriteDishController,
                    decoration: InputDecoration(
                      hintText:
                          "Type a dish you already know you like (e.g. Rajma)",
                      filled: true,
                      fillColor: Colors.white,
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(16),
                        borderSide: const BorderSide(color: Color(0xFFEEEEEE)),
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: 12),
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: const BoxDecoration(
                    color: Color(0xFFFFEEDD),
                    shape: BoxShape.circle,
                  ),
                  child: const Icon(
                    Icons.favorite_border,
                    color: Color(0xFFF97316),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 16),
            TextField(
              controller: _extraInfoController,
              decoration: InputDecoration(
                hintText:
                    "Optional note. Example: mild dinners, higher-protein lunches, no late meals.",
                hintStyle: TextStyle(color: Colors.grey[400]),
                filled: true,
                fillColor: const Color(0xFFF9FAFB),
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(16),
                  borderSide: BorderSide.none,
                ),
                contentPadding: const EdgeInsets.all(20),
              ),
              maxLines: 3,
            ),

            const SizedBox(height: 32),
            Text(
              'SPICE PREFERENCE',
              style: TextStyle(
                color: Colors.grey[400],
                fontWeight: FontWeight.bold,
                fontSize: 12,
                letterSpacing: 1.2,
              ),
            ),
            const SizedBox(height: 16),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: spiceLevels.map((level) {
                final isSelected = _spicePreference == level;
                return GestureDetector(
                  onTap: () => setState(() => _spicePreference = level),
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 20,
                      vertical: 16,
                    ),
                    decoration: BoxDecoration(
                      color: isSelected
                          ? const Color(0xFF1B4332)
                          : Colors.white,
                      borderRadius: BorderRadius.circular(24),
                      border: Border.all(
                        color: isSelected
                            ? const Color(0xFF1B4332)
                            : Colors.grey[200]!,
                      ),
                    ),
                    child: Text(
                      level,
                      style: TextStyle(
                        fontWeight: FontWeight.bold,
                        color: isSelected ? Colors.white : Colors.black87,
                      ),
                    ),
                  ),
                );
              }).toList(),
            ),
          ],
        ),
      ),
    );
  }

  // --- Step 5: Final Calibration ---
  // ignore: unused_element
  Widget _buildFinalCalibrationPage() {
    return _buildStepLayout(
      progressText: '5 / 5',
      progressValue: 1.0,
      onNext: _nextPage,
      nextButtonText: 'ALMOST DONE',
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Final Calibration',
              style: TextStyle(
                fontFamily: 'Plus Jakarta Sans',
                fontSize: 32,
                fontWeight: FontWeight.bold,
                color: Color(0xFF1B4332),
              ),
            ),
            const SizedBox(height: 12),
            Text(
              "We calculate your needs based on science.",
              style: TextStyle(
                fontSize: 16,
                color: Colors.grey[600],
                height: 1.5,
              ),
            ),
            const SizedBox(height: 32),

            Text(
              'PRIMARY DIET',
              style: TextStyle(
                color: Colors.grey[400],
                fontWeight: FontWeight.bold,
                fontSize: 12,
                letterSpacing: 1.2,
              ),
            ),
            const SizedBox(height: 16),
            // Diet Grid
            Row(
              children: [
                Expanded(
                  child: _buildSelectableCard(
                    'VEGETARIAN',
                    _dietType == 'Vegetarian',
                    () => setState(() => _dietType = 'Vegetarian'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: _buildSelectableCard(
                    'NON-VEGETARIAN',
                    _dietType == 'Non-Vegetarian',
                    () => setState(() => _dietType = 'Non-Vegetarian'),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: _buildSelectableCard(
                    'VEGAN',
                    _dietType == 'Vegan',
                    () => setState(() => _dietType = 'Vegan'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: _buildSelectableCard(
                    'ANY',
                    _dietType == 'Any',
                    () => setState(() => _dietType = 'Any'),
                  ),
                ),
              ],
            ),

            const SizedBox(height: 32),
            Container(
              padding: const EdgeInsets.all(24),
              decoration: BoxDecoration(
                color: const Color(0xFFF9FAFB),
                borderRadius: BorderRadius.circular(24),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Icon(
                        Icons.person_outline,
                        size: 20,
                        color: Colors.grey,
                      ),
                      const SizedBox(width: 8),
                      Text(
                        'BODY METRICS',
                        style: TextStyle(
                          color: Colors.grey[600],
                          fontWeight: FontWeight.bold,
                          fontSize: 12,
                          letterSpacing: 1.2,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 24),
                  // Metrics Grid
                  Row(
                    children: [
                      Expanded(
                        child: _buildDropdown('GENDER', _gender, [
                          'Female',
                          'Male',
                          'Other',
                        ], (v) => setState(() => _gender = v!)),
                      ),
                      const SizedBox(width: 16),
                      Expanded(
                        child: _buildDropdown(
                          'AGE',
                          _age.toString(),
                          List.generate(80, (i) => (i + 18).toString()),
                          (v) => setState(() => _age = int.parse(v!)),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 24),
                  Row(
                    children: [
                      Expanded(
                        child: _buildDropdown(
                          'WEIGHT (KG)',
                          _weight.toString(),
                          List.generate(150, (i) => (i + 40).toString()),
                          (v) => setState(() => _weight = int.parse(v!)),
                        ),
                      ),
                      const SizedBox(width: 16),
                      Expanded(
                        child: _buildDropdown(
                          'HEIGHT (CM)',
                          _height.toString(),
                          List.generate(100, (i) => (i + 140).toString()),
                          (v) => setState(() => _height = int.parse(v!)),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),

            const SizedBox(height: 32),
            Container(
              padding: const EdgeInsets.all(24),
              decoration: BoxDecoration(
                color: const Color(0xFFFFFBEB),
                borderRadius: BorderRadius.circular(24),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'GOALS & ACTIVITY',
                    style: TextStyle(
                      color: Color(0xFFB45309),
                      fontWeight: FontWeight.bold,
                      fontSize: 12,
                      letterSpacing: 1.2,
                    ),
                  ),
                  const SizedBox(height: 16),
                  _buildSimpleDropdown(_activityLevel, [
                    'Sedentary',
                    'Light',
                    'Moderate (3-5 days/week)',
                    'Active',
                    'Very Active',
                  ], (v) => setState(() => _activityLevel = v!)),
                  const SizedBox(height: 16),
                  _buildSimpleDropdown(_primaryGoal, [
                    'Lose Weight',
                    'Maintenance',
                    'Build Muscle',
                  ], (v) => setState(() => _primaryGoal = v!)),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  // --- Step 6: Goals & Generation ---
  // ignore: unused_element
  Widget _buildGoalsPage() {
    return _buildStepLayout(
      progressText: '5 / 6',
      progressValue: 0.9,
      onNext: _nextPage,
      nextButtonText: 'CONTINUE',
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 24),
        child: Column(
          children: [
            Container(
              padding: const EdgeInsets.all(24),
              decoration: BoxDecoration(
                color: const Color(0xFFFFFBEB),
                borderRadius: BorderRadius.circular(32),
                border: Border.all(color: const Color(0xFFFFEEDD)),
              ),
              child: Column(
                children: [
                  Text(
                    'MEALS PER DAY',
                    style: TextStyle(
                      color: Colors.grey[500],
                      fontWeight: FontWeight.bold,
                      fontSize: 12,
                      letterSpacing: 1.2,
                    ),
                  ),
                  const SizedBox(height: 16),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: DropdownButtonHideUnderline(
                      child: DropdownButton<String>(
                        value: _mealsPerDay,
                        isExpanded: true,
                        items:
                            [
                                  '2 Meals (Lunch + Dinner)',
                                  '3 Meals (Breakfast + L + D)',
                                  '4 Meals (Snacks incl.)',
                                ]
                                .map(
                                  (e) => DropdownMenuItem(
                                    value: e,
                                    child: Text(
                                      e,
                                      style: const TextStyle(
                                        fontWeight: FontWeight.bold,
                                        fontSize: 18,
                                        color: Color(0xFF1B4332),
                                      ),
                                    ),
                                  ),
                                )
                                .toList(),
                        onChanged: (v) => setState(() => _mealsPerDay = v!),
                      ),
                    ),
                  ),
                  const SizedBox(height: 32),
                  Text(
                    _estimateDailyCalories().toString(),
                    style: const TextStyle(
                      fontFamily: 'serif',
                      fontSize: 56,
                      height: 1.0,
                      color: Color(0xFF1B4332),
                    ),
                  ),
                  const Text(
                    'kcal',
                    style: TextStyle(
                      color: Colors.grey,
                      fontSize: 16,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 12),
                  const Text(
                    'DAILY TARGET',
                    style: TextStyle(
                      color: Colors.grey,
                      fontWeight: FontWeight.bold,
                      fontSize: 12,
                      letterSpacing: 1.5,
                    ),
                  ),
                ],
              ),
            ),

            const SizedBox(height: 24),
            Container(
              padding: const EdgeInsets.all(24),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(32),
                border: Border.all(color: Colors.grey[200]!),
              ),
              child: Column(
                children: [
                  Row(
                    children: [
                      Icon(Icons.pie_chart_outline, color: Colors.grey[500]),
                      const SizedBox(width: 12),
                      Text(
                        'MACRO TRACKING',
                        style: TextStyle(
                          color: Colors.grey[500],
                          fontWeight: FontWeight.bold,
                          fontSize: 12,
                          letterSpacing: 1.2,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  Container(
                    padding: const EdgeInsets.all(4),
                    decoration: BoxDecoration(
                      color: Colors.grey[100],
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: GestureDetector(
                            onTap: () =>
                                setState(() => _macroMode = 'Adaptive'),
                            child: Container(
                              padding: const EdgeInsets.symmetric(vertical: 12),
                              decoration: BoxDecoration(
                                color: _macroMode == 'Adaptive'
                                    ? const Color(0xFF1B4332)
                                    : Colors.transparent,
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: Center(
                                child: Text(
                                  'ADAPTIVE',
                                  style: TextStyle(
                                    fontWeight: FontWeight.bold,
                                    color: _macroMode == 'Adaptive'
                                        ? Colors.white
                                        : Colors.grey[600],
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ),
                        Expanded(
                          child: GestureDetector(
                            onTap: () => setState(() => _macroMode = 'Fixed'),
                            child: Container(
                              padding: const EdgeInsets.symmetric(vertical: 12),
                              decoration: BoxDecoration(
                                color: _macroMode == 'Fixed'
                                    ? const Color(0xFF1B4332)
                                    : Colors.transparent,
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: Center(
                                child: Text(
                                  'FIXED',
                                  style: TextStyle(
                                    fontWeight: FontWeight.bold,
                                    color: _macroMode == 'Fixed'
                                        ? Colors.white
                                        : Colors.grey[600],
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),
                  Text(
                    'Adaptive adjusts remaining targets based on meals you log as eaten.',
                    style: TextStyle(
                      color: Colors.grey[500],
                      fontSize: 13,
                      height: 1.4,
                    ),
                  ),
                ],
              ),
            ),

            const SizedBox(height: 24),
            TextField(
              controller: _extraInfoController,
              decoration: InputDecoration(
                hintText:
                    "Extra info for your profile (e.g. 'Soft foods only', 'No late dinners', 'Prefers mild spices')...",
                hintStyle: TextStyle(color: Colors.grey[400]),
                filled: true,
                fillColor: const Color(0xFFF9FAFB),
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(24),
                  borderSide: BorderSide.none,
                ),
                contentPadding: const EdgeInsets.all(24),
              ),
              maxLines: 4,
            ),
            const SizedBox(height: 100), // Space for FAB/bottom bar
          ],
        ),
      ),
    );
  }

  Widget _buildConsentPage() {
    return _buildStepLayout(
      progressText: '4 / 4',
      progressValue: 1.0,
      onNext: _finishOnboarding,
      nextEnabled: _legalAccepted && !_isSubmitting,
      nextButtonText: _isSubmitting ? 'SETTING UP...' : 'BUILD MY WEEK',
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Privacy & Consent',
              style: TextStyle(
                fontFamily: 'Plus Jakarta Sans',
                fontSize: 32,
                fontWeight: FontWeight.bold,
                color: Color(0xFF1B4332),
              ),
            ),
            const SizedBox(height: 12),
            Text(
              'TadkaSync works locally by default. AI helps personalize the plan, and cloud sync stays optional.',
              style: TextStyle(
                fontSize: 16,
                color: Colors.grey[600],
                height: 1.5,
              ),
            ),
            const SizedBox(height: 24),
            _buildConsentToggleCard(
              title: 'AI PROCESSING CONSENT',
              description:
                  'Allow personalized dish generation using your pantry, diet, and health context.',
              value: _aiProcessingConsent,
              onChanged: (value) =>
                  setState(() => _aiProcessingConsent = value),
            ),
            const SizedBox(height: 16),
            _buildConsentToggleCard(
              title: 'CLOUD SYNC CONSENT',
              description:
                  'Optional: sync your profile and planning data across devices.',
              value: _cloudSyncConsent,
              onChanged: (value) => setState(() => _cloudSyncConsent = value),
            ),
            const SizedBox(height: 24),
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: const Color(0xFFF8F5F2),
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: Colors.grey[300]!),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'LEGAL VERSION ${LegalConfig.legalVersion}',
                    style: TextStyle(
                      color: Colors.grey[600],
                      fontWeight: FontWeight.bold,
                      fontSize: 11,
                      letterSpacing: 1.0,
                    ),
                  ),
                  const SizedBox(height: 12),
                  RichText(
                    text: TextSpan(
                      style: const TextStyle(
                        color: Color(0xFF1B4332),
                        fontSize: 14,
                        height: 1.5,
                      ),
                      children: [
                        const TextSpan(text: 'I agree to the '),
                        TextSpan(
                          text: 'Terms of Use',
                          style: const TextStyle(
                            fontWeight: FontWeight.bold,
                            decoration: TextDecoration.underline,
                          ),
                          recognizer: TapGestureRecognizer()
                            ..onTap = () {
                              _openLegalDoc(
                                'Terms of Use',
                                LegalConfig.termsMarkdownUrl,
                              );
                            },
                        ),
                        const TextSpan(text: ' and '),
                        TextSpan(
                          text: 'Privacy Policy',
                          style: const TextStyle(
                            fontWeight: FontWeight.bold,
                            decoration: TextDecoration.underline,
                          ),
                          recognizer: TapGestureRecognizer()
                            ..onTap = () {
                              _openLegalDoc(
                                'Privacy Policy',
                                LegalConfig.privacyMarkdownUrl,
                              );
                            },
                        ),
                        const TextSpan(text: '.'),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  CheckboxListTile(
                    contentPadding: EdgeInsets.zero,
                    value: _legalAccepted,
                    onChanged: (value) =>
                        setState(() => _legalAccepted = value ?? false),
                    title: const Text(
                      'I accept Terms and Privacy Policy',
                      style: TextStyle(fontWeight: FontWeight.w600),
                    ),
                    controlAffinity: ListTileControlAffinity.leading,
                  ),
                ],
              ),
            ),
            const SizedBox(height: 100),
          ],
        ),
      ),
    );
  }

  Widget _buildConsentToggleCard({
    required String title,
    required String description,
    required bool value,
    required ValueChanged<bool> onChanged,
  }) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: Colors.grey[300]!),
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: const TextStyle(
                    fontWeight: FontWeight.bold,
                    fontSize: 12,
                    letterSpacing: 1.0,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  description,
                  style: TextStyle(color: Colors.grey[600], fontSize: 13),
                ),
              ],
            ),
          ),
          Switch(
            value: value,
            onChanged: onChanged,
            activeThumbColor: const Color(0xFF1B4332),
          ),
        ],
      ),
    );
  }

  // --- Helpers ---

  Widget _buildSelectableCard(
    String title,
    bool isSelected,
    VoidCallback onTap,
  ) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        height: 56,
        decoration: BoxDecoration(
          color: isSelected ? const Color(0xFF1B4332) : Colors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(
            color: isSelected ? const Color(0xFF1B4332) : Colors.grey[200]!,
          ),
        ),
        child: Center(
          child: Text(
            title,
            style: TextStyle(
              fontWeight: FontWeight.bold,
              fontSize: 12,
              color: isSelected ? Colors.white : Colors.black87,
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildDropdown(
    String label,
    String value,
    List<String> items,
    ValueChanged<String?> onChanged,
  ) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: TextStyle(
            color: Colors.grey[400],
            fontWeight: FontWeight.bold,
            fontSize: 10,
            letterSpacing: 1.0,
          ),
        ),
        const SizedBox(height: 8),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(16),
          ),
          child: DropdownButtonHideUnderline(
            child: DropdownButton<String>(
              value: value,
              isExpanded: true,
              items: items
                  .map((e) => DropdownMenuItem(value: e, child: Text(e)))
                  .toList(),
              onChanged: onChanged,
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildSimpleDropdown(
    String value,
    List<String> items,
    ValueChanged<String?> onChanged,
  ) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 4),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
      ),
      child: DropdownButtonHideUnderline(
        child: DropdownButton<String>(
          value: value,
          isExpanded: true,
          items: items
              .map((e) => DropdownMenuItem(value: e, child: Text(e)))
              .toList(),
          onChanged: onChanged,
        ),
      ),
    );
  }
}

class _PulseDot extends StatelessWidget {
  const _PulseDot();

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 12,
      height: 12,
      decoration: const BoxDecoration(
        color: Colors.amber,
        shape: BoxShape.circle,
      ),
    );
  }
}

// Extra helper for dotted border
class DottedBorderPlaceholder extends StatelessWidget {
  final String text;
  const DottedBorderPlaceholder({super.key, required this.text});

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 100,
      width: double.infinity,
      decoration: const ShapeDecoration(
        shape: RoundedRectangleBorder(
          side: BorderSide(style: BorderStyle.none),
          borderRadius: BorderRadius.all(Radius.circular(20)),
        ),
      ),
      child: CustomPaint(
        painter: DottedPainter(),
        child: Center(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Icon(
                Icons.cloud_upload_outlined,
                color: Colors.grey,
                size: 30,
              ),
              const SizedBox(height: 8),
              Text(
                text,
                style: const TextStyle(
                  color: Colors.grey,
                  fontWeight: FontWeight.bold,
                  fontSize: 12,
                  letterSpacing: 1.2,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class DottedPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    var paint = Paint()
      ..color = Colors.grey[300]!
      ..strokeWidth = 2
      ..style = PaintingStyle.stroke;

    // Drawing a simple dashed RRect is complex manually, using solid for now to ensure stability
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromLTWH(0, 0, size.width, size.height),
        const Radius.circular(20),
      ),
      paint,
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

