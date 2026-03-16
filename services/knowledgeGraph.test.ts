import { describe, it, expect, beforeEach } from 'vitest';
import { knowledgeGraph, IngredientNode } from './knowledgeGraphService';
import { Allergen } from '../types';

describe('Knowledge Graph Service', () => {

    // Reset or re-instantiate if needed, but it's a singleton.
    // For unit tests, we rely on its initial state from JSON.
    // Assuming ensureLoaded() is handled or mocked if typical usage requires it.

    it('should validate known ingredients', async () => {
        expect(await knowledgeGraph.validateIngredient('Paneer')).toBe(true);
        expect(await knowledgeGraph.validateIngredient('Chicken')).toBe(true);
        expect(await knowledgeGraph.validateIngredient('Unobtainium')).toBe(false);
    });

    it('should learn new ingredients from dishes', async () => {
        const weirdDish = {
            ingredients: [
                { name: 'Dragonfruit', category: 'Produce' },
                { name: 'Cashew Cheese', category: 'Protein' } // Should trigger Nut inference
            ]
        };

        // Before learning
        expect(await knowledgeGraph.validateIngredient('Dragonfruit')).toBe(false);

        // Learn and wait for in-memory graph update
        await knowledgeGraph.learnFromDish(weirdDish);

        // After learning
        expect(await knowledgeGraph.validateIngredient('Dragonfruit')).toBe(true);
        const newIng = await knowledgeGraph.getIngredient('Dragonfruit');
        expect(newIng?.tier).toBe('Exotic');
        expect(newIng?.category).toBe('Produce');

        // Check Inference
        const cashewCheese = await knowledgeGraph.getIngredient('Cashew Cheese');
        // Safely check allergens
        expect(cashewCheese!.allergens).toContain(Allergen.Nuts);
    });

    it('should strict filter unsafe dishes', async () => {
        // Setup User with Dairy Allergy
        const userAllergens = [Allergen.Dairy];

        // Safe Dish
        const safeDish = {
            ingredients: [
                { name: 'Chicken', category: 'Protein' }, // No allergens
                { name: 'Onion', category: 'Produce' }
            ]
        };

        // Unsafe Dish (Paneer is in master list as Dairy)
        const unsafeDish = {
            ingredients: [
                { name: 'Paneer', category: 'Dairy' },
                { name: 'Spinach', category: 'Produce' }
            ]
        };

        expect(await knowledgeGraph.isDishContextSafe(safeDish, userAllergens)).toBe(true);
        expect(await knowledgeGraph.isDishContextSafe(unsafeDish, userAllergens)).toBe(false);
    });
});
