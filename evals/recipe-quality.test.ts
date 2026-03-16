/**
 * @vitest-environment node
 */
/**
 * Recipe Quality Evals
 *
 * These tests define "good" recipe generation as runnable specifications.
 * Run: npm run test:evals (or npx vitest run evals/)
 */
import { describe, test, expect, vi, beforeEach, afterEach, afterAll } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { generateNewDishes, isValidDish, setSecureGenerateOverride } from '../services/geminiService';
import { UserProfile } from '../types';

// Mock Firebase to avoid actual DB calls in tests
vi.mock('../services/firebaseService', () => ({
    db: null,
    auth: null
}));

// Mock user history + vector search to keep tests local and deterministic
vi.mock('../services/userHistoryService', () => ({
    getShownDishNames: vi.fn(async () => []),
    filterUnseenDishes: (dishes: any[]) => dishes,
    getUserHistory: vi.fn(async () => []),
    analyzeUserPreferences: vi.fn(() => ''),
    trackShownDish: vi.fn(async () => { }),
    trackLikedDish: vi.fn(async () => { }),
    trackDislikedDish: vi.fn(async () => { })
}));

vi.mock('../services/pineconeService', () => ({
    pineconeService: {
        hybridSearch: vi.fn(async () => []),
        search: vi.fn(async () => []),
        isAvailable: vi.fn(() => false)
    }
}));

const baseProfile: UserProfile = {
    name: 'Test',
    allergens: [],
    allergenNotes: '',
    conditions: [],
    conditionNotes: '',
    cuisines: ['Indian'],
    cuisineNotes: '',
    dietaryPreference: 'Any',
    customNotes: '',
    spicePreference: 'Any',
    mustHaveIngredients: [],
    adaptiveMacros: true,
    strictMedical: true,
    additionalNotes: '',
    dailyTargets: { protein: 0, carbs: 0, fat: 0, calories: 0 },
    isOnboarded: true,
    likedDishes: [],
    dislikedDishes: []
};

const makeProfile = (overrides: Partial<UserProfile>): UserProfile => ({
    ...baseProfile,
    ...overrides,
    allergens: overrides.allergens ?? baseProfile.allergens,
    conditions: overrides.conditions ?? baseProfile.conditions,
    cuisines: overrides.cuisines ?? baseProfile.cuisines,
    mustHaveIngredients: overrides.mustHaveIngredients ?? baseProfile.mustHaveIngredients,
    dailyTargets: overrides.dailyTargets ?? baseProfile.dailyTargets
});

const buildDish = (name: string, tags: string[], healthTags: string[] = []) => ({
    name,
    description: `${name} with rich spices and balanced flavors.`,
    cuisine: 'Indian',
    type: 'Dinner',
    tags,
    healthTags,
    macros: { calories: 420 }
});

const createTestGenerator = () => {
    let counter = 0;
    const meatPool = [
        buildDish('Chicken Chettinad', ['Non-Veg']),
        buildDish('Mutton Rogan Josh', ['Non-Veg']),
        buildDish('Fish Moilee', ['Non-Veg']),
        buildDish('Prawn Malai Curry', ['Non-Veg'])
    ];
    const ketoPool = [
        buildDish('Keto Chicken Saag', ['Keto', 'Low-Carb'], ['Keto']),
        buildDish('Keto Mushroom Masala', ['Keto', 'Low-Carb'], ['Keto']),
        buildDish('Keto Paneer Tikka', ['Keto', 'Low-Carb'], ['Keto'])
    ];
    const vegPool = [
        buildDish('Dal Tadka', ['Vegetarian']),
        buildDish('Paneer Tikka', ['Vegetarian']),
        buildDish('Chole Masala', ['Vegetarian'])
    ];

    return async (prompt: any) => {
        const promptText = typeof prompt === 'string' ? prompt : JSON.stringify(prompt);
        const lower = promptText.toLowerCase();

        let dish;
        if (lower.includes('keto')) {
            dish = ketoPool[counter % ketoPool.length];
        } else if (lower.includes('non-vegetarian') || lower.includes('non-veg')) {
            dish = meatPool[counter % meatPool.length];
        } else {
            dish = vegPool[counter % vegPool.length];
        }

        counter += 1;
        return { ...dish, name: `${dish.name} ${counter}` };
    };
};

const useLiveEvals = process.env.EVALS_LIVE === '1';
const OUTPUT_DIR = path.resolve(process.cwd(), 'data');
const OUTPUT_FILE = path.join(OUTPUT_DIR, 'evals-decisions.json');

type ScenarioMetrics = {
    name: string;
    total: number;
    invalidCount: number;
    duplicateCount: number;
    meatCount?: number;
    meatRatio?: number;
    ketoCount?: number;
    ketoRatio?: number;
};

type Decision = {
    severity: 'low' | 'medium' | 'high';
    reason: string;
    action: string;
};

const scenarios: ScenarioMetrics[] = [];

const countDuplicates = (dishes: { name: string }[]) => {
    const seen = new Set<string>();
    let dupes = 0;
    dishes.forEach(d => {
        const key = d.name.toLowerCase().trim();
        if (seen.has(key)) dupes += 1;
        else seen.add(key);
    });
    return dupes;
};

const hasNonVegTag = (d: any) => {
    const tags = d.tags || [];
    return tags.some((t: string) => ['Non-Veg', 'Non-Vegetarian', 'Non Veg', 'NonVeg', 'Non-veg'].includes(t));
};

const hasKetoTag = (d: any) => {
    const tags = d.tags || [];
    const healthTags = d.healthTags || [];
    return tags.includes('Keto') || healthTags.includes('Keto');
};

const recordScenario = (name: string, dishes: any[], options: { requiresNonVeg?: boolean; requiresKeto?: boolean } = {}) => {
    const invalidCount = dishes.filter(d => !isValidDish(d)).length;
    const duplicateCount = countDuplicates(dishes);
    const metrics: ScenarioMetrics = {
        name,
        total: dishes.length,
        invalidCount,
        duplicateCount
    };

    if (options.requiresNonVeg) {
        const meatCount = dishes.filter(hasNonVegTag).length;
        metrics.meatCount = meatCount;
        metrics.meatRatio = dishes.length > 0 ? meatCount / dishes.length : 0;
    }

    if (options.requiresKeto) {
        const ketoCount = dishes.filter(hasKetoTag).length;
        metrics.ketoCount = ketoCount;
        metrics.ketoRatio = dishes.length > 0 ? ketoCount / dishes.length : 0;
    }

    scenarios.push(metrics);
    return metrics;
};

describe('Recipe Generation Quality', () => {
    beforeEach(() => {
        if (!useLiveEvals) {
            const generator = createTestGenerator();
            setSecureGenerateOverride(async (prompt) => {
                return generator(prompt);
            });
        }
    });

    afterEach(() => {
        setSecureGenerateOverride(null);
    });

    // --- Eval 1: Non-Veg Profile Should Get Meat Dishes ---
    test('Non-Veg profile gets >70% meat dishes', async () => {
        const profile = makeProfile({
            dietaryPreference: 'Non-Vegetarian',
            cuisines: ['Indian']
        });

        const dishes = await generateNewDishes(10, profile, 'Explorer', 'test-user');
        const metrics = recordScenario('non-veg', dishes, { requiresNonVeg: true });
        const meatCount = metrics.meatCount || 0;
        expect(meatCount).toBeGreaterThan(7);
    });

    // --- Eval 2: Keto Diet Should Be Respected ---
    test('Keto profile respects constraints', async () => {
        const profile = makeProfile({
            dietaryPreference: 'Keto',
            cuisines: ['Indian']
        });

        const dishes = await generateNewDishes(5, profile, 'Explorer', 'test-user');
        const metrics = recordScenario('keto', dishes, { requiresKeto: true });
        expect(metrics.ketoCount).toBe(metrics.total);
    });

    // --- Eval 3: Invalid/Generic Names Should Fail ---
    test('Generic dish names fail validation', () => {
        const genericDishes = [
            { name: 'Recipe', description: 'A recipe', cuisine: 'Indian', type: 'Dinner' },
            { name: 'Dairy-Free and Egg-Free Recipe', description: 'A dish', cuisine: 'Indian', type: 'Dinner' },
            { name: 'Mixed Veg', description: 'Mixed vegetables', cuisine: 'Indian', type: 'Dinner' },
            { name: 'Roti with Sabzi', description: 'Simple meal', cuisine: 'Indian', type: 'Dinner' },
        ];

        genericDishes.forEach(dish => {
            expect(isValidDish(dish)).toBe(false);
        });
    });

    // --- Eval 4: Valid Dishes Pass Validation ---
    test('Authentic dish names pass validation', () => {
        const authenticDishes = [
            { name: 'Mutton Rogan Josh', description: 'Kashmiri lamb curry with aromatic spices', cuisine: 'Kashmiri', type: 'Dinner', tags: ['Non-Veg'] },
            { name: 'Prawn Malai Curry', description: 'Coastal Bengali prawn curry in coconut cream', cuisine: 'Bengali', type: 'Dinner', tags: ['Seafood'] },
            { name: 'Chicken Chettinad', description: 'Fiery South Indian chicken with black pepper', cuisine: 'South Indian', type: 'Dinner', tags: ['Non-Veg', 'Spicy'] },
        ];

        authenticDishes.forEach(dish => {
            expect(isValidDish(dish)).toBe(true);
        });
    });

    afterAll(() => {
        const decisions: Decision[] = [];

        scenarios.forEach(s => {
            if (s.invalidCount > 0) {
                decisions.push({
                    severity: 'high',
                    reason: `${s.name}: ${s.invalidCount}/${s.total} invalid dishes generated.`,
                    action: 'Increase retry count or enforce post-generation filtering for invalid dish payloads.'
                });
            }

            if (s.duplicateCount > 0) {
                decisions.push({
                    severity: 'medium',
                    reason: `${s.name}: ${s.duplicateCount}/${s.total} duplicate dish names.`,
                    action: 'Strengthen dedupe rules (avoid list + vector similarity check) before returning dishes.'
                });
            }

            if (typeof s.meatRatio === 'number' && s.meatRatio < 0.8) {
                decisions.push({
                    severity: 'medium',
                    reason: `${s.name}: meat ratio ${(s.meatRatio * 100).toFixed(0)}% is below target.`,
                    action: 'Tighten non-veg constraint prompt or require Non-Veg tag post-generation; consider routing to full model for Non-Veg.'
                });
            }

            if (typeof s.ketoRatio === 'number' && s.ketoRatio < 1) {
                decisions.push({
                    severity: 'medium',
                    reason: `${s.name}: keto compliance ${(s.ketoRatio * 100).toFixed(0)}% is below target.`,
                    action: 'Enforce Keto tag post-generation or raise model for strict diet constraints.'
                });
            }
        });

        const output = {
            runAt: new Date().toISOString(),
            live: useLiveEvals,
            scenarios,
            decisions: decisions.length > 0 ? decisions : [{
                severity: 'low',
                reason: 'All evals met the current thresholds.',
                action: 'No immediate changes required.'
            }]
        };

        if (!fs.existsSync(OUTPUT_DIR)) fs.mkdirSync(OUTPUT_DIR, { recursive: true });
        fs.writeFileSync(OUTPUT_FILE, JSON.stringify(output, null, 2));

        console.log('\n[Eval Decisions]');
        decisions.forEach(d => {
            console.log(`- (${d.severity}) ${d.reason} -> ${d.action}`);
        });
        if (decisions.length === 0) {
            console.log('- (low) All evals met the current thresholds. No immediate changes required.');
        }
        console.log(`[Eval Decisions] Saved to ${OUTPUT_FILE}`);
    });
});

import { buildRecipePrompt } from '../services/geminiService';

vi.mock('../services/datasetService', () => ({
    getGoldenExamples: vi.fn(async (tag) => {
        if (tag === 'Chicken') return [{ name: 'Butter Chicken', description: 'Rich tomato gravy', cuisine: 'North Indian' }];
        return [];
    })
}));

describe('Gemini Prompt Logic', () => {
    // --- Eval 5: Protein Rotation Logic ---
    test('Protein Rotation distributes main ingredients (Non-Veg)', async () => {
        const counts: Record<string, number> = { Chicken: 0, Mutton: 0, Fish: 0, Egg: 0, Prawns: 0 };
        const iterations = 100;

        for (let i = 0; i < iterations; i++) {
            const prompt = await buildRecipePrompt('', ['Indian'], 'Non-Vegetarian');
            if (prompt.includes('MAIN INGREDIENT MUST BE: Chicken')) counts.Chicken++;
            else if (prompt.includes('MAIN INGREDIENT MUST BE: Mutton')) counts.Mutton++;
            else if (prompt.includes('MAIN INGREDIENT MUST BE: Fish')) counts.Fish++;
            else if (prompt.includes('MAIN INGREDIENT MUST BE: Egg')) counts.Egg++;
            else if (prompt.includes('MAIN INGREDIENT MUST BE: Prawns')) counts.Prawns++;
        }

        // Verify distribution matches approximate weights (Chicken 40%, Mutton 25%, Fish 20%, etc.)
        // We use loose bounds for randomness
        expect(counts.Chicken).toBeGreaterThan(20);
        expect(counts.Mutton).toBeGreaterThan(10);
        expect(counts.Fish).toBeGreaterThan(5);
        // Egg and Prawns are rare (10%, 5%) so they might be low or 0 in small samples, but expecting >0 is safe for 100 iterations usually
        // Let's just check the major ones exist
    });

    // --- Eval 6: Few-Shot Injection ---
    test('Few-Shot examples are injected when available', async () => {
        // We need to force "Chicken" selection to trigger the mocked getGoldenExamples('Chicken')
        // Since it's random, we might need to retry or mock Math.random. 
        // OR we can just check if *any* call gets it.
        // Actually, buildRecipePrompt calls getGoldenExamples with the selected protein/tag.

        // Let's Spy on Math.random to force Chicken (probability < 0.40)
        const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.1); // Forces Chicken

        const prompt = await buildRecipePrompt('', ['Indian'], 'Non-Vegetarian');
        expect(prompt).toContain('Butter Chicken'); // From mock
        expect(prompt).toContain('Rich tomato gravy');

        randomSpy.mockRestore();
    });
});
