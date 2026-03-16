import '../models/models.dart';

class HealthConditionPlan {
  final HealthCondition condition;
  final String label;
  final String title;
  final String summary;
  final String? glycemicMode;
  final String? proteinPriority;
  final String? satietyPriority;
  final String? sodiumSensitivity;
  final String? sweetBreakfastPreference;
  final List<String> planningRules;
  final List<String> maidBriefFocus;

  const HealthConditionPlan({
    required this.condition,
    required this.label,
    required this.title,
    required this.summary,
    this.glycemicMode,
    this.proteinPriority,
    this.satietyPriority,
    this.sodiumSensitivity,
    this.sweetBreakfastPreference,
    this.planningRules = const <String>[],
    this.maidBriefFocus = const <String>[],
  });
}

class HealthConditionPlanService {
  static const Map<HealthCondition, HealthConditionPlan> _plans =
      <HealthCondition, HealthConditionPlan>{
        HealthCondition.diabetes: HealthConditionPlan(
          condition: HealthCondition.diabetes,
          label: 'Diabetes plan',
          title: 'Steadier glucose, fewer spike-prone meals',
          summary:
              'Bias the planner toward lower-GI meals, better protein pairing, and less sugar-heavy breakfasts without making the menu feel clinical.',
          glycemicMode: 'Balanced',
          sweetBreakfastPreference: 'Reduce',
          planningRules: <String>[
            'Prefer lower-GI meals and stronger fiber/protein pairing.',
            'Reduce sweet breakfasts and refined-carb-heavy meal patterns.',
            'Keep lunch and dinner steady instead of spike-prone carb swings.',
          ],
          maidBriefFocus: <String>[
            'Kam meetha',
            'Chawal ya roti portion controlled',
            'Protein/fiber ke saath serve karo',
          ],
        ),
        HealthCondition.pcos: HealthConditionPlan(
          condition: HealthCondition.pcos,
          label: 'PCOS plan',
          title: 'Higher-protein, more filling meals',
          summary:
              'Bias the planner toward protein, satiety, and lower-sugar breakfast patterns so the week feels more stable and practical.',
          glycemicMode: 'Balanced',
          proteinPriority: 'High',
          satietyPriority: 'High',
          sweetBreakfastPreference: 'Reduce',
          planningRules: <String>[
            'Favor higher-protein breakfasts and lunches.',
            'Prefer more filling meals over snacky patterns.',
            'Reduce sweet breakfasts and keep carb quality steadier.',
          ],
          maidBriefFocus: <String>[
            'Protein thoda zyada rakho',
            'Meetha breakfast avoid karo',
            'Meal filling hona chahiye',
          ],
        ),
        HealthCondition.hypertension: HealthConditionPlan(
          condition: HealthCondition.hypertension,
          label: 'Hypertension plan',
          title: 'Lower-sodium, heart-friendlier weekly planning',
          summary:
              'Bias the planner away from salt-heavy dishes and toward simpler, heart-friendlier meals that still feel familiar.',
          sodiumSensitivity: 'Low Sodium',
          planningRules: <String>[
            'Downrank salty dishes, pickle-heavy meals, and heavy packaged sauces.',
            'Favor lower-sodium, heart-friendly dishes when scores are close.',
            'Keep cook briefs explicit about salt, pickle, and papad.',
          ],
          maidBriefFocus: <String>[
            'Namak kam',
            'Achar/papad optional ya avoid',
            'Heavy packaged sauces kam rakho',
          ],
        ),
      };

  static HealthConditionPlan? forCondition(HealthCondition condition) =>
      _plans[condition];

  static List<HealthConditionPlan> forConditions(
    Iterable<HealthCondition> conditions,
  ) =>
      conditions.map(forCondition).whereType<HealthConditionPlan>().toList();

  static UserProfile applyDefaults(
    UserProfile profile,
    HealthCondition condition,
  ) {
    final plan = forCondition(condition);
    if (plan == null) return profile;
    return profile.copyWith(
      glycemicMode: profile.glycemicMode ?? plan.glycemicMode,
      proteinPriority: profile.proteinPriority ?? plan.proteinPriority,
      satietyPriority: profile.satietyPriority ?? plan.satietyPriority,
      sodiumSensitivity: profile.sodiumSensitivity ?? plan.sodiumSensitivity,
      sweetBreakfastPreference:
          profile.sweetBreakfastPreference ?? plan.sweetBreakfastPreference,
    );
  }

  static UserProfile prunePreferences(UserProfile profile) {
    final hasDiabetes = profile.conditions.contains(HealthCondition.diabetes);
    final hasPcos = profile.conditions.contains(HealthCondition.pcos);
    final hasHypertension =
        profile.conditions.contains(HealthCondition.hypertension);
    final hasAnyCondition = hasDiabetes || hasPcos || hasHypertension;

    return UserProfile(
      uid: profile.uid,
      name: profile.name,
      allergens: profile.allergens,
      allergenNotes: profile.allergenNotes,
      conditions: profile.conditions,
      conditionNotes: profile.conditionNotes,
      healthReportSummary: profile.healthReportSummary,
      cuisines: profile.cuisines,
      cuisineNotes: profile.cuisineNotes,
      dietaryPreference: profile.dietaryPreference,
      customNotes: profile.customNotes,
      biometrics: profile.biometrics,
      dailyTargets: profile.dailyTargets,
      isOnboarded: profile.isOnboarded,
      credits: profile.credits,
      unlockedDishIds: profile.unlockedDishIds,
      spicePreference: profile.spicePreference,
      mealsPerDay: profile.mealsPerDay,
      likedDishes: profile.likedDishes,
      dislikedDishes: profile.dislikedDishes,
      adaptiveMacros: profile.adaptiveMacros,
      strictMedical: hasAnyCondition ? profile.strictMedical : false,
      glycemicMode: hasDiabetes || hasPcos ? profile.glycemicMode : null,
      proteinPriority: hasPcos ? profile.proteinPriority : null,
      satietyPriority: hasPcos ? profile.satietyPriority : null,
      sodiumSensitivity: hasHypertension ? profile.sodiumSensitivity : null,
      sweetBreakfastPreference:
          hasDiabetes || hasPcos ? profile.sweetBreakfastPreference : null,
      recommendationSignals: profile.recommendationSignals,
    );
  }
}
