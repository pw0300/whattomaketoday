import { describe, expect, it } from 'vitest';
import { AppView, HealthCondition, type UserProfile } from '../types';
import { selectProfileNudge } from './profileNudgeService';

const makeProfile = (overrides: Partial<UserProfile> = {}): UserProfile => ({
  name: 'Tester',
  allergens: [],
  allergenNotes: '',
  conditions: [],
  conditionNotes: '',
  cuisines: ['North Indian'],
  cuisineNotes: '',
  dietaryPreference: 'Vegetarian',
  customNotes: '',
  dailyTargets: { calories: 1700, protein: 90, carbs: 140, fat: 45 },
  isOnboarded: true,
  mealsPerDay: 2,
  ...overrides,
});

describe('profileNudgeService', () => {
  it('nudges for diabetes preferences before generic strict medical nudges', () => {
    const nudge = selectProfileNudge({
      view: AppView.Planner,
      userProfile: makeProfile({
        conditions: [HealthCondition.Diabetes],
        strictMedical: true,
      }),
      pantryCount: 2,
      approvedCount: 0,
    });

    expect(nudge?.key).toBe('diabetes_preferences');
  });

  it('nudges for PCOS preferences when protein and satiety settings are missing', () => {
    const nudge = selectProfileNudge({
      view: AppView.Planner,
      userProfile: makeProfile({
        conditions: [HealthCondition.PCOS],
        glycemicMode: 'Balanced',
      }),
      pantryCount: 2,
      approvedCount: 0,
    });

    expect(nudge?.key).toBe('pcos_preferences');
  });

  it('nudges for sodium sensitivity when hypertension is selected', () => {
    const nudge = selectProfileNudge({
      view: AppView.Planner,
      userProfile: makeProfile({
        conditions: [HealthCondition.Hypertension],
      }),
      pantryCount: 2,
      approvedCount: 0,
    });

    expect(nudge?.key).toBe('hypertension_preferences');
  });
});
