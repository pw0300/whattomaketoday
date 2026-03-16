import { describe, expect, it } from 'vitest';
import { buildRecommendationCandidateDoc } from './recommendationTraceService';

describe('recommendationTraceService', () => {
  it('persists retrieval diagnostics and reason tags for traced candidates', () => {
    const doc = buildRecommendationCandidateDoc('run-1', 'discover_manual', {
      dish: {
        id: 'paneer-bhurji',
        name: 'Paneer Bhurji',
        localName: 'Paneer Bhurji',
        description: 'Scrambled paneer with onions and tomatoes.',
        cuisine: 'North Indian',
        type: 'Dinner',
        image: 'https://example.com/paneer.png',
        macros: { calories: 320, protein: 22, carbs: 12, fat: 19 },
        ingredients: [],
        instructions: [],
        tags: ['Vegetarian', 'High Protein'],
        healthTags: ['Low GI'],
        allergens: [],
      },
      source: 'pinecone',
      rank: 2,
      retrievalScore: 0.88,
      score: 132,
      queryVariant: 'planner_slot',
      namespace: 'dishes',
      filterApplied: ['diet:vegetarian', 'mealType:dinner'],
      preRerankRank: 4,
      postRerankRank: 2,
      reasonTags: ['meal_type_fit', 'uses_pantry'],
    });

    expect(doc.queryVariant).toBe('planner_slot');
    expect(doc.namespace).toBe('dishes');
    expect(doc.filterApplied).toEqual(['diet:vegetarian', 'mealType:dinner']);
    expect(doc.preRerankRank).toBe(4);
    expect(doc.postRerankRank).toBe(2);
    expect(doc.reasonTags).toEqual(['meal_type_fit', 'uses_pantry']);
  });
});