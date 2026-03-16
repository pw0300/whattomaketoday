import { describe, expect, it } from 'vitest';
import dishes from './openReferenceDishes.generated.mjs';

const noisyTitlePattern = /\b(buff-a|feed your|pre-?game|enchanted|fiesta-ready|top ramen|meatatarian|crystal symphony|land o'?lakes|mission)\b/i;

describe('open reference dishes', () => {
  it('imports a vetted open-source catalog of real dishes', () => {
    expect(Array.isArray(dishes)).toBe(true);
    expect(dishes.length).toBeGreaterThanOrEqual(150);
  });

  it('keeps imported dishes structurally complete and attributed', () => {
    dishes.forEach((dish: any) => {
      expect(dish.id).toMatch(/^ref-open-/);
      expect(dish.name.length).toBeGreaterThanOrEqual(4);
      expect(noisyTitlePattern.test(dish.name)).toBe(false);
      expect(dish.description.length).toBeGreaterThanOrEqual(24);
      expect(['Breakfast', 'Lunch', 'Dinner', 'Snack']).toContain(dish.type);
      expect(dish.ingredients.length).toBeGreaterThanOrEqual(4);
      expect(dish.instructions.length).toBeGreaterThanOrEqual(3);
      expect(dish.referenceSource?.provider).toBe('dpapathanasiou/recipes');
      expect(dish.referenceSource?.license).toBe('MIT');
      expect(dish.seededBy).toBe('open_reference_catalog');
    });
  });
});
