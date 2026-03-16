import { HealthCondition, type UserProfile } from '../types';

type PlanDefaults = Pick<
  UserProfile,
  | 'glycemicMode'
  | 'proteinPriority'
  | 'satietyPriority'
  | 'sodiumSensitivity'
  | 'sweetBreakfastPreference'
>;

export interface HealthConditionPlan {
  condition: HealthCondition;
  label: string;
  title: string;
  summary: string;
  defaults: Partial<PlanDefaults>;
  planningRules: string[];
  maidBriefFocus: string[];
}

export const HEALTH_CONDITION_PLANS: Record<HealthCondition, HealthConditionPlan> = {
  [HealthCondition.Diabetes]: {
    condition: HealthCondition.Diabetes,
    label: 'Diabetes plan',
    title: 'Steadier glucose, fewer spike-prone meals',
    summary:
      'Bias the planner toward lower-GI meals, better protein pairing, and less sugar-heavy breakfasts without making the menu feel clinical.',
    defaults: {
      glycemicMode: 'Balanced',
      sweetBreakfastPreference: 'Reduce',
    },
    planningRules: [
      'Prefer lower-GI meals and better fiber/protein pairing.',
      'Reduce rice-heavy and sweet breakfast patterns unless the user opts back in.',
      'Keep lunch and dinner steady instead of high-refined-carb swings.',
    ],
    maidBriefFocus: [
      'Kam meetha',
      'Chawal ya roti portion ko controlled rakho',
      'Protein/fiber ke saath serve karo',
    ],
  },
  [HealthCondition.PCOS]: {
    condition: HealthCondition.PCOS,
    label: 'PCOS plan',
    title: 'Higher-protein, more filling meals',
    summary:
      'Bias the planner toward protein, satiety, and lower-sugar breakfast patterns so the week feels more stable and practical.',
    defaults: {
      glycemicMode: 'Balanced',
      proteinPriority: 'High',
      satietyPriority: 'High',
      sweetBreakfastPreference: 'Reduce',
    },
    planningRules: [
      'Favor higher-protein breakfasts and lunches.',
      'Prefer more filling meals over snacky or rebound-hunger patterns.',
      'Reduce sweet breakfast patterns and keep carb quality steadier.',
    ],
    maidBriefFocus: [
      'Protein thoda zyada rakho',
      'Meetha breakfast avoid karo',
      'Meal filling hona chahiye, sirf light nahi',
    ],
  },
  [HealthCondition.Hypertension]: {
    condition: HealthCondition.Hypertension,
    label: 'Hypertension plan',
    title: 'Lower-sodium, heart-friendlier weekly planning',
    summary:
      'Bias the planner away from salt-heavy dishes and toward simpler, heart-friendlier meals that still feel familiar.',
    defaults: {
      sodiumSensitivity: 'Low Sodium',
    },
    planningRules: [
      'Downrank salty dishes, pickle-heavy meals, and processed sauce patterns.',
      'Favor lower-sodium, heart-friendly dishes when scores are close.',
      'Keep the cook brief focused on namak, packaged sauces, and add-ons like papad/pickle.',
    ],
    maidBriefFocus: [
      'Namak kam',
      'Achar/papad optional ya avoid',
      'Heavy packaged sauces kam rakho',
    ],
  },
  [HealthCondition.None]: {
    condition: HealthCondition.None,
    label: 'General plan',
    title: 'Balanced weekly planning',
    summary: 'No special health plan selected.',
    defaults: {},
    planningRules: [],
    maidBriefFocus: [],
  },
};

export const getActiveHealthConditionPlans = (profile: UserProfile) =>
  profile.conditions
    .filter((condition) => condition !== HealthCondition.None)
    .map((condition) => HEALTH_CONDITION_PLANS[condition])
    .filter(Boolean);

export const applyConditionPlanDefaults = (
  profile: UserProfile,
  condition: HealthCondition,
): UserProfile => {
  const plan = HEALTH_CONDITION_PLANS[condition];
  if (!plan) {
    return profile;
  }

  return {
    ...profile,
    glycemicMode: profile.glycemicMode ?? plan.defaults.glycemicMode,
    proteinPriority: profile.proteinPriority ?? plan.defaults.proteinPriority,
    satietyPriority: profile.satietyPriority ?? plan.defaults.satietyPriority,
    sodiumSensitivity: profile.sodiumSensitivity ?? plan.defaults.sodiumSensitivity,
    sweetBreakfastPreference:
      profile.sweetBreakfastPreference ?? plan.defaults.sweetBreakfastPreference,
  };
};

export const pruneConditionPlanPreferences = (
  profile: UserProfile,
): UserProfile => {
  const hasDiabetes = profile.conditions.includes(HealthCondition.Diabetes);
  const hasPcos = profile.conditions.includes(HealthCondition.PCOS);
  const hasHypertension = profile.conditions.includes(HealthCondition.Hypertension);
  const hasAnyCondition = hasDiabetes || hasPcos || hasHypertension;

  return {
    ...profile,
    strictMedical: hasAnyCondition ? profile.strictMedical : false,
    glycemicMode: hasDiabetes || hasPcos ? profile.glycemicMode : undefined,
    proteinPriority: hasPcos ? profile.proteinPriority : undefined,
    satietyPriority: hasPcos ? profile.satietyPriority : undefined,
    sodiumSensitivity: hasHypertension ? profile.sodiumSensitivity : undefined,
    sweetBreakfastPreference:
      hasDiabetes || hasPcos ? profile.sweetBreakfastPreference : undefined,
  };
};
