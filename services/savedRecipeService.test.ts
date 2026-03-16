import { describe, expect, it } from 'vitest';
import { createCapturedRecipe } from './savedRecipeService';

describe('savedRecipeService', () => {
  it('derives a reasonable title from URL slugs', () => {
    const recipe = createCapturedRecipe({
      title: '',
      sourceType: 'url',
      sourceUrl: 'https://example.com/recipes/palak-paneer-reel',
      notes: '',
    });

    expect(recipe.title).toBe('Palak Paneer Reel');
    expect(recipe.parseStatus).toBe('draft');
  });

  it('preserves explicit titles for manual drafts', () => {
    const recipe = createCapturedRecipe({
      title: 'Maid special khichdi idea',
      sourceType: 'manual',
      notes: 'Less ghee, Friday lunch',
    });

    expect(recipe.title).toBe('Maid special khichdi idea');
    expect(recipe.notes).toBe('Less ghee, Friday lunch');
  });
});
