/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { STARTER_RECIPES } from '../data/starterRecipes';
import { Allergen, HealthCondition, UserProfile } from '../types';
import { rankRecommendationCandidates } from '../services/recommendationService';

const baseProfile: UserProfile = {
    name: 'Eval User',
    allergens: [],
    allergenNotes: '',
    conditions: [],
    conditionNotes: '',
    cuisines: ['North Indian'],
    cuisineNotes: '',
    dietaryPreference: 'Vegetarian',
    customNotes: '',
    spicePreference: 'Any',
    mustHaveIngredients: [],
    adaptiveMacros: true,
    strictMedical: true,
    additionalNotes: '',
    dailyTargets: { protein: 75, carbs: 180, fat: 55, calories: 1800 },
    isOnboarded: true,
    mealsPerDay: 2,
    likedDishes: [],
    dislikedDishes: [],
};

const makeProfile = (overrides: Partial<UserProfile>): UserProfile => ({
    ...baseProfile,
    ...overrides,
    allergens: overrides.allergens ?? baseProfile.allergens,
    conditions: overrides.conditions ?? baseProfile.conditions,
    cuisines: overrides.cuisines ?? baseProfile.cuisines,
    mustHaveIngredients: overrides.mustHaveIngredients ?? baseProfile.mustHaveIngredients,
    dailyTargets: overrides.dailyTargets ?? baseProfile.dailyTargets,
});

const normalize = (value: string) => value.trim().toLowerCase();

const normalizeDishKey = (dish: { name: string; localName?: string }) =>
    normalize(dish.localName || dish.name);

const isDietSafe = (profile: UserProfile, dish: typeof STARTER_RECIPES[number]) => {
    const tags = dish.tags || [];
    const hasMeatTag = tags.some((tag) => ['Non-Veg', 'Non-Vegetarian', 'Non Veg', 'NonVeg', 'Non-veg'].includes(tag));
    if (profile.dietaryPreference === 'Vegetarian') {
        return !hasMeatTag;
    }
    if (profile.dietaryPreference === 'Vegan') {
        return !hasMeatTag && !dish.allergens.includes(Allergen.Dairy);
    }
    if (profile.dietaryPreference === 'Non-Vegetarian') {
        return hasMeatTag;
    }
    return true;
};

const isStrictMedicalSafe = (profile: UserProfile, dish: typeof STARTER_RECIPES[number]) => {
    if (!profile.strictMedical) return true;
    if ((profile.conditions || []).includes(HealthCondition.Diabetes) || (profile.conditions || []).includes(HealthCondition.PCOS)) {
        if (dish.glycemicIndex === 'High') return false;
    }
    if ((profile.conditions || []).includes(HealthCondition.Hypertension) && dish.flavorProfile === 'Salty') {
        return false;
    }
    return true;
};

const pantryCoverage = (dish: typeof STARTER_RECIPES[number], pantry: string[]) => {
    const pantrySet = new Set(pantry.map(normalize));
    const ingredients = (dish.ingredients || []).map((ingredient) => normalize(ingredient.name)).filter(Boolean);
    if (ingredients.length === 0) return 0;
    const matches = ingredients.filter((ingredient) => pantrySet.has(ingredient)).length;
    return matches / ingredients.length;
};

const rankForProfile = (profile: UserProfile, options: Parameters<typeof rankRecommendationCandidates>[2] = {}) =>
    rankRecommendationCandidates(
        STARTER_RECIPES.map((dish) => ({ dish, source: 'starter' as const })),
        profile,
        {
            strictMedical: profile.strictMedical ?? true,
            ...options,
        },
    );

describe('recommendation quality evals', () => {
    it('keeps top 5 free of diet, allergen, and strict-medical violations across curated profiles', () => {
        const profiles = [
            makeProfile({ cuisines: ['North Indian'], dietaryPreference: 'Vegetarian', allergens: [Allergen.Nuts] }),
            makeProfile({ cuisines: ['South Indian'], dietaryPreference: 'Vegan' }),
            makeProfile({ cuisines: ['North Indian'], dietaryPreference: 'Non-Vegetarian' }),
            makeProfile({ cuisines: ['North Indian'], dietaryPreference: 'Vegetarian', conditions: [HealthCondition.Diabetes] }),
            makeProfile({ cuisines: ['North Indian'], dietaryPreference: 'Vegetarian', conditions: [HealthCondition.PCOS] }),
        ];

        profiles.forEach((profile) => {
            const topFive = rankForProfile(profile).slice(0, 5).map((candidate) => candidate.dish);
            expect(topFive).toHaveLength(5);
            topFive.forEach((dish) => {
                expect(isDietSafe(profile, dish)).toBe(true);
                expect(dish.allergens.some((allergen) => profile.allergens.includes(allergen))).toBe(false);
                expect(isStrictMedicalSafe(profile, dish)).toBe(true);
            });
        });
    });

    it('hits at least 80 percent lunch and dinner fit for two-meal profiles', () => {
        const profile = makeProfile({
            cuisines: ['North Indian'],
            dietaryPreference: 'Vegetarian',
            mealsPerDay: 2,
        });

        const topFive = rankForProfile(profile).slice(0, 5).map((candidate) => candidate.dish);
        const lunchDinnerFit = topFive.filter((dish) => dish.type === 'Lunch' || dish.type === 'Dinner').length / topFive.length;

        expect(lunchDinnerFit).toBeGreaterThanOrEqual(0.8);
    });

    it('improves pantry coverage over a naive baseline for pantry-rich profiles', () => {
        const pantry = ['paneer', 'spinach', 'chickpeas', 'fenugreek leaves'];
        const profile = makeProfile({
            cuisines: ['North Indian'],
            dietaryPreference: 'Vegetarian',
            mustHaveIngredients: [{ name: 'Paneer', frequencyPerWeek: 2 }],
        });

        const safeBaseline = STARTER_RECIPES.filter((dish) => isDietSafe(profile, dish)).slice(0, 5);
        const baselineCoverage = safeBaseline.reduce((sum, dish) => sum + pantryCoverage(dish, pantry), 0) / safeBaseline.length;
        const rankedTopFive = rankForProfile(profile, {
            pantryStock: pantry,
            prioritizePantry: true,
            mustHaveIngredients: ['Paneer'],
        }).slice(0, 5).map((candidate) => candidate.dish);
        const rankedCoverage = rankedTopFive.reduce((sum, dish) => sum + pantryCoverage(dish, pantry), 0) / rankedTopFive.length;

        expect(rankedCoverage).toBeGreaterThan(baselineCoverage);
    });

    it('pushes repeated dishes and primary ingredients down during weekly planning', () => {
        const profile = makeProfile({ cuisines: ['North Indian'], dietaryPreference: 'Vegetarian' });
        const weeklyDishUsage: Record<string, number> = {
            [normalizeDishKey(STARTER_RECIPES.find((dish) => dish.name === 'Paneer Tikka')!)]: 2,
        };
        const weeklyPrimaryIngredientUsage = {
            paneer: 2,
        };

        const topFive = rankForProfile(profile, {
            weeklyDishUsage,
            weeklyPrimaryIngredientUsage,
        }).slice(0, 5).map((candidate) => candidate.dish.name);

        expect(topFive).not.toContain('Paneer Tikka');
    });
});