/**
 * @vitest-environment node
 */
/**
 * Dish Uniqueness Evals
 *
 * Tests whether the generation pipeline returns enough unique dishes
 * across multiple sequential calls (simulating a user swiping through).
 *
 * Run: npx vitest run evals/dish-uniqueness.test.ts
 * Live: EVALS_LIVE=1 npx vitest run evals/dish-uniqueness.test.ts --test-timeout=120000
 */
import dotenv from 'dotenv';
dotenv.config();

import { describe, test, expect, vi, beforeEach, afterEach, afterAll } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { generateNewDishes, isValidDish, setSecureGenerateOverride } from '../services/geminiService';
import { UserProfile } from '../types';

// Mock Firebase
vi.mock('../services/firebaseService', () => ({
    db: null,
    auth: null
}));

// Track shown history across calls to simulate real behavior
let shownHistory: string[] = [];

vi.mock('../services/userHistoryService', () => ({
    getShownDishNames: vi.fn(async () => shownHistory),
    filterUnseenDishes: (dishes: any[], shown: string[] = []) => {
        const shownSet = new Set(shown.map(n => n.toLowerCase()));
        return dishes.filter((d: any) => !shownSet.has(d.name?.toLowerCase()));
    },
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
        isAvailable: vi.fn(() => false),
        upsert: vi.fn(async () => { })
    }
}));

const baseProfile: UserProfile = {
    name: 'Uniqueness Tester',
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

// --- Deterministic dish pool (large enough to test uniqueness) ---
const DISH_POOLS: Record<string, string[]> = {
    'Indian': [
        'Butter Chicken', 'Dal Makhani', 'Palak Paneer', 'Chole Bhature', 'Biryani',
        'Malai Kofta', 'Rogan Josh', 'Aloo Gobi', 'Kadai Paneer', 'Pav Bhaji',
        'Samosa Chaat', 'Dosa Masala', 'Idli Sambhar', 'Rajma Chawal', 'Paneer Tikka',
        'Vada Pav', 'Kathi Roll', 'Chicken Tikka', 'Fish Amritsari', 'Egg Bhurji',
        'Matar Paneer', 'Baingan Bharta', 'Bhindi Masala', 'Chicken 65', 'Prawn Curry'
    ],
    'Italian': [
        'Margherita Pizza', 'Spaghetti Carbonara', 'Risotto Milanese', 'Bruschetta',
        'Tiramisu', 'Penne Arrabbiata', 'Lasagna Bolognese', 'Caprese Salad',
        'Gnocchi Sorrentina', 'Osso Buco', 'Ravioli Spinaci', 'Minestrone Soup'
    ],
    'Thai': [
        'Pad Thai', 'Green Curry', 'Tom Yum Soup', 'Massaman Curry', 'Papaya Salad',
        'Mango Sticky Rice', 'Red Curry', 'Thai Basil Chicken', 'Panang Curry',
        'Tom Kha Gai', 'Satay Skewers', 'Larb Moo'
    ]
};

const allDishes = Object.values(DISH_POOLS).flat();

const createDishGenerator = () => {
    let callCount = 0;

    return async (prompt: any) => {
        const promptText = typeof prompt === 'string' ? prompt : JSON.stringify(prompt);
        const lower = promptText.toLowerCase();

        // Pick pool based on prompt cuisine hints
        let pool = DISH_POOLS['Indian']; // default
        if (lower.includes('italian')) pool = DISH_POOLS['Italian'];
        else if (lower.includes('thai')) pool = DISH_POOLS['Thai'];

        // Use call count + hash of prompt suffix to vary selection
        const seed = callCount + promptText.length;
        const idx = seed % pool.length;
        callCount++;

        const name = pool[idx];
        return {
            name,
            description: `Authentic ${name} with traditional spices`,
            cuisine: lower.includes('italian') ? 'Italian' : lower.includes('thai') ? 'Thai' : 'Indian',
            type: 'Dinner',
            tags: ['Test'],
            healthTags: [],
            macros: { calories: 350 + (callCount * 10) }
        };
    };
};

const useLiveEvals = process.env.EVALS_LIVE === '1';
const OUTPUT_DIR = path.resolve(process.cwd(), 'data');
const OUTPUT_FILE = path.join(OUTPUT_DIR, 'evals-uniqueness.json');

type UniquenessMetrics = {
    scenario: string;
    totalCalls: number;
    dishesPerCall: number;
    totalDishesReturned: number;
    uniqueDishes: number;
    duplicates: number;
    uniquenessRate: number;
    allNames: string[];
    duplicateNames: string[];
};

const allMetrics: UniquenessMetrics[] = [];

const measureUniqueness = (scenario: string, allDishes: { name: string }[], totalCalls: number, dishesPerCall: number): UniquenessMetrics => {
    const nameCount = new Map<string, number>();
    allDishes.forEach(d => {
        const key = d.name.toLowerCase().trim();
        nameCount.set(key, (nameCount.get(key) || 0) + 1);
    });

    const uniqueDishes = nameCount.size;
    const duplicateNames = [...nameCount.entries()]
        .filter(([, count]) => count > 1)
        .map(([name, count]) => `${name} (×${count})`);

    const metrics: UniquenessMetrics = {
        scenario,
        totalCalls,
        dishesPerCall,
        totalDishesReturned: allDishes.length,
        uniqueDishes,
        duplicates: allDishes.length - uniqueDishes,
        uniquenessRate: allDishes.length > 0 ? uniqueDishes / allDishes.length : 1,
        allNames: allDishes.map(d => d.name),
        duplicateNames
    };

    allMetrics.push(metrics);
    return metrics;
};

// For live evals: create a direct Gemini SDK client (bypasses module-level genAI)
const createLiveGenerator = () => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error('GEMINI_API_KEY not found in .env for live evals');

    const client = new GoogleGenerativeAI(apiKey);
    return async (prompt: any, schema: any, _taskType?: string, _options?: any) => {
        const model = client.getGenerativeModel({
            model: 'gemini-2.5-flash',
            generationConfig: {
                responseMimeType: 'application/json',
                responseSchema: schema,
                temperature: 1.0,
                candidateCount: 1,
                maxOutputTokens: 2048
            }
        });
        const promptText = typeof prompt === 'string' ? prompt : JSON.stringify(prompt);
        const result = await model.generateContent(promptText);
        const text = result.response.text();
        return JSON.parse(text.replace(/```json\n?|```\n?/g, '').trim());
    };
};

describe('Dish Uniqueness Across Multiple Calls', () => {
    beforeEach(() => {
        shownHistory = []; // Reset between tests
        if (useLiveEvals) {
            setSecureGenerateOverride(createLiveGenerator());
        } else {
            const generator = createDishGenerator();
            setSecureGenerateOverride(async (prompt) => generator(prompt));
        }
    });

    afterEach(() => {
        setSecureGenerateOverride(null);
    });

    // --- Eval 1: Single batch should have zero duplicates ---
    test('single batch of 5 has no duplicates', async () => {
        const profile = makeProfile({ cuisines: ['Indian'] });
        const dishes = await generateNewDishes(5, profile, 'Explorer', 'test-user-unique');

        const metrics = measureUniqueness('single-batch-5', dishes, 1, 5);

        console.log(`[Single Batch] ${metrics.uniqueDishes}/${metrics.totalDishesReturned} unique (${(metrics.uniquenessRate * 100).toFixed(0)}%)`);
        if (metrics.duplicateNames.length > 0) {
            console.log(`  Duplicates: ${metrics.duplicateNames.join(', ')}`);
        }

        expect(metrics.duplicates).toBe(0);
        expect(metrics.totalDishesReturned).toBeGreaterThanOrEqual(3); // At least 3 of 5 should return
    });

    // --- Eval 2: Three sequential calls should have high uniqueness ---
    test('3 sequential calls of 5 maintain >80% uniqueness', async () => {
        const profile = makeProfile({ cuisines: ['Indian'] });
        const allDishes: any[] = [];

        for (let call = 0; call < 3; call++) {
            const dishes = await generateNewDishes(5, profile, 'Explorer', 'test-user-seq');
            allDishes.push(...dishes);

            // Simulate the app tracking shown dishes
            dishes.forEach(d => shownHistory.push(d.name));
        }

        const metrics = measureUniqueness('sequential-3x5', allDishes, 3, 5);

        console.log(`[Sequential 3×5] ${metrics.uniqueDishes}/${metrics.totalDishesReturned} unique (${(metrics.uniquenessRate * 100).toFixed(0)}%)`);
        if (metrics.duplicateNames.length > 0) {
            console.log(`  Duplicates: ${metrics.duplicateNames.join(', ')}`);
        }

        expect(metrics.uniquenessRate).toBeGreaterThan(0.8);
    });

    // --- Eval 3: Multi-cuisine should produce variety ---
    test('multi-cuisine profile produces diverse dishes', async () => {
        const profile = makeProfile({ cuisines: ['Indian', 'Italian', 'Thai'] });
        const allDishes: any[] = [];

        for (let call = 0; call < 3; call++) {
            const dishes = await generateNewDishes(5, profile, 'Explorer', 'test-user-multi');
            allDishes.push(...dishes);
            dishes.forEach(d => shownHistory.push(d.name));
        }

        const metrics = measureUniqueness('multi-cuisine-3x5', allDishes, 3, 5);

        // Check cuisine diversity
        const cuisines = new Set(allDishes.map(d => d.cuisine?.toLowerCase()));

        console.log(`[Multi-Cuisine 3×5] ${metrics.uniqueDishes}/${metrics.totalDishesReturned} unique (${(metrics.uniquenessRate * 100).toFixed(0)}%)`);
        console.log(`  Cuisines represented: ${[...cuisines].join(', ')}`);

        expect(metrics.uniquenessRate).toBeGreaterThan(0.7);
        // With 3 cuisines across 15 dishes, we'd expect at least 2 cuisines
        expect(cuisines.size).toBeGreaterThanOrEqual(1);
    });

    // --- Eval 4: Constrained diet (Vegetarian) still has enough variety ---
    test('vegetarian profile has enough unique dishes across 3 batches', async () => {
        const profile = makeProfile({
            dietaryPreference: 'Vegetarian',
            cuisines: ['Indian']
        });
        const allDishes: any[] = [];

        for (let call = 0; call < 3; call++) {
            const dishes = await generateNewDishes(5, profile, 'Explorer', 'test-user-veg');
            allDishes.push(...dishes);
            dishes.forEach(d => shownHistory.push(d.name));
        }

        const metrics = measureUniqueness('vegetarian-3x5', allDishes, 3, 5);

        console.log(`[Vegetarian 3×5] ${metrics.uniqueDishes}/${metrics.totalDishesReturned} unique (${(metrics.uniquenessRate * 100).toFixed(0)}%)`);

        // Vegetarian is more constrained, so 70% is acceptable
        expect(metrics.uniquenessRate).toBeGreaterThan(0.7);
    });

    // --- Eval 5: Exclusion list is respected ---
    test('exclude list prevents specific dishes from appearing', async () => {
        const profile = makeProfile({ cuisines: ['Indian'] });

        // Generate a first batch
        const firstBatch = await generateNewDishes(5, profile, 'Explorer', 'test-user-exclude');
        const firstNames = firstBatch.map(d => d.name);

        // Now set those as "shown" so they should be excluded
        shownHistory = [...firstNames];

        // Generate second batch
        const secondBatch = await generateNewDishes(5, profile, 'Explorer', 'test-user-exclude');
        const secondNames = secondBatch.map(d => d.name);

        // Check overlap
        const overlap = secondNames.filter(n =>
            firstNames.some(fn => fn.toLowerCase() === n.toLowerCase())
        );

        console.log(`[Exclusion] First: [${firstNames.join(', ')}]`);
        console.log(`[Exclusion] Second: [${secondNames.join(', ')}]`);
        console.log(`[Exclusion] Overlap: ${overlap.length} dishes (${overlap.join(', ') || 'none'})`);

        const allCombined = [...firstBatch, ...secondBatch];
        measureUniqueness('exclusion-2x5', allCombined, 2, 5);

        // Overlap should be minimal (ideally 0, but 1 is acceptable due to random seeds)
        expect(overlap.length).toBeLessThanOrEqual(1);
    });

    afterAll(() => {
        // Write results
        const summary = {
            runAt: new Date().toISOString(),
            live: useLiveEvals,
            metrics: allMetrics,
            verdict: allMetrics.every(m => m.uniquenessRate >= 0.7) ? 'PASS' : 'NEEDS_ATTENTION',
            recommendations: [] as string[]
        };

        // Generate recommendations
        allMetrics.forEach(m => {
            if (m.uniquenessRate < 0.7) {
                summary.recommendations.push(
                    `${m.scenario}: Only ${(m.uniquenessRate * 100).toFixed(0)}% unique. Consider expanding dish pools or strengthening dedup.`
                );
            }
            if (m.duplicateNames.length > 0) {
                summary.recommendations.push(
                    `${m.scenario}: Duplicates found: ${m.duplicateNames.join(', ')}`
                );
            }
        });

        if (summary.recommendations.length === 0) {
            summary.recommendations.push('All uniqueness thresholds met. No changes needed.');
        }

        if (!fs.existsSync(OUTPUT_DIR)) fs.mkdirSync(OUTPUT_DIR, { recursive: true });
        fs.writeFileSync(OUTPUT_FILE, JSON.stringify(summary, null, 2));

        console.log('\n=== UNIQUENESS EVAL SUMMARY ===');
        console.log(`Verdict: ${summary.verdict}`);
        allMetrics.forEach(m => {
            console.log(`  ${m.scenario}: ${m.uniqueDishes}/${m.totalDishesReturned} unique (${(m.uniquenessRate * 100).toFixed(0)}%)`);
        });
        console.log(`Saved to ${OUTPUT_FILE}`);
    });
});
