import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../models/models.dart';
import '../services/services.dart';
import '../state/app_state.dart';
import '../theme/app_theme.dart';
import '../config/legal.dart';
import 'reminders_screen.dart';
import 'blog_screen.dart';
import 'legal_document_screen.dart';
import 'onboarding_screen.dart';

class ProfileScreen extends StatefulWidget {
  final UserProfile? userProfile;

  const ProfileScreen({super.key, this.userProfile});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  late UserProfile _profile;
  String _selectedDietType = 'Non-Vegetarian';
  String _selectedSpice = 'Any';
  bool _medicalFiltering = false;
  String? _glycemicMode;
  String? _proteinPriority;
  String? _satietyPriority;
  String? _sodiumSensitivity;
  String? _sweetBreakfastPreference;
  final Set<HealthCondition> _selectedConditions = {};
  final Set<String> _selectedCuisines = {};
  final List<String> _mustHaveIngredients = [];

  final TextEditingController _ingredientsController = TextEditingController();
  final TextEditingController _customCuisinesController =
      TextEditingController();

  final TextEditingController _additionalInfoController =
      TextEditingController();

  // Nutrition Controllers
  final TextEditingController _caloriesController = TextEditingController(
    text: '1840',
  );
  final TextEditingController _proteinController = TextEditingController(
    text: '142',
  );
  final TextEditingController _carbsController = TextEditingController(
    text: '150',
  );
  final TextEditingController _fatController = TextEditingController(
    text: '72',
  );
  bool _isDeleting = false;

  @override
  void initState() {
    super.initState();
    final fallback = UserProfile(
      name: 'Chef',
      allergens: const [],
      allergenNotes: '',
      conditions: const [],
      conditionNotes: '',
      cuisines: const [],
      cuisineNotes: '',
      dietaryPreference: 'Any',
      customNotes: '',
      dailyTargets: Macros(protein: 120, carbs: 180, fat: 60, calories: 2000),
      isOnboarded: true,
      credits: 0,
      unlockedDishIds: const [],
    );

    _profile =
        widget.userProfile ?? context.read<AppState>().profile ?? fallback;

    _selectedDietType = _profile.dietaryPreference;
    _selectedSpice = _profile.spicePreference ?? 'Any';
    _medicalFiltering = _profile.strictMedical ?? false;
    _glycemicMode = _profile.glycemicMode;
    _proteinPriority = _profile.proteinPriority;
    _satietyPriority = _profile.satietyPriority;
    _sodiumSensitivity = _profile.sodiumSensitivity;
    _sweetBreakfastPreference = _profile.sweetBreakfastPreference;
    _selectedConditions.addAll(_profile.conditions);
    _selectedCuisines.addAll(_profile.cuisines);

    _additionalInfoController.text = _profile.customNotes;
    _caloriesController.text = _profile.dailyTargets.calories
        .toInt()
        .toString();
    _proteinController.text = _profile.dailyTargets.protein.toInt().toString();
    _carbsController.text = _profile.dailyTargets.carbs.toInt().toString();
    _fatController.text = _profile.dailyTargets.fat.toInt().toString();
  }

  @override
  void dispose() {
    _ingredientsController.dispose();
    _customCuisinesController.dispose();
    _additionalInfoController.dispose();
    _caloriesController.dispose();
    _proteinController.dispose();
    _carbsController.dispose();
    _fatController.dispose();
    super.dispose();
  }

  double _parseDouble(TextEditingController controller, double fallback) {
    return double.tryParse(controller.text.trim()) ?? fallback;
  }

  Future<void> _syncActivity() async {
    final summary = await context.read<HealthService>().fetchTodayActivity();
    if (!mounted) return;
    if (summary == null) {
      context.read<AnalyticsService>().logEvent('health_sync_failed');
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Activity permission denied')),
      );
      return;
    }
    final currentCalories = _parseDouble(
      _caloriesController,
      _profile.dailyTargets.calories,
    );
    final updatedCalories = currentCalories + summary.estimatedCalories;
    setState(() {
      _caloriesController.text = updatedCalories.round().toString();
    });
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          'Synced ${summary.steps.toStringAsFixed(0)} steps (+${summary.estimatedCalories.toStringAsFixed(0)} kcal)',
        ),
      ),
    );
    context.read<AnalyticsService>().logEvent('health_sync_complete');
  }

  Future<void> _saveProfile() async {
    final mustHave = _mustHaveIngredients.isEmpty
        ? ''
        : 'Must-have: ${_mustHaveIngredients.join(', ')}.';
    final customNotes = [
      _additionalInfoController.text.trim(),
      mustHave,
    ].where((e) => e.isNotEmpty).join(' ');

    final updated = HealthConditionPlanService.prunePreferences(UserProfile(
      uid: _profile.uid,
      name: _profile.name,
      allergens: _profile.allergens,
      allergenNotes: _profile.allergenNotes,
      conditions: _selectedConditions.toList(),
      conditionNotes: _medicalFiltering ? 'Strict Filtering On' : '',
      healthReportSummary: _profile.healthReportSummary,
      cuisines: _selectedCuisines.toList(),
      cuisineNotes: 'Spice: $_selectedSpice',
      dietaryPreference: _selectedDietType,
      customNotes: customNotes,
      biometrics: _profile.biometrics,
      dailyTargets: Macros(
        protein: _parseDouble(
          _proteinController,
          _profile.dailyTargets.protein,
        ),
        carbs: _parseDouble(_carbsController, _profile.dailyTargets.carbs),
        fat: _parseDouble(_fatController, _profile.dailyTargets.fat),
        calories: _parseDouble(
          _caloriesController,
          _profile.dailyTargets.calories,
        ),
      ),
      isOnboarded: _profile.isOnboarded,
      credits: _profile.credits,
      unlockedDishIds: _profile.unlockedDishIds,
      spicePreference: _selectedSpice,
      mealsPerDay: _profile.mealsPerDay,
      likedDishes: _profile.likedDishes,
      dislikedDishes: _profile.dislikedDishes,
      adaptiveMacros: _profile.adaptiveMacros,
      strictMedical: _medicalFiltering,
      glycemicMode: _glycemicMode,
      proteinPriority: _proteinPriority,
      satietyPriority: _satietyPriority,
      sodiumSensitivity: _sodiumSensitivity,
      sweetBreakfastPreference: _sweetBreakfastPreference,
    ));

    final appState = context.read<AppState>();
    final analytics = context.read<AnalyticsService>();
    final auth = context.read<FirebaseService>();
    final consentService = context.read<ConsentService>();
    final outbox = context.read<SyncOutboxService>();

    await appState.setProfile(updated);
    if (!mounted) return;

    analytics.logEvent('profile_save');
    final consent = await consentService.loadConsent();
    final user = auth.currentUser;
    var queuedForSync = false;
    if (user != null && consentService.canCloudSync(consent)) {
      final synced = await auth.syncStateToCloudWithResult(user.uid, {
        'profile': updated.toJson(),
      });
      if (!synced) {
        await outbox.enqueueProfileSync(updated.toJson());
        queuedForSync = true;
      }
    } else if (consentService.canCloudSync(consent)) {
      await outbox.enqueueProfileSync(updated.toJson());
      queuedForSync = true;
    }
    if (!mounted) return;

    setState(() => _profile = updated);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          queuedForSync
              ? 'Profile saved locally. Cloud sync queued.'
              : 'Profile saved',
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Scaffold(
      backgroundColor: theme.scaffoldBackgroundColor,
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Header
              _buildHeader(context),
              const SizedBox(height: 32),

              // Sections
              _buildDietaryPreferences(theme),
              const SizedBox(height: 24),
              _buildFavoriteCuisines(theme),
              const SizedBox(height: 24),
              _buildHealthConditions(theme),
              const SizedBox(height: 24),
              _buildNutritionGoals(theme),
              const SizedBox(height: 24),
              _buildSettingsLinks(theme),
              const SizedBox(height: 24),
              _buildAdditionalInfo(theme),
              const SizedBox(height: 24),
              _buildHealthReport(theme),
              const SizedBox(height: 32),
              _buildAdvancedSection(theme),

              const SizedBox(height: 80), // Bottom padding for nav bar
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _signInWithGoogle() async {
    final auth = context.read<FirebaseService>();
    final user = await auth.signInWithGoogle();
    if (user != null) {
      if (mounted) {
        setState(() {}); // Refresh UI
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Welcome, ${user.displayName ?? "Chef"}!')),
        );
      }
    }
  }

  Future<void> _signOut() async {
    await context.read<FirebaseService>().signOut();
    if (mounted) {
      setState(() {});
    }
  }

  Future<void> _openLegalDoc(String title, String url) async {
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => LegalDocumentScreen(title: title, documentUrl: url),
      ),
    );
  }

  Future<void> _deleteMyData() async {
    final auth = context.read<FirebaseService>();
    final appState = context.read<AppState>();
    final analytics = context.read<AnalyticsService>();
    final navigator = Navigator.of(context);
    final messenger = ScaffoldMessenger.of(context);

    final shouldDelete = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Delete My Data'),
        content: const Text(
          'This will delete your cloud profile and consent records, attempt account deletion, clear local data on this device, and sign you out.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('Delete'),
          ),
        ],
      ),
    );
    if (shouldDelete != true) return;

    setState(() => _isDeleting = true);

    try {
      analytics.logEvent('delete_my_data_start');
      final user = auth.currentUser ?? await auth.ensureSignedIn();
      if (user != null) {
        await auth.deleteUserProfileDoc(user.uid);
        await auth.deleteUserConsentDoc(user.uid);
        final accountDeleted = await auth.deleteCurrentUserAccount();
        if (!accountDeleted) {
          messenger.showSnackBar(
            const SnackBar(
              content: Text(
                'Data deleted. Account deletion needs recent sign-in. Please sign in again and retry.',
              ),
            ),
          );
        }
      }
      await appState.wipeAllLocalData();
      await auth.signOut();
      analytics.logEvent('delete_my_data_complete');
      if (!mounted) return;
      navigator.pushAndRemoveUntil(
        MaterialPageRoute(builder: (_) => const OnboardingScreen()),
        (route) => false,
      );
    } catch (e) {
      if (!mounted) return;
      messenger.showSnackBar(
        const SnackBar(content: Text('Delete failed. Please retry.')),
      );
    } finally {
      if (mounted) {
        setState(() => _isDeleting = false);
      }
    }
  }

  Widget _buildHeader(BuildContext context) {
    final user = context.watch<FirebaseService>().currentUser;
    final isAnonymous = user?.isAnonymous ?? true;

    final titleSection = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'TadkaSync.',
          style: TextStyle(
            fontFamily: 'Plus Jakarta Sans',
            fontWeight: FontWeight.w900,
            fontSize: 20,
            color: TadkaColors.ink900,
          ),
        ),
        const SizedBox(height: 16),
        Text(
          'MY PROFILE',
          style: Theme.of(
            context,
          ).textTheme.displayLarge?.copyWith(fontSize: 32),
        ),
        Text(
          isAnonymous
              ? 'Sign in to sync across devices'
              : 'Signed in as ${user?.displayName ?? "User"}',
          style: Theme.of(context).textTheme.bodyMedium,
        ),
      ],
    );
    final saveButton = ElevatedButton.icon(
      onPressed: _saveProfile,
      icon: const Icon(Icons.save, size: 18),
      label: const Text('SAVE'),
      style: ElevatedButton.styleFrom(
        backgroundColor: TadkaColors.ink900,
        foregroundColor: Colors.white,
        padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 12),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
      ),
    );
    final actionsSection = Column(
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            CircleAvatar(
              backgroundColor: Colors.grey[200],
              radius: 20,
              backgroundImage: !isAnonymous && user?.photoURL != null
                  ? NetworkImage(user!.photoURL!)
                  : null,
              child: !isAnonymous && user?.photoURL != null
                  ? null
                  : const Icon(Icons.person, color: TadkaColors.ink500),
            ),
            const SizedBox(width: 12),
            if (!isAnonymous)
              InkWell(
                onTap: _signOut,
                borderRadius: BorderRadius.circular(12),
                child: Container(
                  decoration: BoxDecoration(
                    border: Border.all(color: Colors.grey[300]!),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  padding: const EdgeInsets.all(8),
                  child: const Icon(
                    Icons.logout,
                    size: 20,
                    color: TadkaColors.ink500,
                  ),
                ),
              ),
          ],
        ),
        const SizedBox(height: 20),
        saveButton,
        if (isAnonymous) ...[
          const SizedBox(height: 12),
          OutlinedButton.icon(
            onPressed: _signInWithGoogle,
            icon: const Icon(
              Icons.login,
              size: 18,
            ), // Google icon ideal but using login for now
            label: const Text('SIGN IN FOR SYNC'),
            style: OutlinedButton.styleFrom(
              backgroundColor: Colors.white,
              foregroundColor: TadkaColors.ink900,
              side: const BorderSide(color: TadkaColors.ink900),
              padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 12),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(8),
              ),
            ),
          ),
        ],
      ],
    );

    return LayoutBuilder(
      builder: (context, constraints) {
        if (constraints.maxWidth < 430) {
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              titleSection,
              const SizedBox(height: 20),
              Align(alignment: Alignment.centerLeft, child: actionsSection),
            ],
          );
        }
        return Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(child: titleSection),
            const SizedBox(width: 16),
            actionsSection,
          ],
        );
      },
    );
  }
  Widget _buildSectionContainer({
    required Widget child,
    required ThemeData theme,
  }) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(24),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(
          4,
        ), // Slightly sharper corners per design
        border: Border.all(color: TadkaColors.ink900, width: 2), // Bold border
        boxShadow: [
          BoxShadow(
            color: TadkaColors.ink900.withValues(alpha: 0.1),
            offset: const Offset(4, 4),
            blurRadius: 0,
          ),
        ],
      ),
      child: child,
    );
  }

  Widget _buildSectionTitle(String title, IconData icon) {
    return Row(
      children: [
        Icon(icon, size: 20, color: TadkaColors.ink900),
        const SizedBox(width: 12),
        Text(
          title,
          style: const TextStyle(
            fontFamily: 'Plus Jakarta Sans',
            fontWeight: FontWeight.w800,
            fontSize: 14,
            letterSpacing: 1.0,
            color: TadkaColors.ink900,
          ),
        ),
      ],
    );
  }

  Widget _buildDietaryPreferences(ThemeData theme) {
    return _buildSectionContainer(
      theme: theme,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _buildSectionTitle('DIETARY PREFERENCES', Icons.restaurant_menu),
          const SizedBox(height: 24),

          _buildLabel('TYPE'),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 12,
            children: ['Vegetarian', 'Non-Vegetarian', 'Vegan', 'Any'].map((
              type,
            ) {
              final isSelected =
                  _selectedDietType.toUpperCase() == type.toUpperCase();
              return _buildChoiceChip(type, isSelected, () {
                setState(() => _selectedDietType = type);
              });
            }).toList(),
          ),

          const SizedBox(height: 24),
          _buildLabel('SPICE PREFERENCE'),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            children: ['Any', 'Mild', 'Medium', 'Hot'].map((spice) {
              final isSelected =
                  _selectedSpice.toUpperCase() == spice.toUpperCase();
              return _buildChoiceChip(spice, isSelected, () {
                setState(() => _selectedSpice = spice);
              });
            }).toList(),
          ),

          const SizedBox(height: 24),
          _buildLabel('MUST-HAVE INGREDIENTS'),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: _buildTextField(
                  controller: _ingredientsController,
                  hint: 'e.g. Chicken...',
                ),
              ),
              const SizedBox(width: 8),
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 12,
                  vertical: 14,
                ),
                decoration: BoxDecoration(
                  border: Border.all(color: Colors.grey[300]!),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: const Text('3x/wk', style: TextStyle(fontSize: 12)),
              ),
              const SizedBox(width: 8),
              _buildAddButton(
                onTap: () {
                  final text = _ingredientsController.text.trim();
                  if (text.isEmpty) return;
                  setState(() {
                    _mustHaveIngredients.add(text.toUpperCase());
                    _ingredientsController.clear();
                  });
                },
              ),
            ],
          ),
          const SizedBox(height: 12),
          if (_mustHaveIngredients.isNotEmpty)
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: _mustHaveIngredients
                  .map(
                    (item) => _buildItemTag(
                      item,
                      '3x/wk',
                      onRemove: () {
                        setState(() => _mustHaveIngredients.remove(item));
                      },
                    ),
                  )
                  .toList(),
            ),
        ],
      ),
    );
  }

  Widget _buildFavoriteCuisines(ThemeData theme) {
    return _buildSectionContainer(
      theme: theme,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _buildSectionTitle('FAVORITE CUISINES', Icons.public),
          const SizedBox(height: 24),

          Wrap(
            spacing: 8,
            runSpacing: 8,
            children:
                [
                  'North Indian',
                  'South Indian',
                  'Italian',
                  'Mexican',
                  'Thai',
                  'Chinese',
                ].map((cuisine) {
                  final isSelected = _selectedCuisines.contains(cuisine);
                  return GestureDetector(
                    onTap: () {
                      setState(() {
                        if (isSelected) {
                          _selectedCuisines.remove(cuisine);
                        } else {
                          _selectedCuisines.add(cuisine);
                        }
                      });
                    },
                    child: _buildCuisineChip(cuisine, isSelected),
                  );
                }).toList(),
          ),

          const SizedBox(height: 24),
          _buildLabel('ADD CUSTOM CUISINES'),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: _buildTextField(
                  controller: _customCuisinesController,
                  hint: 'e.g. Ethiopian...',
                ),
              ),
              const SizedBox(width: 8),
              _buildAddButton(
                onTap: () {
                  final text = _customCuisinesController.text.trim();
                  if (text.isEmpty) return;
                  setState(() {
                    _selectedCuisines.add(text);
                    _customCuisinesController.clear();
                  });
                },
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildHealthConditions(ThemeData theme) {
    final activePlans = HealthConditionPlanService.forConditions(
      _selectedConditions,
    );
    return _buildSectionContainer(
      theme: theme,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _buildSectionTitle('HEALTH CONDITIONS', Icons.health_and_safety),
          const SizedBox(height: 24),

          Column(
            children:
                [
                  HealthCondition.diabetes,
                  HealthCondition.hypertension,
                  HealthCondition.pcos,
                ].map((condition) {
                  final isChecked = _selectedConditions.contains(condition);
                  final label =
                      condition.name[0].toUpperCase() +
                      condition.name.substring(1);
                  return Container(
                    margin: const EdgeInsets.only(bottom: 8),
                    decoration: BoxDecoration(
                      border: Border.all(color: Colors.grey[200]!),
                      borderRadius: BorderRadius.circular(4),
                    ),
                    child: CheckboxListTile(
                      title: Text(
                        label,
                        style: TextStyle(
                          fontWeight: FontWeight.w600,
                          color: isChecked ? Colors.black87 : Colors.grey,
                        ),
                      ),
                      value: isChecked,
                      onChanged: (val) {
                        setState(() {
                          if (val == true) {
                            _selectedConditions.add(condition);
                            _applyConditionPlanDefaults(condition);
                          } else {
                            _selectedConditions.remove(condition);
                            _pruneConditionPlanPreferences();
                          }
                        });
                      },
                      controlAffinity: ListTileControlAffinity.trailing,
                      dense: true,
                    ),
                  );
                }).toList(),
          ),

          if (activePlans.isNotEmpty) ...[
            const SizedBox(height: 16),
            ...activePlans.map(
              (plan) => Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: _buildConditionPlanCard(plan),
              ),
            ),
          ],

          const SizedBox(height: 24),
          _buildLabel('STRICT MEDICAL FILTERING'),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: InkWell(
                  onTap: () => setState(() => _medicalFiltering = true),
                  child: Container(
                    padding: const EdgeInsets.symmetric(vertical: 12),
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: _medicalFiltering ? Colors.blue : Colors.white,
                      border: Border.all(color: Colors.grey[300]!),
                    ),
                    child: Text(
                      'ON',
                      style: TextStyle(
                        fontWeight: FontWeight.bold,
                        color: _medicalFiltering ? Colors.white : Colors.grey,
                      ),
                    ),
                  ),
                ),
              ),
              Expanded(
                child: InkWell(
                  onTap: () => setState(() => _medicalFiltering = false),
                  child: Container(
                    padding: const EdgeInsets.symmetric(vertical: 12),
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: !_medicalFiltering
                          ? Colors.blue[600]
                          : Colors.white,
                      border: Border.all(color: Colors.grey[300]!),
                    ),
                    child: Text(
                      'OFF',
                      style: TextStyle(
                        fontWeight: FontWeight.bold,
                        color: !_medicalFiltering ? Colors.white : Colors.grey,
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            'Filters high-risk dishes for selected conditions when enabled.',
            style: theme.textTheme.bodySmall?.copyWith(
              fontSize: 10,
              fontStyle: FontStyle.italic,
            ),
          ),
          if (_selectedConditions.contains(HealthCondition.diabetes) ||
              _selectedConditions.contains(HealthCondition.pcos)) ...[
            const SizedBox(height: 24),
            _buildLabel('GLYCEMIC MODE'),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                _buildChoiceChip(
                  'Balanced',
                  _glycemicMode == 'Balanced',
                  () => setState(() => _glycemicMode = 'Balanced'),
                ),
                _buildChoiceChip(
                  'Tighter Control',
                  _glycemicMode == 'Tighter Control',
                  () => setState(() => _glycemicMode = 'Tighter Control'),
                ),
              ],
            ),
          ],
          if (_selectedConditions.contains(HealthCondition.pcos)) ...[
            const SizedBox(height: 24),
            _buildLabel('PROTEIN PRIORITY'),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                _buildChoiceChip(
                  'Normal',
                  _proteinPriority == 'Normal',
                  () => setState(() => _proteinPriority = 'Normal'),
                ),
                _buildChoiceChip(
                  'High',
                  _proteinPriority == 'High',
                  () => setState(() => _proteinPriority = 'High'),
                ),
              ],
            ),
            const SizedBox(height: 20),
            _buildLabel('SATIETY PRIORITY'),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                _buildChoiceChip(
                  'Normal',
                  _satietyPriority == 'Normal',
                  () => setState(() => _satietyPriority = 'Normal'),
                ),
                _buildChoiceChip(
                  'High',
                  _satietyPriority == 'High',
                  () => setState(() => _satietyPriority = 'High'),
                ),
              ],
            ),
          ],
          if (_selectedConditions.contains(HealthCondition.diabetes) ||
              _selectedConditions.contains(HealthCondition.pcos)) ...[
            const SizedBox(height: 24),
            _buildLabel('SWEET BREAKFASTS'),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                _buildChoiceChip(
                  'Allow',
                  _sweetBreakfastPreference == 'Allow',
                  () => setState(() => _sweetBreakfastPreference = 'Allow'),
                ),
                _buildChoiceChip(
                  'Reduce',
                  _sweetBreakfastPreference == 'Reduce',
                  () => setState(() => _sweetBreakfastPreference = 'Reduce'),
                ),
              ],
            ),
          ],
          if (_selectedConditions.contains(HealthCondition.hypertension)) ...[
            const SizedBox(height: 24),
            _buildLabel('SODIUM SENSITIVITY'),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                _buildChoiceChip(
                  'Normal',
                  _sodiumSensitivity == 'Normal',
                  () => setState(() => _sodiumSensitivity = 'Normal'),
                ),
                _buildChoiceChip(
                  'Low Sodium',
                  _sodiumSensitivity == 'Low Sodium',
                  () => setState(() => _sodiumSensitivity = 'Low Sodium'),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildConditionPlanCard(HealthConditionPlan plan) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: const Color(0xFFF8F5F2),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: Colors.grey[200]!),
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
              fontWeight: FontWeight.w800,
              fontSize: 16,
              color: Color(0xFF1B4332),
            ),
          ),
          const SizedBox(height: 6),
          Text(
            plan.summary,
            style: TextStyle(color: Colors.grey[700], height: 1.45),
          ),
          const SizedBox(height: 10),
          ...plan.planningRules.map(
            (rule) => Padding(
              padding: const EdgeInsets.only(bottom: 4),
              child: Text(
                '\u2022 $rule',
                style: TextStyle(color: Colors.grey[700], height: 1.4),
              ),
            ),
          ),
          const SizedBox(height: 12),
          Align(
            alignment: Alignment.centerLeft,
            child: OutlinedButton(
              onPressed: () {
                setState(() => _applyConditionPlanDefaults(plan.condition));
              },
              child: const Text('APPLY PLAN DEFAULTS'),
            ),
          ),
        ],
      ),
    );
  }

  void _applyConditionPlanDefaults(HealthCondition condition) {
    final draftProfile = _profile.copyWith(
      conditions: _selectedConditions.toList(growable: false),
      glycemicMode: _glycemicMode,
      proteinPriority: _proteinPriority,
      satietyPriority: _satietyPriority,
      sodiumSensitivity: _sodiumSensitivity,
      sweetBreakfastPreference: _sweetBreakfastPreference,
    );
    final updated = HealthConditionPlanService.applyDefaults(
      draftProfile,
      condition,
    );
    _glycemicMode = updated.glycemicMode;
    _proteinPriority = updated.proteinPriority;
    _satietyPriority = updated.satietyPriority;
    _sodiumSensitivity = updated.sodiumSensitivity;
    _sweetBreakfastPreference = updated.sweetBreakfastPreference;
  }

  void _pruneConditionPlanPreferences() {
    final draftProfile = _profile.copyWith(
      conditions: _selectedConditions.toList(growable: false),
      strictMedical: _medicalFiltering,
      glycemicMode: _glycemicMode,
      proteinPriority: _proteinPriority,
      satietyPriority: _satietyPriority,
      sodiumSensitivity: _sodiumSensitivity,
      sweetBreakfastPreference: _sweetBreakfastPreference,
    );
    final updated = HealthConditionPlanService.prunePreferences(draftProfile);
    _medicalFiltering = updated.strictMedical ?? false;
    _glycemicMode = updated.glycemicMode;
    _proteinPriority = updated.proteinPriority;
    _satietyPriority = updated.satietyPriority;
    _sodiumSensitivity = updated.sodiumSensitivity;
    _sweetBreakfastPreference = updated.sweetBreakfastPreference;
  }

  Widget _buildNutritionGoals(ThemeData theme) {
    return _buildSectionContainer(
      theme: theme,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(
                Icons.track_changes,
                color: Colors.purple[400],
              ), // Custom purple icon
              const SizedBox(width: 12),
              Text(
                'NUTRITION GOALS',
                style: TextStyle(
                  fontFamily: 'Plus Jakarta Sans',
                  fontWeight: FontWeight.w800,
                  fontSize: 14,
                  letterSpacing: 1.0,
                  color: Colors.purple[400],
                ),
              ),
            ],
          ),
          const SizedBox(height: 24),

          Row(
            children: [
              Expanded(
                child: _buildNutritionInput('CALORIES', _caloriesController),
              ),
              const SizedBox(width: 16),
              Expanded(
                child: _buildNutritionInput('PROTEIN (G)', _proteinController),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(
                child: _buildNutritionInput('CARBS (G)', _carbsController),
              ),
              const SizedBox(width: 16),
              Expanded(child: _buildNutritionInput('FAT (G)', _fatController)),
            ],
          ),
          const SizedBox(height: 16),
          OutlinedButton.icon(
            onPressed: _syncActivity,
            icon: const Icon(Icons.directions_run),
            label: const Text('Sync Activity'),
          ),
        ],
      ),
    );
  }

  Widget _buildSettingsLinks(ThemeData theme) {
    return _buildSectionContainer(
      theme: theme,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _buildSectionTitle('APP SETTINGS', Icons.settings),
          const SizedBox(height: 8),
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: const Icon(Icons.notifications),
            title: const Text('Reminders'),
            subtitle: const Text('Meal, pantry, and defrost alerts'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () {
              context.read<AnalyticsService>().logEvent('reminders_open');
              Navigator.of(context).push(
                MaterialPageRoute(builder: (_) => const RemindersScreen()),
              );
            },
          ),
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: const Icon(Icons.auto_stories_outlined),
            title: const Text('The Journal'),
            subtitle: const Text('Kitchen guides and nutrition tips'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () {
              context.read<AnalyticsService>().logEvent('blog_open');
              Navigator.of(
                context,
              ).push(MaterialPageRoute(builder: (_) => const BlogScreen()));
            },
          ),
          const Divider(height: 24),
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: const Icon(Icons.privacy_tip_outlined),
            title: const Text('Privacy Policy'),
            subtitle: const Text('View current privacy terms'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () {
              _openLegalDoc('Privacy Policy', LegalConfig.privacyMarkdownUrl);
            },
          ),
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: const Icon(Icons.description_outlined),
            title: const Text('Terms of Use'),
            subtitle: const Text('Legal version ${LegalConfig.legalVersion}'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () {
              _openLegalDoc('Terms of Use', LegalConfig.termsMarkdownUrl);
            },
          ),
        ],
      ),
    );
  }

  Widget _buildAdditionalInfo(ThemeData theme) {
    return _buildSectionContainer(
      theme: theme,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _buildSectionTitle('ADDITIONAL INFO', Icons.description),
          const SizedBox(height: 24),
          _buildTextField(
            controller: _additionalInfoController,
            hint: 'Any extra information you\'d like saved...',
            maxLines: 3,
          ),
        ],
      ),
    );
  }

  Widget _buildHealthReport(ThemeData theme) {
    return _buildSectionContainer(
      theme: theme,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _buildSectionTitle('HEALTH REPORT', Icons.assignment),
          const SizedBox(height: 24),
          OutlinedButton.icon(
            onPressed: () {},
            icon: const Icon(
              Icons.upload_file,
              size: 18,
              color: TadkaColors.ink900,
            ),
            label: const Text(
              'UPLOAD REPORT',
              style: TextStyle(
                color: TadkaColors.ink900,
                fontWeight: FontWeight.bold,
              ),
            ),
            style: OutlinedButton.styleFrom(
              padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 16),
              side: const BorderSide(color: Colors.grey),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(4),
              ),
            ),
          ),
          const SizedBox(height: 8),
          Text(
            'No data. Upload a fake medical report (image) to test.',
            style: TextStyle(
              fontFamily: 'monospace',
              fontSize: 11,
              color: Colors.grey[600],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildAdvancedSection(ThemeData theme) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(24),
      decoration: BoxDecoration(
        color: const Color(0xFFFFF1F2), // Light Red/Pink bg
        borderRadius: BorderRadius.circular(4),
        border: Border.all(color: Colors.red[100]!),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Row(
            children: [
              Icon(Icons.warning, size: 20, color: Colors.red),
              SizedBox(width: 12),
              Text(
                'ADVANCED',
                style: TextStyle(
                  fontFamily: 'Plus Jakarta Sans',
                  fontWeight: FontWeight.w800,
                  fontSize: 14,
                  letterSpacing: 1.0,
                  color: Colors.red,
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Text(
            'Factory reset will wipe all local data including preferences, pantry stock, and meal plans.',
            style: TextStyle(color: Colors.red[400], fontSize: 12, height: 1.5),
          ),
          const SizedBox(height: 16),
          SizedBox(
            width: double.infinity,
            child: FilledButton(
              onPressed: _isDeleting ? null : _deleteMyData,
              style: FilledButton.styleFrom(
                backgroundColor: Colors.red[600],
                foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(vertical: 16),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(4),
                ),
              ),
              child: Text(
                _isDeleting ? 'DELETING...' : 'DELETE MY DATA',
                style: const TextStyle(fontWeight: FontWeight.bold),
              ),
            ),
          ),
          const SizedBox(height: 12),
          SizedBox(
            width: double.infinity,
            child: OutlinedButton(
              onPressed: () {},
              style: OutlinedButton.styleFrom(
                foregroundColor: Colors.red,
                side: const BorderSide(color: Colors.red),
                padding: const EdgeInsets.symmetric(vertical: 16),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(4),
                ),
              ),
              child: const Text(
                'FACTORY RESET',
                style: TextStyle(fontWeight: FontWeight.bold),
              ),
            ),
          ),
        ],
      ),
    );
  }

  // --- Helper Widgets ---

  Widget _buildLabel(String text) {
    return Text(
      text,
      style: const TextStyle(
        fontSize: 10,
        fontWeight: FontWeight.w900,
        letterSpacing: 1.2,
        color: Color(0xFF9CA3AF), // Grey 400
      ),
    );
  }

  Widget _buildChoiceChip(String label, bool selected, VoidCallback onTap) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        decoration: BoxDecoration(
          color: selected ? TadkaColors.ink900 : Colors.white,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(
            color: selected ? TadkaColors.ink900 : Colors.grey[200]!,
          ),
        ),
        child: Text(
          label.toUpperCase(),
          style: TextStyle(
            color: selected ? Colors.white : Colors.grey[400],
            fontWeight: FontWeight.bold,
            fontSize: 11,
          ),
        ),
      ),
    );
  }

  Widget _buildCuisineChip(String label, bool selected) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
      decoration: BoxDecoration(
        color: selected ? TadkaColors.yellow : Colors.white,
        borderRadius: BorderRadius.circular(4),
        border: Border.all(
          color: selected ? TadkaColors.ink900 : Colors.grey[100]!,
        ),
        boxShadow: selected
            ? [
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.1),
                  offset: const Offset(0, 2),
                  blurRadius: 4,
                ),
              ]
            : null,
      ),
      child: Text(
        label.toUpperCase(),
        style: const TextStyle(
          color: TadkaColors.ink900,
          fontWeight: FontWeight.bold,
          fontSize: 11,
        ),
      ),
    );
  }

  Widget _buildTextField({
    required TextEditingController controller,
    required String hint,
    int maxLines = 1,
  }) {
    return TextField(
      controller: controller,
      maxLines: maxLines,
      style: const TextStyle(fontSize: 14),
      decoration: InputDecoration(
        hintText: hint,
        hintStyle: TextStyle(color: Colors.grey[400], fontSize: 14),
        contentPadding: const EdgeInsets.all(16),
        enabledBorder: OutlineInputBorder(
          borderSide: BorderSide(color: Colors.grey[300]!),
          borderRadius: BorderRadius.circular(8),
        ),
        focusedBorder: OutlineInputBorder(
          borderSide: const BorderSide(color: TadkaColors.ink900),
          borderRadius: BorderRadius.circular(8),
        ),
        filled: true,
        fillColor: Colors.white,
      ),
    );
  }

  Widget _buildAddButton({VoidCallback? onTap}) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(8),
      child: Container(
        height: 48,
        width: 48,
        decoration: BoxDecoration(
          color: TadkaColors.ink900,
          borderRadius: BorderRadius.circular(8),
        ),
        child: const Icon(Icons.add, color: Colors.white),
      ),
    );
  }

  Widget _buildItemTag(
    String label,
    String subLabel, {
    Color color = TadkaColors.yellow,
    VoidCallback? onRemove,
  }) {
    return Container(
      padding: const EdgeInsets.only(left: 12, right: 8, top: 4, bottom: 4),
      decoration: BoxDecoration(
        color: color,
        border: Border.all(color: TadkaColors.ink900, width: 1.5),
        borderRadius: BorderRadius.circular(4),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            '$label ',
            style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 11),
          ),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 2),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(2),
              border: Border.all(color: TadkaColors.ink900),
            ),
            child: Text(
              subLabel,
              style: const TextStyle(fontSize: 9, fontWeight: FontWeight.bold),
            ),
          ),
          const SizedBox(width: 4),
          GestureDetector(
            onTap: onRemove,
            child: const Icon(Icons.close, size: 14),
          ),
        ],
      ),
    );
  }

  Widget _buildNutritionInput(String label, TextEditingController controller) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _buildLabel(label),
        const SizedBox(height: 8),
        Container(
          decoration: BoxDecoration(
            border: Border.all(color: Colors.grey[200]!),
            borderRadius: BorderRadius.circular(4),
          ),
          child: Row(
            children: [
              Expanded(
                child: TextField(
                  controller: controller,
                  textAlign: TextAlign.center,
                  keyboardType: TextInputType.number,
                  style: const TextStyle(fontWeight: FontWeight.bold),
                  decoration: const InputDecoration(
                    border: InputBorder.none,
                    contentPadding: EdgeInsets.symmetric(vertical: 12),
                  ),
                ),
              ),
              Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(
                    Icons.keyboard_arrow_up,
                    size: 16,
                    color: Colors.grey[400],
                  ),
                  Icon(
                    Icons.keyboard_arrow_down,
                    size: 16,
                    color: Colors.grey[400],
                  ),
                ],
              ),
              const SizedBox(width: 4),
            ],
          ),
        ),
      ],
    );
  }
}

