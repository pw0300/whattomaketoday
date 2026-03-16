import { describe, it, expect, vi, beforeEach } from 'vitest';
import { buildDynamicConstraintPrompt } from './geminiService';
import { analyzeUserPreferences, UserHistory } from './userHistoryService';
import { Allergen, HealthCondition, UserProfile } from '../types';

// --- buildConstraintPrompt Tests ---
describe('buildConstraintPrompt - Personalization', () => {

    const baseProfile: UserProfile = {
        name: 'Test User',
        allergens: [],
        allergenNotes: '',
        conditions: [],
        conditionNotes: '',
        cuisines: [],
        cuisineNotes: '',
        dietaryPreference: 'Any',
        customNotes: '',
        dailyTargets: { protein: 0, carbs: 0, fat: 0, calories: 0 },
        isOnboarded: true
    };

    it('should return empty string for blank profile', async () => {
        const result = await buildDynamicConstraintPrompt(baseProfile);
        expect(result).toBe('');
    });

    it('should include dietary preference (Vegetarian)', async () => {
        const profile = { ...baseProfile, dietaryPreference: 'Vegetarian' as const };
        const result = await buildDynamicConstraintPrompt(profile);
        expect(result).toContain('Diet: Vegetarian');
    });

    it('should include dietary preference (Vegan)', async () => {
        const profile = { ...baseProfile, dietaryPreference: 'Vegan' as const };
        const result = await buildDynamicConstraintPrompt(profile);
        expect(result).toContain('Diet: Vegan');
    });

    it('should NOT include "Any" dietary preference', async () => {
        const profile = { ...baseProfile, dietaryPreference: 'Any' as const };
        const result = await buildDynamicConstraintPrompt(profile);
        expect(result).not.toContain('Diet:');
    });

    it('should format allergens correctly with "No:" prefix', async () => {
        const profile = { ...baseProfile, allergens: [Allergen.Dairy, Allergen.Nuts] };
        const result = await buildDynamicConstraintPrompt(profile);
        expect(result).toContain('No: Dairy, Nuts');
    });

    it('should include allergen notes verbatim', async () => {
        const profile = { ...baseProfile, allergenNotes: 'severe reaction to peanuts' };
        const result = await buildDynamicConstraintPrompt(profile);
        expect(result).toContain('Allergen Details: "severe reaction to peanuts"');
    });

    it('should include health conditions', async () => {
        const profile = { ...baseProfile, conditions: [HealthCondition.Diabetes, HealthCondition.PCOS] };
        const result = await buildDynamicConstraintPrompt(profile);
        expect(result).toContain('Health: Diabetes, PCOS');
    });

    it('should include condition notes verbatim', async () => {
        const profile = { ...baseProfile, conditionNotes: 'strict sugar control needed' };
        const result = await buildDynamicConstraintPrompt(profile);
        expect(result).toContain('Health Details: "strict sugar control needed"');
    });

    it('should highlight cuisine preferences with PRIORITIZE keyword', async () => {
        const profile = { ...baseProfile, cuisines: ['Indian', 'Thai'] };
        const result = await buildDynamicConstraintPrompt(profile);
        expect(result).toContain('PREFERRED CUISINES (PRIORITIZE): Indian, Thai');
    });

    it('should include cuisine notes with MUST HAVE', async () => {
        const profile = { ...baseProfile, cuisineNotes: 'must have dal daily' };
        const result = await buildDynamicConstraintPrompt(profile);
        expect(result).toContain('MUST HAVE: "must have dal daily"');
    });

    it('should include custom notes', async () => {
        const profile = { ...baseProfile, customNotes: 'extra spicy please' };
        const result = await buildDynamicConstraintPrompt(profile);
        expect(result).toContain('Custom Note: "extra spicy please"');
    });

    it('should include health report summary', async () => {
        const profile = { ...baseProfile, healthReportSummary: 'Low iron levels detected' };
        const result = await buildDynamicConstraintPrompt(profile);
        expect(result).toContain('Health Report: "Low iron levels detected"');
    });

    it('should exclude disliked dishes with "Do NOT suggest"', async () => {
        const profile = { ...baseProfile, dislikedDishes: ['Pizza', 'Burger'] };
        const result = await buildDynamicConstraintPrompt(profile);
        expect(result).toContain('Do NOT suggest: Pizza, Burger');
    });

    it('should include liked dishes as "USER FAVORITES" (last 5 only)', async () => {
        const profile = {
            ...baseProfile,
            likedDishes: ['Dish1', 'Dish2', 'Dish3', 'Dish4', 'Dish5', 'Dish6', 'Dish7']
        };
        const result = await buildDynamicConstraintPrompt(profile);
        expect(result).toContain('USER FAVORITES (suggest similar): Dish3, Dish4, Dish5, Dish6, Dish7');
        expect(result).not.toContain('Dish1');
        expect(result).not.toContain('Dish2');
    });

    it('should combine multiple constraints correctly', async () => {
        const profile: UserProfile = {
            ...baseProfile,
            dietaryPreference: 'Vegetarian',
            allergens: [Allergen.Gluten],
            cuisines: ['Indian'],
            conditions: [HealthCondition.Diabetes]
        };
        const result = await buildDynamicConstraintPrompt(profile);
        expect(result).toContain('Diet: Vegetarian');
        expect(result).toContain('No: Gluten');
        expect(result).toContain('Health: Diabetes');
        expect(result).toContain('PREFERRED CUISINES (PRIORITIZE): Indian');
    });

    it('should include derived taste signals from recommendation memory', async () => {
        const profile: UserProfile = {
            ...baseProfile,
            recommendationSignals: {
                positiveCuisines: { indian: 3 },
                positiveIngredients: { paneer: 4 },
                positiveTags: { spicy: 2 },
                negativeIngredients: { tofu: 3 }
            }
        };
        const result = await buildDynamicConstraintPrompt(profile);
        expect(result).toContain('Taste signals: prioritise indian cuisine.');
        expect(result).toContain('Frequently liked ingredients: paneer.');
        expect(result).toContain('Preferred qualities: spicy.');
        expect(result).toContain('Avoid ingredients often rejected: tofu.');
    });
});

// --- analyzeUserPreferences Tests ---
describe('analyzeUserPreferences - History Analysis', () => {

    it('should return empty string for null history', () => {
        const result = analyzeUserPreferences(null);
        expect(result).toBe('');
    });

    it('should return empty string for history with no liked dishes', () => {
        const history: UserHistory = {
            userId: 'test',
            shownDishNames: [],
            likedDishes: [],
            dislikedDishes: [],
            lastUpdated: new Date()
        };
        const result = analyzeUserPreferences(history);
        expect(result).toBe('');
    });

    it('should extract top cuisines from liked dishes', () => {
        const history: UserHistory = {
            userId: 'test',
            shownDishNames: [],
            likedDishes: [
                { name: 'Dal Fry', cuisine: 'Indian', tags: [], timestamp: new Date() },
                { name: 'Paneer Tikka', cuisine: 'Indian', tags: [], timestamp: new Date() },
                { name: 'Pad Thai', cuisine: 'Thai', tags: [], timestamp: new Date() }
            ],
            dislikedDishes: [],
            lastUpdated: new Date()
        };
        const result = analyzeUserPreferences(history);
        expect(result).toContain('USER LOVES:');
        expect(result).toContain('Indian');
    });

    it('should extract top tags from liked dishes', () => {
        const history: UserHistory = {
            userId: 'test',
            shownDishNames: [],
            likedDishes: [
                { name: 'Dish1', cuisine: 'Indian', tags: ['Spicy', 'Healthy'], timestamp: new Date() },
                { name: 'Dish2', cuisine: 'Indian', tags: ['Spicy', 'Quick'], timestamp: new Date() },
                { name: 'Dish3', cuisine: 'Thai', tags: ['Spicy'], timestamp: new Date() }
            ],
            dislikedDishes: [],
            lastUpdated: new Date()
        };
        const result = analyzeUserPreferences(history);
        expect(result).toContain('PREFERRED QUALITIES:');
        expect(result).toContain('Spicy');
    });

    it('should extract disliked cuisines for AVOID section', () => {
        const history: UserHistory = {
            userId: 'test',
            shownDishNames: [],
            likedDishes: [
                { name: 'Dal Fry', cuisine: 'Indian', tags: [], timestamp: new Date() }
            ],
            dislikedDishes: [
                { name: 'Sushi', cuisine: 'Japanese', tags: [], timestamp: new Date() },
                { name: 'Ramen', cuisine: 'Japanese', tags: [], timestamp: new Date() }
            ],
            lastUpdated: new Date()
        };
        const result = analyzeUserPreferences(history);
        expect(result).toContain('AVOID:');
        expect(result).toContain('Japanese');
    });
});
