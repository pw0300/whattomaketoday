/**
 * @vitest-environment node
 */
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { generateNewDishes, setSecureGenerateOverride } from '../services/geminiService';
import { UserProfile } from '../types';

// Mock console to avoid noisy output during tests
vi.spyOn(console, 'log').mockImplementation(() => { });
vi.spyOn(console, 'warn').mockImplementation(() => { });
// vi.spyOn(console, 'error').mockImplementation(() => {});
vi.spyOn(console, 'debug').mockImplementation(() => { });

// 1. Mock the dynamic loaders to inject our Firestore mock
const mockAddDoc = vi.fn();
const mockTimestampNow = vi.fn(() => ({ seconds: 123, nanoseconds: 456 }));

vi.mock('../services/firebaseService', () => ({
    db: {}, // Mock DB object
}));
vi.mock('firebase/firestore', () => ({
    collection: vi.fn(),
    addDoc: mockAddDoc,
    Timestamp: { now: mockTimestampNow },
    getFirestore: vi.fn()
}));

// Mock user history
vi.mock('../services/userHistoryService', () => ({
    getShownDishNames: vi.fn(async () => []),
    filterUnseenDishes: (dishes: any[]) => dishes,
    getUserHistory: vi.fn(async () => []),
    analyzeUserPreferences: vi.fn(() => ''),
    trackShownDish: vi.fn(async () => { }),
    trackLikedDish: vi.fn(async () => { }),
    trackDislikedDish: vi.fn(async () => { })
}));

vi.mock('../services/knowledgeGraphService', () => ({
    knowledgeGraph: {
        getRelevantSafetyContext: vi.fn(async () => ''),
        isDishContextSafe: vi.fn(async () => true),
        suggestDishes: vi.fn(async () => [])
    }
}));

vi.mock('../services/pineconeService', () => ({
    pineconeService: {
        hybridSearch: vi.fn(async () => []),
        search: vi.fn(async () => []),
        isAvailable: vi.fn(() => false),
        upsert: vi.fn(async () => { })
    }
}));

vi.mock('../services/contextManagerService', () => ({
    contextManager: {
        currentSession: true,
        initSession: vi.fn(),
        getOptimizedContext: vi.fn(() => ''),
        getCondensedMemory: vi.fn(() => ({ summary: '' }))
    }
}));

describe('HITL Eval Fail-Safe Routing', () => {
    let profile: UserProfile;

    beforeEach(() => {
        vi.clearAllMocks();
        profile = {
            name: 'Test Setup',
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
        } as UserProfile;
    });

    afterEach(() => {
        setSecureGenerateOverride(null);
    });

    test('routes "refusal to answer" string directly to human review queue without retries', async () => {
        let callCount = 0;
        setSecureGenerateOverride(async () => {
            callCount++;
            // Return a string containing 'cannot generate'
            return "I'm sorry, I cannot generate a recipe with those constraints.";
        });

        // Request 1 dish
        const dishes = await generateNewDishes(1, profile, 'Explorer', 'test-user');

        // Expecting an empty array because the single generation failed
        expect(dishes).toEqual([]);

        // There are at least 1 prompt generated, each gets 1 call before failure.
        expect(callCount).toBeGreaterThan(0);

        // Verify it was queued for human review with the correct reason (called for all failing prompts)
        expect(mockAddDoc).toHaveBeenCalled();
        const payload = mockAddDoc.mock.calls[0][1];

        expect(payload).toMatchObject({
            reason: 'Refusal to answer',
            status: 'pending',
            response: "I'm sorry, I cannot generate a recipe with those constraints."
        });
        expect(payload.prompt).toBeDefined();
        expect(payload.profile).toBeDefined();
    });

    test('routes hallucinated generic names to human review queue after exhausting retries', async () => {
        let callCount = 0;
        setSecureGenerateOverride(async () => {
            callCount++;
            return {
                name: "Vegetable Curry", // Known generic/placeholder pattern
                description: "A standard test description of length >= 10.",
                cuisine: "Indian",
                type: "Dinner",
                tags: [],
                healthTags: [],
                macros: { calories: 300 }
            };
        });

        const dishes = await generateNewDishes(1, profile, 'Explorer', 'test-user');

        expect(dishes).toEqual([]);

        // It should try 3 times for a validation failure per prompt
        expect(callCount).toBeGreaterThanOrEqual(3);

        // Verify it was queued for human review with the correct reason AFTER failed attempts
        expect(mockAddDoc).toHaveBeenCalled();
        const payload = mockAddDoc.mock.calls[0][1];

        expect(payload.reason).toContain('Generic placeholder name');
        expect(payload.response.name).toBe("Vegetable Curry");
    });
});
