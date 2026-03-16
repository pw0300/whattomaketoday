import '../models/models.dart';

class ProfileNudge {
  final String key;
  final String eyebrow;
  final String title;
  final String body;
  final String cta;

  const ProfileNudge({
    required this.key,
    required this.eyebrow,
    required this.title,
    required this.body,
    required this.cta,
  });
}

const Map<String, ProfileNudge> kProfileNudgeMatrix = {
  'pantry': ProfileNudge(
    key: 'pantry',
    eyebrow: 'Improve groceries',
    title: 'Add your pantry',
    body:
        'Tell TadkaSync what is already at home so the plan and shopping list stop buying duplicates.',
    cta: 'Open pantry',
  ),
  'strict_medical': ProfileNudge(
    key: 'strict_medical',
    eyebrow: 'Safer filtering',
    title: 'Turn on safer filtering',
    body:
        'You already selected health conditions. Enable stricter filtering to avoid higher-risk meals.',
    cta: 'Enable now',
  ),
  'health': ProfileNudge(
    key: 'health',
    eyebrow: 'Complete safety setup',
    title: 'Any allergies or health needs?',
    body: 'Add them now if they should shape the plan. Skip if not needed.',
    cta: 'Add safety info',
  ),
  'favorites': ProfileNudge(
    key: 'favorites',
    eyebrow: 'Improve swaps',
    title: 'Save a couple of favorites',
    body:
        'A few known likes make the next weekly plan and dish swaps much more accurate.',
    cta: 'Open profile',
  ),
  'diabetes_preferences': ProfileNudge(
    key: 'diabetes_preferences',
    eyebrow: 'Sharpen health fit',
    title: 'Set your glucose style',
    body:
        'Tell TadkaSync if you want tighter glycemic control and fewer sweet breakfasts.',
    cta: 'Update health settings',
  ),
  'pcos_preferences': ProfileNudge(
    key: 'pcos_preferences',
    eyebrow: 'Make PCOS plans smarter',
    title: 'Set protein and satiety defaults',
    body:
        'A couple of PCOS-specific preferences help the planner bias toward higher-protein, more filling meals.',
    cta: 'Update health settings',
  ),
  'hypertension_preferences': ProfileNudge(
    key: 'hypertension_preferences',
    eyebrow: 'Lower-sodium planning',
    title: 'Tell us about salt sensitivity',
    body:
        'If lower-sodium meals matter, set that once so the planner can stop surfacing salt-heavy options.',
    cta: 'Update health settings',
  ),
};

bool _needsDiabetesPreferences(UserProfile userProfile) {
  return userProfile.conditions.contains(HealthCondition.diabetes) &&
      ((userProfile.glycemicMode ?? '').isEmpty ||
          (userProfile.sweetBreakfastPreference ?? '').isEmpty);
}

bool _needsPcosPreferences(UserProfile userProfile) {
  return userProfile.conditions.contains(HealthCondition.pcos) &&
      ((userProfile.glycemicMode ?? '').isEmpty ||
          (userProfile.proteinPriority ?? '').isEmpty ||
          (userProfile.satietyPriority ?? '').isEmpty ||
          (userProfile.sweetBreakfastPreference ?? '').isEmpty);
}

bool _needsHypertensionPreferences(UserProfile userProfile) {
  return userProfile.conditions.contains(HealthCondition.hypertension) &&
      (userProfile.sodiumSensitivity ?? '').isEmpty;
}

ProfileNudge? selectProfileNudge({
  required AppView view,
  required UserProfile userProfile,
  required int pantryCount,
  required int approvedCount,
}) {
  if ((view == AppView.planner || view == AppView.shopping) &&
      pantryCount == 0) {
    return kProfileNudgeMatrix['pantry'];
  }

  if (_needsDiabetesPreferences(userProfile)) {
    return kProfileNudgeMatrix['diabetes_preferences'];
  }

  if (_needsPcosPreferences(userProfile)) {
    return kProfileNudgeMatrix['pcos_preferences'];
  }

  if (_needsHypertensionPreferences(userProfile)) {
    return kProfileNudgeMatrix['hypertension_preferences'];
  }

  if (userProfile.conditions.isNotEmpty &&
      !(userProfile.strictMedical ?? false)) {
    return kProfileNudgeMatrix['strict_medical'];
  }

  if (userProfile.conditions.isEmpty &&
      userProfile.allergens.isEmpty &&
      view == AppView.planner) {
    return kProfileNudgeMatrix['health'];
  }

  if (approvedCount >= 5 && (userProfile.likedDishes?.length ?? 0) == 0) {
    return kProfileNudgeMatrix['favorites'];
  }

  return null;
}
