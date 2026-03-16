import { AppView, UserProfile } from '../types';
import {
  needsDiabetesPreferences,
  needsHypertensionPreferences,
  needsPcosPreferences,
} from './healthProfileService';

export type ProfileNudgeKey =
  | 'health'
  | 'strict_medical'
  | 'pantry'
  | 'favorites'
  | 'diabetes_preferences'
  | 'pcos_preferences'
  | 'hypertension_preferences';

export interface ProfileNudge {
  key: ProfileNudgeKey;
  eyebrow: string;
  title: string;
  body: string;
  cta: string;
}

interface SelectProfileNudgeInput {
  view: AppView;
  userProfile: UserProfile;
  pantryCount: number;
  approvedCount: number;
}

export const PROFILE_NUDGE_MATRIX: Record<ProfileNudgeKey, Omit<ProfileNudge, 'key'>> = {
  pantry: {
    eyebrow: 'Improve groceries',
    title: 'Add your pantry',
    body: 'Tell TadkaSync what is already at home so the plan and shopping list stop buying duplicates.',
    cta: 'Open pantry',
  },
  strict_medical: {
    eyebrow: 'Safer filtering',
    title: 'Turn on safer filtering',
    body: 'You already selected health conditions. Enable stricter filtering to avoid higher-risk meals.',
    cta: 'Enable now',
  },
  health: {
    eyebrow: 'Complete safety setup',
    title: 'Any allergies or health needs?',
    body: 'Add them now if they should shape the plan. Skip if not needed.',
    cta: 'Add safety info',
  },
  favorites: {
    eyebrow: 'Improve swaps',
    title: 'Save a couple of favorites',
    body: 'A few known likes make the next weekly plan and dish swaps much more accurate.',
    cta: 'Open profile',
  },
  diabetes_preferences: {
    eyebrow: 'Sharpen health fit',
    title: 'Set your glucose style',
    body: 'Tell TadkaSync whether you want balanced meals or tighter glycemic control, and whether sweet breakfasts should be reduced.',
    cta: 'Update health settings',
  },
  pcos_preferences: {
    eyebrow: 'Make PCOS plans smarter',
    title: 'Set protein and satiety defaults',
    body: 'A couple of PCOS-specific preferences help the planner bias toward higher-protein, more filling meals.',
    cta: 'Update health settings',
  },
  hypertension_preferences: {
    eyebrow: 'Lower-sodium planning',
    title: 'Tell us about salt sensitivity',
    body: 'If lower-sodium meals matter, set that once so the planner can stop surfacing salt-heavy options.',
    cta: 'Update health settings',
  },
};

export const selectProfileNudge = ({
  view,
  userProfile,
  pantryCount,
  approvedCount,
}: SelectProfileNudgeInput): ProfileNudge | null => {
  if ((view === AppView.Planner || view === AppView.Shopping) && pantryCount === 0) {
    return { key: 'pantry', ...PROFILE_NUDGE_MATRIX.pantry };
  }

  if (needsDiabetesPreferences(userProfile)) {
    return {
      key: 'diabetes_preferences',
      ...PROFILE_NUDGE_MATRIX.diabetes_preferences,
    };
  }

  if (needsPcosPreferences(userProfile)) {
    return {
      key: 'pcos_preferences',
      ...PROFILE_NUDGE_MATRIX.pcos_preferences,
    };
  }

  if (needsHypertensionPreferences(userProfile)) {
    return {
      key: 'hypertension_preferences',
      ...PROFILE_NUDGE_MATRIX.hypertension_preferences,
    };
  }

  if (userProfile.conditions.length > 0 && !(userProfile.strictMedical ?? false)) {
    return { key: 'strict_medical', ...PROFILE_NUDGE_MATRIX.strict_medical };
  }

  if (
    userProfile.conditions.length === 0 &&
    userProfile.allergens.length === 0 &&
    view === AppView.Planner
  ) {
    return { key: 'health', ...PROFILE_NUDGE_MATRIX.health };
  }

  if (approvedCount >= 5 && (userProfile.likedDishes?.length ?? 0) === 0) {
    return { key: 'favorites', ...PROFILE_NUDGE_MATRIX.favorites };
  }

  return null;
};
