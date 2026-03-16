import { HealthCondition, type UserProfile } from '../types';

const normalize = (value?: string | null) => (value || '').trim().toLowerCase();

export const hasCondition = (
  profile: UserProfile,
  condition: HealthCondition,
) => profile.conditions.includes(condition);

export const needsDiabetesPreferences = (profile: UserProfile) =>
  hasCondition(profile, HealthCondition.Diabetes) &&
  (!profile.glycemicMode || !profile.sweetBreakfastPreference);

export const needsPcosPreferences = (profile: UserProfile) =>
  hasCondition(profile, HealthCondition.PCOS) &&
  (!profile.glycemicMode ||
    !profile.proteinPriority ||
    !profile.satietyPriority ||
    !profile.sweetBreakfastPreference);

export const needsHypertensionPreferences = (profile: UserProfile) =>
  hasCondition(profile, HealthCondition.Hypertension) &&
  !profile.sodiumSensitivity;

export const prefersTighterGlycemicControl = (profile: UserProfile) =>
  normalize(profile.glycemicMode) === 'tighter control';

export const prefersHigherProtein = (profile: UserProfile) =>
  normalize(profile.proteinPriority) === 'high';

export const prefersHigherSatiety = (profile: UserProfile) =>
  normalize(profile.satietyPriority) === 'high';

export const prefersLowSodium = (profile: UserProfile) =>
  normalize(profile.sodiumSensitivity) === 'low sodium';

export const prefersReducedSweetBreakfasts = (profile: UserProfile) =>
  normalize(profile.sweetBreakfastPreference) === 'reduce';
