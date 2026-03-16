import { describe, expect, it } from 'vitest';
import type { UserProfile } from '../types';
import {
  assessRetrievalQuality,
  buildExpandedSearchPlan,
  getRecommendationNamespaces,
  inferRecommendedMealType,
  rerankRetrievedMatches,
  scoreRetrievedMetadataQuality,
} from './pineconeService';

const makeProfile = (overrides: Partial<UserProfile> = {}): UserProfile => ({
  name: 'Planner',
  allergens: [],
  allergenNotes: '',
  conditions: [],
  conditionNotes: '',
  cuisines: ['North Indian'],
  cuisineNotes: '',
  dietaryPreference: 'Vegetarian',
  customNotes: '',
  dailyTargets: { calories: 1700, protein: 90, carbs: 150, fat: 45 },
  isOnboarded: true,
  mealsPerDay: 2,
  mustHaveIngredients: [{ name: 'Paneer', frequencyPerWeek: 3 }],
  ...overrides,
});

describe('pineconeService helpers', () => {
  it('builds the fixed recommendation query ladder in the expected order', () => {
    const plan = buildExpandedSearchPlan('weeknight dinner ideas', makeProfile(), {
      mealType: 'Dinner',
      sessionContext: 'Need dinners that use pantry spinach this week',
    });

    expect(plan.map((entry) => entry.queryVariant)).toEqual([
      'base_intent',
      'profile_enriched',
      'pantry_aware',
      'planner_slot',
      'cuisine_fallback',
      'broad_diet_fallback',
    ]);
    expect(plan[0].namespace).toBe('dishes');
    expect(plan[3].query.toLowerCase()).toContain('dinner');
  });

  it('uses the clean namespace first and keeps configured legacy namespaces as fallback', () => {
    expect(getRecommendationNamespaces()).toEqual([
      'dishes',
      'dishes_legacy_202603121325',
    ]);
  });

  it('infers a breakfast meal type from real dish signals even when metadata uses generic type', () => {
    expect(inferRecommendedMealType({
      name: 'Appam with Vegetable Stew',
      type: 'dish',
      tags: ['South Indian', 'Vegetarian'],
      description: 'A light fermented rice pancake breakfast served with coconut vegetable stew.',
    })).toBe('Breakfast');
  });

  it('scores curated complete metadata above generic noisy rows', () => {
    const curatedScore = scoreRetrievedMetadataQuality({
      name: 'Matar Paneer',
      type: 'Lunch',
      cuisine: 'North Indian',
      description: 'Classic North Indian curry with paneer and peas in a tomato onion gravy.',
      primaryIngredient: 'Paneer',
      tags: ['Vegetarian', 'High Protein'],
      healthTags: ['High Protein'],
      ingredients: ['Paneer', 'Peas', 'Tomato', 'Onion'],
      text: 'Matar Paneer is a classic North Indian lunch and dinner curry with paneer, peas, tomato, and onion gravy.',
      seededBy: 'curated_reference_catalog',
    });

    const noisyScore = scoreRetrievedMetadataQuality({
      name: 'South Indian Flavor Explosion',
      type: 'dish',
      description: 'Recipes and ideas for dinner meals.',
      tags: ['Recipes'],
    });

    expect(curatedScore).toBeGreaterThan(0.8);
    expect(noisyScore).toBeLessThan(0.3);
  });

  it('scores complete open-reference rows above noisy legacy-style rows', () => {
    const openScore = scoreRetrievedMetadataQuality({
      name: 'Pad Thai',
      type: 'Dinner',
      cuisine: 'Thai',
      description: 'Thai dinner dish centered on rice noodles with classic pantry aromatics.',
      primaryIngredient: 'Rice Noodles',
      tags: ['Non-Veg'],
      healthTags: ['Balanced Meal'],
      ingredients: ['Rice Noodles', 'Chicken', 'Eggs', 'Bean Sprouts'],
      text: 'Pad Thai is a Thai dinner dish built around rice noodles, chicken, egg, and bean sprouts.',
      seededBy: 'open_reference_catalog',
    });

    const noisyScore = scoreRetrievedMetadataQuality({
      name: 'Dinner Recipe Series',
      type: 'dish',
      description: 'Recipe ideas for meals.',
      tags: ['Recipes'],
    });

    expect(openScore).toBeGreaterThan(0.75);
    expect(noisyScore).toBeLessThan(0.3);
  });

  it('marks sparse low-scoring retrieval results as weak', () => {
    const quality = assessRetrievalQuality([
      { id: 'a', score: 0.49, metadata: { cuisine: 'North Indian', primaryIngredient: 'Paneer' } },
      { id: 'b', score: 0.44, metadata: { cuisine: 'North Indian', primaryIngredient: 'Paneer' } },
    ], { minResults: 4 });

    expect(quality.isWeak).toBe(true);
    expect(quality.shouldWidenQuery).toBe(true);
  });

  it('marks noisy generic retrieval results as weak even when the scores look medium', () => {
    const quality = assessRetrievalQuality([
      {
        id: 'a',
        score: 0.79,
        metadata: {
          name: 'South Indian Flavor Explosion',
          type: 'dish',
          description: 'Recipe ideas for meals.',
        },
      },
      {
        id: 'b',
        score: 0.76,
        metadata: {
          name: 'Dinner Recipe Series: Kofta Curry, Pulao, and Paratha',
          type: 'dish',
          description: 'Recipe series with many meal ideas.',
        },
      },
      {
        id: 'c',
        score: 0.74,
        metadata: {
          name: 'Variety Rice Recipes',
          type: 'dish',
          description: 'Rice dishes and meal ideas.',
        },
      },
    ], { minResults: 3 });

    expect(quality.averageMetadataQuality).toBeLessThan(0.35);
    expect(quality.isWeak).toBe(true);
    expect(quality.shouldWidenQuery).toBe(true);
  });

  it('reranks a curated breakfast record above a generic south indian dish for breakfast queries', () => {
    const reranked = rerankRetrievedMatches([
      {
        id: 'generic',
        score: 0.82,
        metadata: {
          name: 'South Indian Flavor Explosion',
          type: 'dish',
          cuisine: 'South Indian',
          description: 'Recipes and ideas for different dishes.',
        },
      },
      {
        id: 'curated',
        score: 0.76,
        metadata: {
          name: 'Appam with Vegetable Stew',
          type: 'dish',
          cuisine: 'South Indian',
          description: 'A light fermented rice pancake breakfast served with vegetable stew.',
          primaryIngredient: 'Rice',
          tags: ['Vegetarian', 'Breakfast'],
          healthTags: ['Light Meal'],
          ingredients: ['Rice', 'Coconut Milk', 'Vegetables'],
          text: 'Appam with vegetable stew is a South Indian breakfast dish.',
          seededBy: 'curated_reference_catalog',
        },
      },
    ], {
      profile: makeProfile({ cuisines: ['South Indian'], mealsPerDay: 3 }),
      query: 'vegetarian breakfast south indian',
    });

    expect(reranked[0]?.id).toBe('curated');
    expect(reranked[0]?._normalizedMealType).toBe('Breakfast');
    expect(reranked[0]?._metadataQuality).toBeGreaterThan(reranked[1]?._metadataQuality ?? 0);
  });

  it('keeps canonical dishes ahead of similarly scored legacy results', () => {
    const reranked = rerankRetrievedMatches([
      {
        id: 'legacy',
        score: 0.85,
        _namespace: 'dishes_legacy_202603121325',
        metadata: {
          name: 'Paneer Curry Collection',
          type: 'dish',
          cuisine: 'North Indian',
          description: 'Recipe ideas and dishes for dinner.',
        },
      },
      {
        id: 'canonical',
        score: 0.81,
        _namespace: 'dishes',
        metadata: {
          name: 'Palak Paneer',
          type: 'Dinner',
          cuisine: 'North Indian',
          description: 'North Indian dinner dish centered on paneer with classic pantry aromatics.',
          primaryIngredient: 'Paneer',
          tags: ['Vegetarian', 'High-Protein'],
          healthTags: ['High-Protein'],
          ingredients: ['Paneer', 'Spinach', 'Tomato', 'Onion'],
          seededBy: 'open_reference_catalog',
        },
      },
    ], {
      profile: makeProfile(),
      query: 'north indian dinner paneer',
    });

    expect(reranked[0]?.id).toBe('canonical');
    expect((reranked[0] as any)?._namespace).toBe('dishes');
  });

  it('accepts diverse high-confidence retrieval results', () => {
    const quality = assessRetrievalQuality([
      { id: 'a', score: 0.91, metadata: { name: 'Matar Paneer', cuisine: 'North Indian', primaryIngredient: 'Paneer', type: 'Lunch', description: 'North Indian paneer curry', tags: ['Vegetarian'], ingredients: ['Paneer', 'Peas', 'Tomato'] } },
      { id: 'b', score: 0.89, metadata: { name: 'Vegetable Stew', cuisine: 'South Indian', primaryIngredient: 'Lentils', type: 'Breakfast', description: 'South Indian stew', tags: ['Vegetarian'], ingredients: ['Lentils', 'Coconut', 'Vegetables'] } },
      { id: 'c', score: 0.87, metadata: { name: 'Undhiyu', cuisine: 'Gujarati', primaryIngredient: 'Bottle Gourd', type: 'Lunch', description: 'Gujarati mixed vegetable dish', tags: ['Vegetarian'], ingredients: ['Bottle Gourd', 'Beans', 'Potato'] } },
      { id: 'd', score: 0.86, metadata: { name: 'Pindi Chole', cuisine: 'Punjabi', primaryIngredient: 'Chickpeas', type: 'Dinner', description: 'Punjabi chickpea curry', tags: ['Vegetarian'], ingredients: ['Chickpeas', 'Tomato', 'Onion'] } },
    ], { minResults: 3 });

    expect(quality.isWeak).toBe(false);
    expect(quality.shouldWidenQuery).toBe(false);
    expect(quality.averageMetadataQuality).toBeGreaterThan(0.6);
  });
});
