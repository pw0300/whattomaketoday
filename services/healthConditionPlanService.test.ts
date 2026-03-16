import { describe, expect, it } from 'vitest';
import { HealthCondition, type UserProfile } from '../types';
import {
  applyConditionPlanDefaults,
  getActiveHealthConditionPlans,
  pruneConditionPlanPreferences,
} from './healthConditionPlanService';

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

describe('healthConditionPlanService', () => {
  it('applies diabetes defaults without overwriting explicit values', () => {
    const updated = applyConditionPlanDefaults(
      makeProfile({
        conditions: [HealthCondition.Diabetes],
        glycemicMode: 'Tighter Control',
      }),
      HealthCondition.Diabetes,
    );

    expect(updated.glycemicMode).toBe('Tighter Control');
    expect(updated.sweetBreakfastPreference).toBe('Reduce');
  });

  it('returns active plans for selected conditions only', () => {
    const plans = getActiveHealthConditionPlans(
      makeProfile({
        conditions: [HealthCondition.Diabetes, HealthCondition.PCOS],
      }),
    );

    expect(plans.map((plan) => plan.condition)).toEqual([
      HealthCondition.Diabetes,
      HealthCondition.PCOS,
    ]);
  });

  it('prunes irrelevant health preferences when conditions are removed', () => {
    const pruned = pruneConditionPlanPreferences(
      makeProfile({
        conditions: [HealthCondition.Hypertension],
        strictMedical: true,
        glycemicMode: 'Tighter Control',
        proteinPriority: 'High',
        satietyPriority: 'High',
        sodiumSensitivity: 'Low Sodium',
        sweetBreakfastPreference: 'Reduce',
      }),
    );

    expect(pruned.strictMedical).toBe(true);
    expect(pruned.sodiumSensitivity).toBe('Low Sodium');
    expect(pruned.glycemicMode).toBeUndefined();
    expect(pruned.proteinPriority).toBeUndefined();
    expect(pruned.satietyPriority).toBeUndefined();
    expect(pruned.sweetBreakfastPreference).toBeUndefined();
  });
});
