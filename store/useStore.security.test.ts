import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '../constants';
import { useStore } from './useStore';
import { Allergen, HealthCondition, UserProfile } from '../types';

const flushPersist = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('useStore security persistence', () => {
  beforeEach(() => {
    localStorage.clear();
    useStore.setState({
      userProfile: null,
      approvedDishes: [],
      availableDishes: [],
      weeklyPlan: [],
      pantryStock: [],
    });
  });

  it('redacts PHI fields before writing profile to localStorage', async () => {
    const profile: UserProfile = {
      name: 'Test User',
      allergens: [Allergen.Dairy],
      allergenNotes: 'No dairy ever',
      conditions: [HealthCondition.Diabetes],
      conditionNotes: 'Type 2',
      healthReportSummary: 'A1C elevated',
      cuisines: ['North Indian'],
      cuisineNotes: 'Less oil',
      dietaryPreference: 'Vegetarian',
      customNotes: 'No sugar',
      spicePreference: 'Mild',
      mustHaveIngredients: [{ name: 'Dal', frequencyPerWeek: 3 }],
      adaptiveMacros: true,
      strictMedical: true,
      additionalNotes: 'Hospital ward',
      biometrics: {
        age: 42,
        gender: 'Female',
        weight: 65,
        height: 162,
        activityLevel: 'Light',
        goal: 'Maintain',
      },
      dailyTargets: { protein: 90, carbs: 120, fat: 45, calories: 1600 },
      isOnboarded: true,
      likedDishes: ['Khichdi'],
      dislikedDishes: ['Pakora'],
    };

    useStore.getState().setUserProfile(profile);
    await flushPersist();

    const raw = localStorage.getItem(STORAGE_KEYS.PROFILE);
    expect(raw).toBeTruthy();

    const parsed = JSON.parse(raw as string) as { state: { userProfile: UserProfile } };
    const persisted = parsed.state.userProfile;

    expect(persisted.allergens).toEqual([]);
    expect(persisted.conditions).toEqual([]);
    expect(persisted.healthReportSummary).toBe('');
    expect(persisted.customNotes).toBe('');
    expect(persisted.additionalNotes).toBe('');
    expect(persisted.mustHaveIngredients).toEqual([]);
    expect(persisted.biometrics).toBeUndefined();
    expect(persisted.likedDishes).toEqual([]);
    expect(persisted.dislikedDishes).toEqual([]);
  });
});
