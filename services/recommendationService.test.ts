import { describe, expect, it } from 'vitest';
import { Allergen, HealthCondition, type Dish, type UserProfile } from '../types';
import {
  rankDishesForProfile,
  rankRecommendationCandidates,
  type RecommendationCandidate,
} from './recommendationService';

const makeDish = (overrides: Partial<Dish>): Dish => ({
  id: overrides.id || crypto.randomUUID(),
  name: overrides.name || 'Dish',
  localName: overrides.localName || overrides.name || 'Dish',
  description: overrides.description || 'A balanced meal option',
  cuisine: overrides.cuisine || 'North Indian',
  type: overrides.type || 'Lunch',
  image: overrides.image || 'https://example.com/dish.png',
  macros: overrides.macros || { calories: 280, protein: 16, carbs: 22, fat: 9 },
  ingredients: overrides.ingredients || [],
  instructions: overrides.instructions || [],
  tags: overrides.tags || ['Vegetarian'],
  healthTags: overrides.healthTags || [],
  allergens: overrides.allergens || [],
  ...overrides
});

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
  ...overrides
});

describe('recommendationService', () => {
  it('ranks lunch and dinner ahead of breakfast for two meal profiles', () => {
    const ranked = rankDishesForProfile(
      [
        makeDish({ id: 'breakfast', name: 'Oats Upma', type: 'Breakfast' }),
        makeDish({ id: 'lunch', name: 'Rajma Masala', type: 'Lunch' }),
        makeDish({ id: 'dinner', name: 'Palak Paneer', type: 'Dinner' })
      ],
      makeProfile({ mealsPerDay: 2 })
    );

    expect(ranked.some((dish) => dish.type === 'Breakfast')).toBe(false);
  });

  it('allows breakfast picks when breakfast is requested explicitly', () => {
    const ranked = rankDishesForProfile(
      [
        makeDish({ id: 'breakfast', name: 'Oats Upma', type: 'Breakfast', tags: ['Vegetarian', 'Light'] }),
        makeDish({ id: 'lunch', name: 'Rajma Masala', type: 'Lunch' })
      ],
      makeProfile({ mealsPerDay: 2 }),
      { mealType: 'Breakfast' }
    );

    expect(ranked).toHaveLength(1);
    expect(ranked[0].id).toBe('breakfast');
  });

  it('prefers low GI dishes for diabetic profiles in strict mode', () => {
    const ranked = rankDishesForProfile(
      [
        makeDish({
          id: 'high-gi',
          name: 'Rice Khichdi',
          type: 'Dinner',
          glycemicIndex: 'High',
          macros: { calories: 360, protein: 12, carbs: 58, fat: 9 },
          healthTags: []
        }),
        makeDish({
          id: 'low-gi',
          name: 'Lauki Chana Dal',
          type: 'Dinner',
          glycemicIndex: 'Low',
          macros: { calories: 240, protein: 14, carbs: 24, fat: 7 },
          healthTags: ['Low GI', 'Diabetic-Friendly']
        })
      ],
      makeProfile({ conditions: [HealthCondition.Diabetes] }),
      { strictMedical: true }
    );

    expect(ranked[0].id).toBe('low-gi');
  });

  it('applies tighter glycemic preferences and sweet-breakfast reduction', () => {
    const ranked = rankDishesForProfile(
      [
        makeDish({
          id: 'sweet-oats',
          name: 'Honey Oats Bowl',
          type: 'Breakfast',
          macros: { calories: 310, protein: 10, carbs: 44, fat: 8 },
          tags: ['Vegetarian', 'Sweet Breakfast'],
          healthTags: ['Sweet'],
        }),
        makeDish({
          id: 'savory-moong',
          name: 'Moong Chilla',
          type: 'Breakfast',
          macros: { calories: 280, protein: 17, carbs: 20, fat: 9 },
          tags: ['Vegetarian', 'High Protein'],
          healthTags: ['Low GI'],
        }),
      ],
      makeProfile({
        mealsPerDay: 3,
        conditions: [HealthCondition.Diabetes],
        glycemicMode: 'Tighter Control',
        sweetBreakfastPreference: 'Reduce',
      }),
    );

    expect(ranked[0].id).toBe('savory-moong');
  });

  it('boosts higher-protein, more filling dishes for PCOS preferences', () => {
    const ranked = rankDishesForProfile(
      [
        makeDish({
          id: 'light-poha',
          name: 'Vegetable Poha',
          type: 'Lunch',
          macros: { calories: 290, protein: 7, carbs: 42, fat: 9 },
          tags: ['Vegetarian', 'Light'],
        }),
        makeDish({
          id: 'paneer-quinoa',
          name: 'Paneer Quinoa Bowl',
          type: 'Lunch',
          macros: { calories: 360, protein: 24, carbs: 26, fat: 12 },
          tags: ['Vegetarian', 'Filling'],
          healthTags: ['High Protein', 'Fiber Rich'],
        }),
      ],
      makeProfile({
        conditions: [HealthCondition.PCOS],
        proteinPriority: 'High',
        satietyPriority: 'High',
        sweetBreakfastPreference: 'Reduce',
        glycemicMode: 'Balanced',
      }),
    );

    expect(ranked[0].id).toBe('paneer-quinoa');
  });

  it('prefers lower-sodium dishes for hypertension-sensitive profiles', () => {
    const ranked = rankDishesForProfile(
      [
        makeDish({
          id: 'pickle-rice',
          name: 'Pickle Rice',
          type: 'Lunch',
          tags: ['Vegetarian', 'Salty'],
        }),
        makeDish({
          id: 'lauki-dal',
          name: 'Lauki Dal',
          type: 'Lunch',
          healthTags: ['Low Sodium', 'Heart Friendly'],
        }),
      ],
      makeProfile({
        conditions: [HealthCondition.Hypertension],
        sodiumSensitivity: 'Low Sodium',
      }),
    );

    expect(ranked[0].id).toBe('lauki-dal');
  });

  it('boosts pantry and liked dish matches', () => {
    const ranked = rankDishesForProfile(
      [
        makeDish({
          id: 'tofu',
          name: 'Tofu Stir Fry',
          type: 'Dinner',
          cuisine: 'Asian',
          primaryIngredient: 'Tofu',
          tags: ['Vegan']
        }),
        makeDish({
          id: 'paneer',
          name: 'Paneer Bhurji',
          type: 'Lunch',
          primaryIngredient: 'Paneer',
          tags: ['Vegetarian'],
          allergens: [Allergen.Dairy],
          healthTags: ['High Protein']
        })
      ],
      makeProfile({ likedDishes: ['Paneer'] }),
      { pantryStock: ['Paneer'] }
    );

    expect(ranked[0].id).toBe('paneer');
  });

  it('uses structured recommendation signals to break ties across platforms', () => {
    const ranked = rankDishesForProfile(
      [
        makeDish({
          id: 'tofu',
          name: 'Tofu Stir Fry',
          localName: 'Tofu Stir Fry',
          type: 'Dinner',
          cuisine: 'Asian',
          primaryIngredient: 'Tofu',
          tags: ['Vegan'],
          healthTags: ['High Protein']
        }),
        makeDish({
          id: 'paneer',
          name: 'Paneer Tikka Bowl',
          localName: 'Paneer Tikka Bowl',
          type: 'Dinner',
          cuisine: 'North Indian',
          primaryIngredient: 'Paneer',
          tags: ['Vegetarian'],
          healthTags: ['High Protein']
        })
      ],
      makeProfile({
        cuisines: [],
        likedDishes: [],
        recommendationSignals: {
          positiveCuisines: { 'north indian': 2 },
          positiveIngredients: { paneer: 3 },
          positiveTags: { 'high protein': 1 },
          negativeIngredients: { tofu: 3 },
          positiveMealTypes: { Dinner: 1 }
        }
      })
    );

    expect(ranked[0].id).toBe('paneer');
    expect(ranked[ranked.length - 1].id).toBe('tofu');
  });

  it('prefers trusted local sources over pinecone when scores are otherwise tied', () => {
    const ranked = rankRecommendationCandidates(
      [
        {
          dish: makeDish({
            id: 'local',
            name: 'Palak Paneer Bowl',
            localName: 'Palak Paneer Bowl',
            type: 'Dinner',
            primaryIngredient: 'Paneer',
            healthTags: ['High Protein'],
          }),
          source: 'approved',
        },
        {
          dish: makeDish({
            id: 'vector',
            name: 'Palak Paneer Plate',
            localName: 'Palak Paneer Plate',
            type: 'Dinner',
            primaryIngredient: 'Paneer',
            healthTags: ['High Protein'],
          }),
          source: 'pinecone',
        },
      ] satisfies RecommendationCandidate[],
      makeProfile(),
    );

    expect(ranked[0].dish.id).toBe('local');
    expect(ranked[1].dish.id).toBe('vector');
  });

  it('adds reason tags for pantry and must-have ingredient matches', () => {
    const ranked = rankRecommendationCandidates(
      [
        {
          dish: makeDish({
            id: 'paneer',
            name: 'Paneer Peas Masala',
            type: 'Dinner',
            primaryIngredient: 'Paneer',
            ingredients: [
              { name: 'Paneer', quantity: '200g', category: 'Dairy' },
              { name: 'Peas', quantity: '1 cup', category: 'Produce' },
            ],
          }),
          source: 'cached',
        },
        {
          dish: makeDish({
            id: 'tofu',
            name: 'Tofu Stir Fry',
            type: 'Dinner',
            cuisine: 'Asian',
            primaryIngredient: 'Tofu',
            tags: ['Vegan'],
          }),
          source: 'generated',
        },
      ] satisfies RecommendationCandidate[],
      makeProfile(),
      {
        pantryStock: ['Paneer', 'Peas'],
        mustHaveIngredients: ['Paneer'],
        prioritizePantry: true,
      },
    );

    expect(ranked[0].dish.id).toBe('paneer');
    expect(ranked[0].reasonTags).toContain('uses_pantry');
    expect(ranked[0].reasonTags).toContain('must_have_ingredient');
  });

  it('penalizes dishes that repeat the same primary ingredient too often during planning', () => {
    const ranked = rankRecommendationCandidates(
      [
        {
          dish: makeDish({
            id: 'repeat-paneer',
            name: 'Paneer Tikka Bowl',
            type: 'Lunch',
            primaryIngredient: 'Paneer',
          }),
          source: 'approved',
        },
        {
          dish: makeDish({
            id: 'fresh-tofu',
            name: 'Tofu Pepper Fry',
            type: 'Lunch',
            cuisine: 'North Indian',
            primaryIngredient: 'Tofu',
            tags: ['Vegetarian', 'High Protein'],
          }),
          source: 'cached',
        },
      ] satisfies RecommendationCandidate[],
      makeProfile(),
      {
        weeklyPrimaryIngredientUsage: { paneer: 2, tofu: 0 },
      },
    );

    expect(ranked[0].dish.id).toBe('fresh-tofu');
    expect(ranked[0].reasonTags).toContain('variety_boost');
  });
});
