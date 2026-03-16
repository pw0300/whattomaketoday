import { describe, expect, it } from 'vitest';
import dishes from './curatedReferenceDishes.mjs';

const placeholderPattern = /\b(test|sample|generic|placeholder)\b/i;

describe('curated reference dishes', () => {
  it('contains a meaningful catalog of real dishes', () => {
    expect(Array.isArray(dishes)).toBe(true);
    expect(dishes.length).toBeGreaterThanOrEqual(200);
  });

  it('uses unique ids and unique dish names', () => {
    const ids = dishes.map((dish: any) => dish.id);
    const names = dishes.map((dish: any) => dish.name.trim().toLowerCase());

    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(names).size).toBe(names.length);
  });

  it('keeps every dish structurally complete for Firestore and Pinecone seeding', () => {
    dishes.forEach((dish: any) => {
      expect(dish.id).toMatch(/^ref-/);
      expect(dish.name.length).toBeGreaterThanOrEqual(4);
      expect(placeholderPattern.test(dish.name)).toBe(false);
      expect(dish.description.length).toBeGreaterThanOrEqual(24);
      expect(['Breakfast', 'Lunch', 'Dinner', 'Snack']).toContain(dish.type);
      expect(dish.ingredients.length).toBeGreaterThanOrEqual(4);
      expect(dish.instructions.length).toBeGreaterThanOrEqual(3);
      expect(typeof dish.macros.calories).toBe('number');
      expect(dish.tags.length).toBeGreaterThan(0);
      expect(dish.cuisine.length).toBeGreaterThan(0);
    });
  });

  it('covers both Indian and international reference dishes', () => {
    const cuisines = new Set(dishes.map((dish: any) => dish.cuisine));
    expect(cuisines.has('North Indian')).toBe(true);
    expect(cuisines.has('Gujarati')).toBe(true);
    expect(cuisines.has('Kerala')).toBe(true);
    expect(cuisines.has('Italian')).toBe(true);
    expect(cuisines.has('Middle Eastern')).toBe(true);
  });
});

