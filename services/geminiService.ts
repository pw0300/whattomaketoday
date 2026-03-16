import { SchemaType } from "@google/generative-ai";
// Modality not needed or mapped
const Type = SchemaType; // Map Type to SchemaType to avoid changing all usages below
import { Dish, UserProfile, VibeMode, ImageSize, DayPlan } from '../types.ts';
import { STORAGE_KEYS } from '../constants';
import { chunkArray } from '../utils/asyncUtils';

import { sanitizeForFirestore } from '../utils/firestoreUtils.ts';
import { estimateTokens } from '../utils/tokenUtils';
import { CORE_SYSTEM_PROMPT, SAFETY_GUARDRAILS_PROMPT } from '../config/system_instructions';
import { fetchWithTimeout } from '../utils/network';
import { filterStarterRecipes } from '../data/starterRecipes';
import { ensureDishTags } from '../utils/tagUtils';
import { getLocalItem, setLocalItem } from '../utils/storage';
import { rankDishesForProfile, rankRecommendationCandidates, type RecommendationCandidate, type RecommendationRankOptions, type RecommendationSource } from './recommendationService';
import { persistRecommendationRun, type RecommendationCandidateTrace } from './recommendationTraceService';
import { summarizeRecommendationSignals } from './recommendationFeedbackService';

import { retryWithBackoff } from '../utils/asyncUtils';
import { GoogleGenerativeAI } from "@google/generative-ai";
import { env } from '../config/env';
import { getAuthHeaders } from './authHeaders';
import {
  selectModel,
  TaskType,
  getModelForTask,
  embeddingCache,
  requestCoalescer,
  getTokenBudget,
  truncateToTokenBudget,
  calculateComplexity
} from './aiOptimizationService';

// --- DYNAMIC LOADERS ---
const loadKnowledgeGraph = async () => {
  const { knowledgeGraph } = await import('./knowledgeGraphService.ts');
  return knowledgeGraph;
};

const loadFirestore = async () => {
  const [{ db }, firestore] = await Promise.all([
    import('./firebaseService.ts'),
    import('firebase/firestore'),
  ]);
  return { db, ...firestore };
};

// --- CACHING LAYER ---
const CACHE_COLLECTION = 'cached_dishes';
const traceRecommendations = async ({
  userId,
  profile,
  context,
  requestedCount,
  dishes,
  sourceById,
  mode = 'batch',
  note
}: {
  userId?: string;
  profile: UserProfile;
  context: string;
  requestedCount: number;
  dishes: Dish[];
  sourceById: Record<string, RecommendationSource>;
  mode?: 'batch' | 'progressive';
  note?: string;
}) => {
  if (dishes.length === 0) {
    return;
  }

  await persistRecommendationRun({
    userId,
    profile,
    context,
    requestedCount,
    mode,
    note,
    candidates: dishes.map((dish, index) => ({
      dish,
      source: sourceById[dish.id] || 'unknown',
      rank: index + 1,
      score: dish.matchScore
    }))
  });
};

const buildRecommendationRankingOptions = (
  profile: UserProfile,
  overrides: Partial<RecommendationRankOptions> = {},
): RecommendationRankOptions => ({
  strictMedical: profile.strictMedical ?? false,
  mustHaveIngredients: (profile.mustHaveIngredients || []).map((item) => item.name),
  ...overrides,
});

const buildRecommendationTraceCandidate = (
  candidate: RecommendationCandidate,
  rank: number,
): RecommendationCandidateTrace => ({
  dish: candidate.dish,
  source: candidate.source,
  rank,
  retrievalScore: candidate.retrievalScore,
  rerankScore: candidate.rerankScore,
  score: candidate.score ?? candidate.dish.matchScore,
  queryVariant: candidate.queryVariant,
  namespace: candidate.namespace,
  filterApplied: candidate.filterApplied,
  preRerankRank: candidate.preRerankRank,
  postRerankRank: candidate.postRerankRank ?? rank,
  reasonTags: candidate.reasonTags,
});

const normalizeDishName = (value: string) => value.trim().toLowerCase();

const isSafeForProfile = (dish: Dish, profile: UserProfile) => {
  if (profile.dietaryPreference === 'Vegetarian' && dish.tags?.includes('Non-Veg')) return false;
  if (profile.dietaryPreference === 'Non-Vegetarian' && !dish.tags?.includes('Non-Veg') && !dish.tags?.includes('Non-Vegetarian')) return false;
  return true;
};

const VALID_RECOMMENDATION_MEAL_TYPES = new Set(['Breakfast', 'Lunch', 'Dinner', 'Snack']);

const toPineconeRecommendationCandidates = (
  matches: any[],
  profile: UserProfile,
  avoidNames: string[] = [],
): RecommendationCandidate[] => {
  const avoidSet = new Set(avoidNames.map(normalizeDishName));
  return (matches
    .map((match: any) => {
      const metadata = (match.metadata || {}) as Dish;
      const metadataQuality = typeof match._metadataQuality === 'number' ? match._metadataQuality : 0;
      const retrievalScore = match._retrievalScore ?? match._semanticScore ?? match.score ?? 0;
      const normalizedMealType = typeof match._normalizedMealType === 'string' ? match._normalizedMealType : null;
      const resolvedType = VALID_RECOMMENDATION_MEAL_TYPES.has(metadata.type)
        ? metadata.type
        : normalizedMealType && VALID_RECOMMENDATION_MEAL_TYPES.has(normalizedMealType)
          ? normalizedMealType
          : metadata.type;

      if (metadataQuality < 0.25 && retrievalScore < 0.4) {
        return null;
      }

      const dish: Dish = {
        ...metadata,
        id: metadata.id || match.id || crypto.randomUUID(),
        type: resolvedType as Dish['type'],
        image: metadata.image || 'https://picsum.photos/400/400?random=501',
        ingredients: metadata.ingredients || [],
        instructions: metadata.instructions || [],
        allergens: metadata.allergens || [],
        tags: metadata.tags || [],
        healthTags: metadata.healthTags || [],
        macros: metadata.macros || { calories: 0, protein: 0, carbs: 0, fat: 0 },
      };
      return {
        dish,
        source: 'pinecone' as const,
        retrievalScore,
        rerankScore: match._rerankScore ?? match.score,
        score: match.score,
        queryVariant: match._queryVariant,
        namespace: match._namespace,
        filterApplied: match._filterApplied || [],
        preRerankRank: match._preRerankRank,
        postRerankRank: match._postRerankRank,
        reasonTags: Array.isArray(match._reasonTags) ? match._reasonTags : undefined,
      };
    })
    .filter(Boolean) as RecommendationCandidate[])
    .filter((candidate) => isValidDish(candidate.dish))
    .filter((candidate) => isSafeForProfile(candidate.dish, profile))
    .filter((candidate) => !avoidSet.has(normalizeDishName(candidate.dish.name)));
};
export const cacheGeneratedDishes = async (dishes: Dish[]) => {
  try {
    if (dishes.length === 0) return;
    const { db, collection, addDoc, Timestamp } = await loadFirestore();
    if (!db) return;
    const writes = dishes.map(async dish => {
      const cacheable = {
        ...dish,
        createdAt: Timestamp.now(),
        searchTags: [
          ...(dish.tags || []),
          ...(dish.healthTags || []),
          dish.cuisine,
          dish.type
        ]
      };
      const cleanCacheable = sanitizeForFirestore(cacheable);
      await addDoc(collection(db, CACHE_COLLECTION), cleanCacheable);
    });
    const results = await Promise.allSettled(writes);
    const successCount = results.filter(r => r.status === 'fulfilled').length;
    if (successCount > 0) {
      console.log(`[Cache] Saved ${successCount}/${dishes.length} dishes to Firestore.`);
    }
    if (successCount < dishes.length) {
      console.warn(`[Cache] Partial cache write: ${dishes.length - successCount} failed.`);
    }
  } catch (e) {
    console.warn("Cache Write Failed:", e);
  }
};

export const getCachedDishes = async (count: number, profile: UserProfile): Promise<Dish[]> => {
  try {
    const { db, collection, getDocs, query, limit } = await loadFirestore();
    if (!db) return [];
    const ref = collection(db, CACHE_COLLECTION);
    // Increased limit to 100 for better cache coverage
    let q = query(ref, limit(100));
    const snapshot = await getDocs(q);
    const pool = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Dish));

    const knowledgeGraph = await loadKnowledgeGraph();
    const validity = await Promise.all(pool.map(async (d) => {
      // 1. Basic Metadata Check
      // FIX: Handle "Non-Vegetarian" vs "Non-Veg" tag mismatch
      // Standardize check:
      const pTags = d.tags || [];
      const hasMeatTag = pTags.some(t => ['Non-Veg', 'Non-Vegetarian', 'Non Veg', 'NonVeg'].includes(t));

      if (profile.dietaryPreference === 'Vegetarian') {
        if (hasMeatTag) return false;
      } else if (profile.dietaryPreference === 'Vegan') {
        // Vegan: No Meat tag AND No Dairy allergen (or dairy keyword if needed)
        if (hasMeatTag || d.allergens?.includes('Dairy' as any)) return false;
      } else if (profile.dietaryPreference === 'Non-Vegetarian') {
        // Non-Veg: Must have Meat tag.
        // This ensures we don't show pure Veg dishes (Paneer, etc) if user wants Non-Veg.
        if (!hasMeatTag) return false;
      } else if (profile.dietaryPreference !== 'Any') {
        // Other diets (Keto, Paleo): Check if tag matches preference exactly
        if (!d.tags?.includes(profile.dietaryPreference)) return false;
      }

      // Enhanced: Exclude egg dishes for Vegetarian/Vegan (critical for hospital settings)
      if (profile.dietaryPreference === 'Vegetarian' || profile.dietaryPreference === 'Vegan') {
        const eggKeywords = ['egg', 'anda', 'ande', 'omelette', 'omelet'];
        const safeKeywords = ['eggplant', 'baingan', 'brinjal'];
        const hasEgg = [d.name, ...(d.tags || []), ...(d.ingredients?.map(i => i.name) || [])]
          .some(txt => {
            const lower = txt.toLowerCase();
            if (safeKeywords.some(s => lower.includes(s))) return false;
            return eggKeywords.some(e => lower.includes(e));
          });
        if (hasEgg) return false;
      }
      if (d.allergens?.some(a => profile.allergens.includes(a))) return false;

      // 2. Deep Graph Validation (Strict Mode)
      return await knowledgeGraph.isDishContextSafe(d, profile.allergens);
    }));

    const valid = pool.filter((_, index) => validity[index]);

    console.log(`[Cache] Found ${valid.length} valid dishes from pool of ${pool.length}`);
    return rankDishesForProfile(valid, profile, {
      strictMedical: profile.strictMedical ?? false
    }).slice(0, count);
  } catch (e) {
    console.warn("Cache Read Failed:", e);
    return [];
  }
};

// Bulk seed recipes to Firebase from a JSON array (used by Admin/DataSeeder)
export const seedRecipesToFirebase = async (recipes: Dish[]): Promise<number> => {
  let count = 0;
  try {
    const { db, collection, addDoc, Timestamp } = await loadFirestore();
    if (!db) return 0;
    for (const dish of recipes) {
      // Skip incomplete recipes
      if (!dish.name || !dish.ingredients?.length) continue;

      const cacheable = {
        ...dish,
        id: dish.id || crypto.randomUUID(),
        createdAt: Timestamp.now(),
        searchTags: [
          ...(dish.tags || []),
          ...(dish.healthTags || []),
          dish.cuisine,
          dish.type
        ].filter(Boolean)
      };
      const cleanCacheable = sanitizeForFirestore(cacheable);
      await addDoc(collection(db, CACHE_COLLECTION), cleanCacheable);
      count++;
    }
    console.log(`[Seed] Uploaded ${count} recipes to Firestore cache.`);
    return count;
  } catch (e) {
    console.error("Seed Error:", e);
    return count;
  }
};

const fileToBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      const base64 = result.split(',')[1];
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

// --- SCHEMAS ---

const INGREDIENT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    name: { type: Type.STRING },
    quantity: { type: Type.STRING },
    category: { type: Type.STRING, enum: ['Produce', 'Protein', 'Dairy', 'Pantry', 'Spices'] }
  }
};

export const LIGHT_DISH_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    name: { type: Type.STRING },
    localName: { type: Type.STRING },
    description: { type: Type.STRING },
    primaryIngredient: { type: Type.STRING },
    cuisine: { type: Type.STRING },
    type: { type: Type.STRING, enum: ['Breakfast', 'Lunch', 'Dinner', 'Snack'] },
    // ingredients and instructions removed for latency optimization (now in METADATA_DISH_SCHEMA)
    // but kept here if needed for legacy or full generation checks
    ingredients: { type: Type.ARRAY, items: INGREDIENT_SCHEMA },
    instructions: { type: Type.ARRAY, items: { type: Type.STRING } },
    tags: { type: Type.ARRAY, items: { type: Type.STRING } },
    healthTags: { type: Type.ARRAY, items: { type: Type.STRING } },
    macros: {
      type: Type.OBJECT,
      properties: {
        calories: { type: Type.NUMBER },
        protein: { type: Type.NUMBER },
        carbs: { type: Type.NUMBER },
        fat: { type: Type.NUMBER }
      }
    },
    flavorProfile: { type: Type.STRING, enum: ['Sweet', 'Sour', 'Salty', 'Bitter', 'Umami', 'Spicy', 'Savory', 'Balanced'] },
    textureProfile: { type: Type.STRING, enum: ['Crunchy', 'Soft', 'Creamy', 'Chewy', 'Soup/Liquid', 'Dry'] },
    glycemicIndex: { type: Type.STRING, enum: ['Low', 'Medium', 'High'] }
  },
  required: ["name", "description", "cuisine", "type", "tags", "healthTags", "macros"]
};

// Optimized for Latency (Feed Generation)
// Excludes expensive fields: ingredients, instructions
export const METADATA_DISH_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    name: { type: Type.STRING },
    localName: { type: Type.STRING },
    description: { type: Type.STRING },
    cuisine: { type: Type.STRING },
    type: { type: Type.STRING, enum: ['Breakfast', 'Lunch', 'Dinner', 'Snack'] },
    tags: { type: Type.ARRAY, items: { type: Type.STRING } },
    healthTags: { type: Type.ARRAY, items: { type: Type.STRING } },
    macros: {
      type: Type.OBJECT,
      properties: {
        calories: { type: Type.NUMBER }
      }
    },
    flavorProfile: { type: Type.STRING, enum: ['Sweet', 'Sour', 'Salty', 'Bitter', 'Umami', 'Spicy', 'Savory', 'Balanced'] },
    textureProfile: { type: Type.STRING, enum: ['Crunchy', 'Soft', 'Creamy', 'Chewy', 'Soup/Liquid', 'Dry'] },
    glycemicIndex: { type: Type.STRING, enum: ['Low', 'Medium', 'High'] }
  },
  required: ["name", "description", "cuisine", "type", "tags", "healthTags", "macros"]
};



const FULL_RECIPE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    ingredients: { type: Type.ARRAY, items: INGREDIENT_SCHEMA },
    instructions: { type: Type.ARRAY, items: { type: Type.STRING } }
  },
  required: ["ingredients", "instructions"]
};


// --- TOKEN BUDGETING & OPTIMIZATION ---

// Strict budgeting for speed
const BUDGETS = {
  feed: 1000,      // Fast (<2s)
  cook: 3000,      // Detailed (~4s)
  analyze: 4000    // Complex (~5-8s)
};

export const getConstrainedContext = (context: string, maxTokens: number): string => {
  const tokens = estimateTokens(context);
  if (tokens <= maxTokens) return context;
  console.debug(`[Context] Truncating context from ${tokens} to ${maxTokens} tokens`);
  return context.slice(0, maxTokens * 4);
};

const MEALS_PER_WEEK = 14;

const normalizeMustHaveIngredients = (items: UserProfile['mustHaveIngredients'] = []) => {
  return items
    .map(item => ({
      name: item.name.trim(),
      frequency: Math.max(1, Math.min(7, Math.round(item.frequencyPerWeek || 1)))
    }))
    .filter(item => item.name.length > 0)
    .sort((a, b) => b.frequency - a.frequency);
};

const buildMustHaveQueue = (items: UserProfile['mustHaveIngredients'] = [], totalCount: number = 0) => {
  const normalized = normalizeMustHaveIngredients(items);
  if (normalized.length === 0) return [];
  const queue: string[] = [];
  normalized.forEach(item => {
    const target = Math.max(0, Math.round((item.frequency / MEALS_PER_WEEK) * Math.max(0, totalCount)));
    for (let i = 0; i < target; i += 1) {
      queue.push(item.name);
    }
  });
  return queue;
};

const buildMustHaveDirective = (ingredient: string | null) => {
  if (!ingredient) return '';
  return `HIGH PRIORITY INGREDIENT: ${ingredient}. Prefer including it; if included, mention "${ingredient}" in the dish name.`;
};

const KG_NO_CONSTRAINTS_MESSAGE = 'No specific ingredient constraints found in KG.';

export const buildDynamicConstraintPrompt = async (profile: UserProfile): Promise<string> => {
  const knowledgeGraph = await loadKnowledgeGraph();
  const parts: string[] = [];
  if (profile.dietaryPreference !== 'Any') parts.push(`Diet: ${profile.dietaryPreference}`);
  if (profile.dietaryPreference === 'Non-Vegetarian') {
    parts.push('Include meat, chicken, fish, or eggs. Avoid vegetarian-only dishes.');
  }
  if (profile.allergens.length > 0) parts.push(`No: ${profile.allergens.join(', ')}`);

  // Critical restrictions first (always kept)
  let context = parts.join('. ');

  const allergenRules = await knowledgeGraph.getRelevantSafetyContext(profile.allergens, profile.conditions);

  const optionalParts: string[] = [];
  if (allergenRules && allergenRules !== KG_NO_CONSTRAINTS_MESSAGE) optionalParts.push(allergenRules);
  if (profile.allergenNotes) optionalParts.push(`Allergen Details: "${profile.allergenNotes}"`);
  if (profile.conditions.length > 0) optionalParts.push(`Health: ${profile.conditions.join(', ')}`);
  if (profile.conditionNotes) optionalParts.push(`Health Details: "${profile.conditionNotes}"`);

  if (profile.cuisines && profile.cuisines.length > 0) {
    optionalParts.push(`PREFERRED CUISINES (PRIORITIZE): ${profile.cuisines.join(', ')}`);
  }
  if (profile.spicePreference && profile.spicePreference !== 'Any') {
    optionalParts.push(`Spice Preference: ${profile.spicePreference}`);
  }
  if (profile.mustHaveIngredients && profile.mustHaveIngredients.length > 0) {
    const ingredientPrefs = profile.mustHaveIngredients
      .map(item => `${item.name} (${item.frequencyPerWeek}x/week)`)
      .join(', ');
    optionalParts.push(`High priority ingredients: ${ingredientPrefs}. Aim to include them often, but not necessarily in every dish.`);
  }
  if (profile.cuisineNotes) optionalParts.push(`MUST HAVE: "${profile.cuisineNotes}"`);
  if (profile.customNotes) optionalParts.push(`Custom Note: "${profile.customNotes}"`);
  if (profile.additionalNotes) optionalParts.push(`Additional Info: "${profile.additionalNotes}"`);
  if (profile.healthReportSummary) optionalParts.push(`Health Report: "${profile.healthReportSummary}"`);
  if (profile.dislikedDishes && profile.dislikedDishes.length > 0) {
    optionalParts.push(`Do NOT suggest: ${profile.dislikedDishes.join(', ')}`);
  }
  if (profile.likedDishes && profile.likedDishes.length > 0) {
    optionalParts.push(`USER FAVORITES (suggest similar): ${profile.likedDishes.slice(-5).join(', ')}`);
  }
  const tasteProfile = summarizeRecommendationSignals(profile.recommendationSignals);
  if (tasteProfile) optionalParts.push(tasteProfile);

  // Append optional parts until budget hit (Feed Budget used here as default)
  const budget = BUDGETS.feed - estimateTokens(context);
  const optionalContext = getConstrainedContext(optionalParts.join('. '), Math.max(0, budget));
  if (!context && !optionalContext) return '';
  if (!context) return optionalContext;
  return context + (optionalContext ? '. ' + optionalContext : '');
};

/**
 * Validate that a dish response has all required fields
 * Prevents blank/incomplete cards from being shown
 */
export const evaluateDish = (dish: any): { valid: boolean; reason?: string } => {
  if (!dish || typeof dish !== 'object') {
    return { valid: false, reason: "Dish is null or not object" };
  }
  if (!dish.name || typeof dish.name !== 'string' || dish.name.trim().length < 2) {
    return { valid: false, reason: "Invalid name" };
  }
  if (!dish.description || typeof dish.description !== 'string' || dish.description.trim().length < 10) {
    return { valid: false, reason: "Invalid description" };
  }
  if (!dish.cuisine || typeof dish.cuisine !== 'string') {
    return { valid: false, reason: "Missing cuisine" };
  }
  if (!dish.type || typeof dish.type !== 'string') {
    return { valid: false, reason: "Missing type" };
  }

  // --- QUALITY & HALLUCINATION CHECK ---
  const invalidNames = [
    'recipe', 'dish', 'meal', 'food', 'breakfast', 'lunch', 'dinner', 'snack',
    'dairy-free', 'gluten-free', 'vegan', 'vegetarian', 'paleo', 'keto',
    'unknown', 'generated', 'ai'
  ];
  const lowerName = dish.name.toLowerCase();

  // 1. Check for exact generic names or "X Recipe" patterns
  if (invalidNames.includes(lowerName)) {
    return { valid: false, reason: `Generic name hallucination: "${dish.name}"` };
  }

  // 2. Check for "Free Recipe" patterns (e.g. "Dairy-Free and Egg-Free Recipe")
  if (lowerName.includes('free recipe') || lowerName.includes('free dish')) {
    return { valid: false, reason: `Constraint-name hallucination: "${dish.name}"` };
  }

  // 3. Reject overly generic/placeholder names
  const genericPhrases = [
    'roti with sabzi',
    'roti sabzi',
    'mix veg',
    'mixed veg',
    'vegetable curry',
    'daily special',
    'chef special'
  ];
  if (genericPhrases.some(p => lowerName.includes(p)) || lowerName === 'sabzi' || lowerName === 'thali') {
    return { valid: false, reason: `Generic placeholder name: "${dish.name}"` };
  }

  return { valid: true };
};

export const isValidDish = (dish: any): boolean => {
  const evalResult = evaluateDish(dish);
  if (!evalResult.valid) {
    console.debug(`[Validation] FAILED: ${evalResult.reason}`, dish);
  }
  return evalResult.valid;
};

/**
 * Build optimized prompt - uses user's cuisine preferences when available.
 * Includes Protein Rotation (bias fix) and Few-Shot examples.
 */
export const buildRecipePrompt = async (
  constraints: string,
  userCuisines?: string[],
  dietaryPreference?: string
): Promise<string> => {
  const seed = Math.floor(Math.random() * 100);
  const techniques = ['grilled', 'roasted', 'stir-fried', 'steamed', 'sauteed', 'dum cooked', 'tandoori'];
  const randomTechnique = techniques[seed % techniques.length];

  // --- 1. PROTEIN ROTATION (Bias Fix for Non-Veg) ---
  let proteinConstraint = "";
  let fewShotTag = "Vegetarian"; // Default for few-shot fetching

  if (dietaryPreference === 'Non-Vegetarian') {
    const proteins = ['Chicken', 'Mutton', 'Fish', 'Egg', 'Prawns'];
    // Weighted selection: Chicken 40%, Mutton 25%, Fish 20%, Egg 10%, Prawns 5%
    const roll = Math.random();
    let selectedProtein = 'Chicken';
    if (roll > 0.40) selectedProtein = 'Mutton';
    if (roll > 0.65) selectedProtein = 'Fish';
    if (roll > 0.85) selectedProtein = 'Egg';
    if (roll > 0.95) selectedProtein = 'Prawns';

    proteinConstraint = `MAIN INGREDIENT MUST BE: ${selectedProtein}. Do NOT suggest Paneer, Tofu, or vegetarian dishes.`;
    fewShotTag = selectedProtein;
  }

  // --- 2. FEW-SHOT INJECTION (from Golden Dataset) ---
  let fewShotPrompt = "";
  try {
    const { getGoldenExamples } = await import('./datasetService');
    const examples = await getGoldenExamples(fewShotTag, 2);
    if (examples.length > 0) {
      fewShotPrompt = `
EXAMPLES OF HIGH-QUALITY DISHES (follow this style):
${examples.map(d => `- ${d.name}: ${d.description?.slice(0, 60)}... [${d.cuisine}]`).join('\n')}
`;
    }
  } catch (e) {
    // Silent fail - few-shot is optional optimization
  }

  // --- 3. CUISINE SELECTION ---
  let targetCuisine: string;
  if (userCuisines && userCuisines.length > 0) {
    targetCuisine = userCuisines[seed % userCuisines.length];
  } else {
    const fallbackCuisines = ['Italian', 'Thai', 'Indian', 'Chinese', 'Mediterranean'];
    targetCuisine = fallbackCuisines[seed % fallbackCuisines.length];
  }

  // --- 4. ASSEMBLE PROMPT ---
  const constraintSection = constraints ? `CRITICAL CONSTRAINTS: ${constraints}\n` : '';
  const proteinSection = proteinConstraint ? `${proteinConstraint}\n` : '';

  // REPEAT SYSTEM PROMPT AT START AND END FOR MAXIMUM ALIGNMENT (Sandwich Pattern)
  return `${CORE_SYSTEM_PROMPT}

${fewShotPrompt}

${constraintSection}${proteinSection}

${SAFETY_GUARDRAILS_PROMPT}

${CORE_SYSTEM_PROMPT}

Generate a ${targetCuisine} ${randomTechnique} dish. Seed:${seed}`;
};

export type SecureGenerateOptions = {
  profile?: UserProfile;
  complexity?: 'low' | 'medium' | 'high';
};

type SecureGenerateFn = (
  prompt: any,
  schema: any,
  taskType?: TaskType,
  options?: SecureGenerateOptions
) => Promise<any>;

let secureGenerateOverride: SecureGenerateFn | null = null;

export const setSecureGenerateOverride = (override: SecureGenerateFn | null) => {
  secureGenerateOverride = override;
};

export const queueForHumanReview = async (
  prompt: string,
  response: any,
  reason: string,
  profile?: UserProfile
) => {
  try {
    const { db, collection, addDoc, Timestamp } = await loadFirestore();
    if (!db) return;
    const payload = {
      prompt,
      response: response || null,
      reason,
      profile: profile ? sanitizeForFirestore(profile) : null,
      createdAt: Timestamp.now(),
      status: 'pending'
    };
    await addDoc(collection(db, 'human_review_queue'), payload);
    console.log(`[HITL] Queued failed generation for human review. Reason: ${reason}`);
  } catch (error) {
    console.error("[HITL] Failed to queue for human review:", error);
  }
};

/**
 * Generate a single dish with retry on validation failure
 */
const generateSingleDishWithRetry = async (
  prompt: string,
  maxRetries: number = 3,
  options?: SecureGenerateOptions
): Promise<any | null> => {
  let lastFailureReason = "Unknown error";
  let lastFailedResponse: any = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const generateFn = secureGenerateOverride ?? secureGenerate;
      const result = await generateFn(prompt, METADATA_DISH_SCHEMA, 'feed', options);

      // Check for refusal
      if (typeof result === 'string' && result.toLowerCase().includes('cannot generate')) {
        lastFailureReason = "Refusal to answer";
        lastFailedResponse = result;
        break; // Don't retry a hard refusal
      }

      const evalResult = evaluateDish(result);
      if (evalResult.valid) {
        return result;
      }

      lastFailureReason = evalResult.reason || "Validation failed";
      lastFailedResponse = result;

      if (attempt < maxRetries) {
        console.log(`[Gemini Retry] Attempt ${attempt} failed: ${lastFailureReason}, retrying...`);
      }
    } catch (e: any) {
      lastFailureReason = e?.message || "Execution error";
      console.error(`[Gemini Retry] Attempt ${attempt} error:`, e);
    }
  }

  console.warn(`[Gemini Quality] Failed to generate valid dish after ${maxRetries} attempts. Queueing for human review...`);
  await queueForHumanReview(prompt, lastFailedResponse, lastFailureReason, options?.profile);
  return null;
};

const EMBEDDING_MODEL = getModelForTask('embed');

// Client SDK fallback (only used if proxy fails, e.g., local dev without serverless)
const genAI = env.gemini.apiKey ? new GoogleGenerativeAI(env.gemini.apiKey) : null;

// Helper: Strip Markdown wrapping (```json ... ```)
const cleanJsonOutput = (text: string): string => {
  let clean = text.trim();
  // Remove markdown code blocks if present
  if (clean.startsWith('```')) {
    clean = clean.replace(/^```(?:json)?/i, '').replace(/```$/, '');
  }
  return clean.trim();
};

/**
 * Enhanced embedding with LRU Caching
 */
export const generateEmbedding = async (text: string): Promise<number[] | null> => {
  // Optimization: Check cache first (saves ~200ms and API cost)
  const cached = embeddingCache.get(text);
  if (cached) return cached;

  try {
    // Optimization: Request coalescing for identical in-flight embeddings
    return await requestCoalescer.request(`embed:${text}`, async () => {
      // Preference: Secure Server-Side Proxy
      if (typeof window !== 'undefined') {
        try {
          console.debug("[Gemini] Generating embedding via secure proxy...");
          const authHeaders = await getAuthHeaders();
          const response = await fetchWithTimeout('/api/embed', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...authHeaders },
            body: JSON.stringify({ text, modelName: EMBEDDING_MODEL }),
            timeoutMs: 10000
          });
          if (response.ok) {
            const embedding = await response.json();
            embeddingCache.set(text, embedding);
            return embedding;
          }
        } catch (e) {
          console.warn("[Gemini] Proxy embedding failed, falling back to client SDK.", e);
        }
      }

      // Fallback: Client SDK directly
      if (!genAI) {
        console.warn("[Gemini] Embedding disabled - No client API key and proxy failed.");
        return null;
      }

      const model = genAI.getGenerativeModel({ model: EMBEDDING_MODEL });
      const result = await model.embedContent(text);
      const embedding = result.embedding.values;

      // Cache for future use
      if (embedding) {
        embeddingCache.set(text, embedding);
      }

      return embedding;
    });
  } catch (e) {
    console.error("Embedding Error:", e);
    return null;
  }
};

// NEW: Seeded Prompt for Specific Dish Generation (Cheaper/Faster/Safer)
export const buildSeededRecipePrompt = (dishName: string, constraints: string): string => {
  const constraintSection = constraints
    ? `CRITICAL INSTRUCTIONS:\nSTRICTLY FOLLOW THESE CONSTRAINTS: ${constraints}\n(Any violation of diet/allergens is a critical failure.)\n\n`
    : '';

  // REPEAT SYSTEM PROMPT AT START AND END FOR MAXIMUM ALIGNMENT (Sandwich Pattern)
  return `${CORE_SYSTEM_PROMPT}

${constraintSection}

${SAFETY_GUARDRAILS_PROMPT}

${CORE_SYSTEM_PROMPT}

Generate the recipe for "${dishName}". Complete all schema fields including description and macros.`;
};

/**
 * Enhanced secure generation with Adaptive Model Selection
 */
export const secureGenerate = async (
  prompt: any,
  schema: any,
  taskType: TaskType = 'feed',
  options: SecureGenerateOptions = {}
): Promise<any> => {
  // Coalesce identical requests (Dedup)
  // Coalesce identical requests (Dedup)
  const promptStr = typeof prompt === 'string' ? prompt : JSON.stringify(prompt);

  // FIX: Use simple hash of full prompt to avoid collision on common prefixes
  let hash = 0;
  for (let i = 0; i < promptStr.length; i++) {
    hash = ((hash << 5) - hash) + promptStr.charCodeAt(i);
    hash |= 0; // Convert to 32bit integer
  }
  const coalesceKey = `gen:${taskType}:${hash}:${JSON.stringify(schema).length}`;

  return requestCoalescer.request(coalesceKey, async () => {
    return retryWithBackoff(async () => {
      // STRATEGY: Proxy-First (Blaze Plan - Secure)
      // 1. Always try the server-side proxy first (/api/generate) - keeps API key secure on server.
      // 2. Only fall back to client SDK if proxy unavailable (local dev without serverless).

      // Optimization: Select optimal model and budget
      const complexity = options.complexity ?? (options.profile ? calculateComplexity(options.profile) : undefined);
      const modelConfig = selectModel(taskType, complexity);
      const tokenBudget = getTokenBudget(taskType);

      // Optimization: Truncate prompt if needed
      const safePrompt = typeof prompt === 'string'
        ? truncateToTokenBudget(prompt, tokenBudget.maxInputTokens)
        : prompt;

      const runGenerate = async (modelName: string): Promise<any> => {
        const body: any = {
          schema,
          modelName,
          taskType,
          ...(complexity ? { complexity } : {}),
          ...(options.profile
            ? {
              profile: {
                allergens: options.profile.allergens || [],
                dietaryPreference: options.profile.dietaryPreference || 'Any'
              }
            }
            : {}),
          config: {
            maxOutputTokens: modelConfig.maxOutputTokens,
            temperature: modelConfig.temperature
          }
        };

        if (typeof safePrompt === 'string') {
          body.prompt = safePrompt;
        } else {
          body.contents = safePrompt;
        }

        try {
          if (typeof window === 'undefined') {
            throw new Error("Skipping proxy in Node environment");
          }

          console.debug(`[Gemini] Generating via secure proxy: ${modelName} (Task: ${taskType})`);

          const authHeaders = await getAuthHeaders();
          const response = await fetchWithTimeout('/api/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...authHeaders },
            body: JSON.stringify(body),
            timeoutMs: 15000
          });

          if (response.ok) {
            return await response.json();
          }

          const errorBody = await response.text().catch(() => '');
          throw new Error(`Proxy returned ${response.status}: ${errorBody.slice(0, 200)}`);
        } catch (proxyError) {
          console.warn("[Gemini] Proxy failed, falling back to client SDK:", proxyError);
          const model = genAI.getGenerativeModel({
            model: modelName,
            generationConfig: {
              responseMimeType: "application/json",
              responseSchema: schema,
              temperature: modelConfig.temperature,
              candidateCount: 1,
              maxOutputTokens: modelConfig.maxOutputTokens
            }
          });

          try {
            const result = await model.generateContent(safePrompt);
            const responseText = result.response.text();
            return JSON.parse(cleanJsonOutput(responseText));
          } catch (error) {
            if (taskType === 'cook' && modelName !== 'gemini-2.5-flash') {
              console.warn('[Gemini] Cook model failed; falling back to gemini-2.5-flash.');
              return await runGenerate('gemini-2.5-flash');
            }
            throw error;
          }
        }
      };

      return await runGenerate(modelConfig.model);
    });
  });
};

// --- SPECULATIVE PRE-GENERATION ---

let preGeneratedDishes: Dish[] = [];
let isPrefetching = false;
const PREFETCH_THRESHOLD = 2;

const getStarterFallback = (count: number, profile: UserProfile, avoidNames: string[] = []): Dish[] => {
  const avoidSet = new Set(avoidNames.map(n => n.toLowerCase()));
  let candidates = filterStarterRecipes({
    dietaryPreference: profile.dietaryPreference,
    allergens: profile.allergens,
    cuisines: profile.cuisines
  }).filter(d => !avoidSet.has(d.name.toLowerCase()));

  // If cuisine preference is too restrictive, relax it while keeping safety constraints.
  if (candidates.length < count && profile.cuisines && profile.cuisines.length > 0) {
    setLocalItem(STORAGE_KEYS.CUISINE_RELAXED_NOTICE, 'true');
    const seen = new Set(candidates.map(d => d.name.toLowerCase()));
    const relaxed = filterStarterRecipes({
      dietaryPreference: profile.dietaryPreference,
      allergens: profile.allergens
    }).filter(d => !avoidSet.has(d.name.toLowerCase()) && !seen.has(d.name.toLowerCase()));
    candidates = [...candidates, ...relaxed];
  }

  return rankDishesForProfile(candidates, profile, {
    strictMedical: profile.strictMedical ?? false
  }).slice(0, count);
};

export const prefetchDishes = async (userId: string, profile: UserProfile) => {
  // Don't prefetch if we have enough buffer or already working
  if (preGeneratedDishes.length >= 3 || isPrefetching) return;

  isPrefetching = true;
  console.log(`[Gemini Latency] Starting background pre-generation...`);
  try {
    const background = await generateNewDishes(3, profile, 'Explorer', userId, true);
    if (background.length > 0) {
      preGeneratedDishes.push(...background);
      console.log(`[Gemini Latency] Pre-fetched ${background.length} dishes. Buffer size: ${preGeneratedDishes.length}`);
    }
  } catch (e) {
    console.warn(`[Gemini Latency] Pre-fetch failed`, e);
  } finally {
    isPrefetching = false;
  }
};

/**
 * Generate a batch of new dishes
 */
export const generateNewDishes = async (
  count: number = 3,
  userProfile: UserProfile,
  context: VibeMode = 'Explorer',
  userId?: string,
  isBackground: boolean = false
): Promise<Dish[]> => {
  try {
    if (!isBackground && preGeneratedDishes.length > 0) {
      const needed = count;
      const served = preGeneratedDishes.splice(0, needed);
      console.log(`[Gemini Latency] Instant Serve: ${served.length} dishes from pre-fetch buffer.`);

      if (preGeneratedDishes.length < PREFETCH_THRESHOLD && userId) {
        prefetchDishes(userId, userProfile);
      }

      if (served.length >= count) return served;

      const remainder = count - served.length;
      console.log(`[Gemini Latency] Partial Hit. fetching ${remainder} more directly.`);
      const more = await generateNewDishes(remainder, userProfile, context, userId, true);
      return [...served, ...more];
    }

    const { getShownDishNames, filterUnseenDishes } = await import('./userHistoryService');
    const shownDishNames = userId ? await getShownDishNames(userId) : [];
    const rankingOptions = buildRecommendationRankingOptions(userProfile);

    const cachedRaw = await getCachedDishes(count * 3, userProfile);
    const cached = filterUnseenDishes(cachedRaw, shownDishNames).slice(0, Math.max(count * 2, 6));
    const cachedCandidates: RecommendationCandidate[] = cached.map((dish) => ({
      dish,
      source: 'cached',
    }));

    const starterFallback = getStarterFallback(
      Math.max(count * 2, 6),
      userProfile,
      [...shownDishNames, ...cached.map((dish) => dish.name)],
    );
    const starterCandidates: RecommendationCandidate[] = starterFallback.map((dish) => ({
      dish,
      source: 'starter',
    }));

    let availableCandidates = rankRecommendationCandidates(
      [...cachedCandidates, ...starterCandidates],
      userProfile,
      rankingOptions,
    ).slice(0, count);

    if (availableCandidates.length >= count) {
      console.log(`[Gemini Telemetry] Local-first hit - Served ${availableCandidates.length}/${count} dishes from cache/starter`);
      if (userId && !isBackground) {
        await persistRecommendationRun({
          userId,
          profile: userProfile,
          context: `batch_${context.toLowerCase()}`,
          requestedCount: count,
          mode: 'batch',
          note: 'local_cache_and_starter_only',
          candidates: availableCandidates.map((candidate, index) => buildRecommendationTraceCandidate(candidate, index + 1)),
        });
      }
      return availableCandidates.map((candidate) => candidate.dish);
    }

    const constraints = await buildDynamicConstraintPrompt(userProfile);
    const complexity = calculateComplexity(userProfile);
    const remainingAfterLocal = count - availableCandidates.length;

    if (remainingAfterLocal > 0 && userId) {
      try {
        const { contextManager } = await import('./contextManagerService');
        const { pineconeService } = await import('./pineconeService');

        const cuisineSample = (userProfile.cuisines || []).length > 5
          ? `${userProfile.cuisines.slice(0, 3).join(', ')} and ${userProfile.cuisines.length - 3} others`
          : userProfile.cuisines.join(', ');

        const memoryContext = contextManager.getCondensedMemory()?.summary || '';
        const queryText = `Search for: ${constraints}. User prefers: ${cuisineSample}. Recent Context: ${memoryContext}`.trim();

        console.log(`[Gemini] Semantic Search Query (Condensed): "${queryText.slice(0, 75)}..."`);

        const similar = await pineconeService.expandedSearch(queryText, 'dishes', {
          topK: count * 2,
          minResults: Math.max(remainingAfterLocal, 4),
          userInteractionCount: 5,
          profile: userProfile,
          rerank: {
            profile: userProfile,
            sessionContext: memoryContext,
            query: queryText
          }
        });

        const vectorCandidates = toPineconeRecommendationCandidates(similar, userProfile, shownDishNames);
        availableCandidates = rankRecommendationCandidates(
          [...availableCandidates, ...vectorCandidates],
          userProfile,
          buildRecommendationRankingOptions(userProfile, { sessionContext: memoryContext }),
        ).slice(0, count);

        console.log(`[Gemini] Vector enrichment merged ${vectorCandidates.length} dishes.`);
      } catch (e) {
        console.warn('[Gemini] Vector Search Failed:', e);
      }
    }

    if (availableCandidates.length >= count) {
      console.log(`[Gemini Telemetry] Local + Pinecone hit - Served ${availableCandidates.length}/${count} dishes without generation`);
      if (userId && !isBackground) {
        await persistRecommendationRun({
          userId,
          profile: userProfile,
          context: `batch_${context.toLowerCase()}`,
          requestedCount: count,
          mode: 'batch',
          note: 'local_and_pinecone_only',
          candidates: availableCandidates.map((candidate, index) => buildRecommendationTraceCandidate(candidate, index + 1)),
        });
      }
      return availableCandidates.map((candidate) => candidate.dish);
    }

    const generationNeeded = count - availableCandidates.length;
    const { getUserHistory, analyzeUserPreferences } = await import('./userHistoryService');

    let preferencePrompt = '';
    let kgCandidates: string[] = [];
    const mustHaveQueue = buildMustHaveQueue(userProfile.mustHaveIngredients || [], generationNeeded);
    let mustHaveIndex = 0;

    if (userId) {
      const { contextManager } = await import('./contextManagerService');

      if (!contextManager.currentSession) contextManager.initSession(userId);

      preferencePrompt = contextManager.getOptimizedContext('feed');

      if (!preferencePrompt) {
        const history = await getUserHistory(userId);
        const summary = analyzeUserPreferences(history);
        if (summary) {
          preferencePrompt = getConstrainedContext(`\n\nUSER FEEDBACK:${summary}`, 200);
        }
      }

      const knowledgeGraph = await loadKnowledgeGraph();
      const safeCandidates = await knowledgeGraph.suggestDishes({
        dietaryPreference: userProfile.dietaryPreference,
        allergens: userProfile.allergens,
        cuisines: userProfile.cuisines
      });

      kgCandidates = safeCandidates
        .map(d => d.displayName)
        .filter(name => !shownDishNames.includes(name));
    }

    const exclusionList = shownDishNames.length > 0
      ? `\nAvoid: ${shownDishNames.slice(-10).join(', ')}`
      : '';

    const prompts: string[] = [];

    while (kgCandidates.length > 0 && prompts.length < generationNeeded) {
      const seed = kgCandidates.shift();
      if (seed) prompts.push(buildSeededRecipePrompt(seed, constraints) + preferencePrompt);
    }

    while (prompts.length < generationNeeded + 1) {
      const mustHaveIngredient = mustHaveIndex < mustHaveQueue.length
        ? mustHaveQueue[mustHaveIndex++]
        : null;
      const mustHaveDirective = buildMustHaveDirective(mustHaveIngredient);
      const uniqueSeed = `Seed:${Date.now()}-${prompts.length}-${Math.random().toString(36).slice(2, 8)}`;
      prompts.push(await buildRecipePrompt(constraints, userProfile.cuisines, userProfile.dietaryPreference) + preferencePrompt + exclusionList + `\n${mustHaveDirective}\n${uniqueSeed}`);
    }

    const CHUNK_SIZE = 2;
    const taskChunks = chunkArray(prompts, CHUNK_SIZE);

    const allResults = [];
    for (const chunk of taskChunks) {
      const chunkTasks = chunk.map(p => generateSingleDishWithRetry(p, 3, { complexity, profile: userProfile }));
      const chunkResults = await Promise.all(chunkTasks);
      allResults.push(...chunkResults);
      const validCount = allResults.filter(r => r !== null).length;
      if (validCount >= generationNeeded) break;
    }

    const newDishes: Dish[] = allResults
      .filter(r => r !== null)
      .map((d: any) => ({
        id: d.name.replace(/\s+/g, '-').toLowerCase() + '-' + Date.now() + Math.random(),
        name: d.name,
        localName: d.localName,
        description: d.description,
        cuisine: d.cuisine,
        type: d.type,
        ingredients: [],
        instructions: [],
        allergens: [],
        prepTime: Math.floor(Math.random() * 30) + 15,
        macros: {
          calories: d.macros?.calories || 300 + Math.floor(Math.random() * 400),
          protein: 0,
          carbs: 0,
          fat: 0
        },
        image: d.image || null,
        tags: d.tags || [],
        healthTags: d.healthTags || [],
        matchScore: 85 + Math.floor(Math.random() * 10),
        generatedAt: Date.now(),
        flavorProfile: d.flavorProfile || 'Balanced',
        textureProfile: d.textureProfile || 'Soft',
        glycemicIndex: d.glycemicIndex || 'Medium'
      }));

    const uniqueBatch = newDishes.filter((dish, index, self) =>
      index === self.findIndex((candidate) => candidate.name === dish.name)
    );

    if (uniqueBatch.length > 0) {
      void cacheGeneratedDishes(uniqueBatch);

      (async () => {
        try {
          const { pineconeService } = await import('./pineconeService');
          const vectorRecords = uniqueBatch.map(d => {
            const normalizedTags = ensureDishTags(d);
            const metadata: any = { ...d, _type: 'dish', tags: normalizedTags, healthTags: d.healthTags || [] };

            metadata.image = d.image || '';
            metadata.localName = d.localName || '';

            if (d.macros) metadata.macros = JSON.stringify(d.macros);
            if (d.ingredients) metadata.ingredients = JSON.stringify(d.ingredients);
            if (d.instructions) metadata.instructions = JSON.stringify(d.instructions);

            return {
              id: d.id,
              text: `${d.name} ${d.description} ${d.cuisine} ${normalizedTags.join(' ')}`,
              metadata
            };
          });

          await pineconeService.upsert(vectorRecords, 'dishes');
          console.log(`[Gemini] Upserted ${uniqueBatch.length} new dishes to Vector DB.`);
        } catch (e) {
          console.error('[Gemini] Vector Upsert Failed:', e);
        }
      })();
    }

    const generatedCandidates: RecommendationCandidate[] = uniqueBatch.map((dish) => ({
      dish,
      source: 'generated',
    }));
    const finalCandidates = rankRecommendationCandidates(
      [...availableCandidates, ...generatedCandidates],
      userProfile,
      rankingOptions,
    ).slice(0, count);

    if (userId && !isBackground && finalCandidates.length > 0) {
      await persistRecommendationRun({
        userId,
        profile: userProfile,
        context: `batch_${context.toLowerCase()}`,
        requestedCount: count,
        mode: 'batch',
        candidates: finalCandidates.map((candidate, index) => buildRecommendationTraceCandidate(candidate, index + 1)),
      });
    }

    return finalCandidates.map((candidate) => candidate.dish);
  } catch (error) {
    console.error('Error generating new dishes:', error);
    try {
      const cachedFallback = await getCachedDishes(count, userProfile);
      if (cachedFallback.length > 0) {
        console.warn(`[Gemini] Fallback to cache: ${cachedFallback.length} dishes`);
        return cachedFallback.slice(0, count);
      }
    } catch (e) {
      console.warn('[Gemini] Cache fallback failed:', e);
    }

    const starterFallback = getStarterFallback(count, userProfile);
    if (starterFallback.length > 0) {
      console.warn(`[Gemini] Fallback to starter recipes: ${starterFallback.length} dishes`);
      return starterFallback;
    }

    return [];
  }
};
// Progressive loading - shows dishes as they arrive
export const generateNewDishesProgressive = async (
  count: number,
  userProfile: UserProfile,
  onDishReady: (dish: Dish) => void,
  context: VibeMode = 'Explorer',
  avoidNames: string[] = []
): Promise<RecommendationCandidateTrace[]> => {
  const constraints = await buildDynamicConstraintPrompt(userProfile);
  const complexity = calculateComplexity(userProfile);
  let currentAvoidList = [...avoidNames];
  let dishesGenerated = 0;
  const traceUserId = userProfile.uid || getLocalItem('session_id') || undefined;
  const emittedCandidates: RecommendationCandidateTrace[] = [];
  const mustHaveQueue = buildMustHaveQueue(userProfile.mustHaveIngredients || [], count);
  let mustHaveIndex = 0;
  const rankingOptions = buildRecommendationRankingOptions(userProfile);

  try {
    const { pineconeService } = await import('./pineconeService');
    const { contextManager } = await import('./contextManagerService');

    const cuisineSample = (userProfile.cuisines || []).slice(0, 3).join(', ');
    const memoryContext = contextManager.getCondensedMemory()?.summary || '';
    const queryText = `Search for: ${constraints}. User prefers: ${cuisineSample}. Recent Context: ${memoryContext}`.trim();

    console.log(`[Gemini RAG] Searching Second Brain for: "${queryText.slice(0, 50)}..."`);
    const similar = await pineconeService.expandedSearch(queryText, 'dishes', {
      topK: count * 2,
      minResults: Math.max(count, 4),
      alpha: 0.6,
      profile: userProfile,
      rerank: {
        profile: userProfile,
        sessionContext: memoryContext,
        query: queryText
      }
    });

    const rankedCandidates = rankRecommendationCandidates(
      toPineconeRecommendationCandidates(similar, userProfile, currentAvoidList),
      userProfile,
      rankingOptions,
    );

    for (const candidate of rankedCandidates) {
      if (dishesGenerated >= count) break;
      console.log(`[Gemini RAG] Found match in DB: ${candidate.dish.name}`);
      onDishReady(candidate.dish);
      emittedCandidates.push(buildRecommendationTraceCandidate(candidate, emittedCandidates.length + 1));
      currentAvoidList.push(candidate.dish.name);
      dishesGenerated++;
    }
  } catch (e) {
    console.warn('[Gemini RAG] Vector search failed, falling back to full generation:', e);
  }

  let attempts = 0;
  const MAX_ATTEMPTS = 3;

  while (dishesGenerated < count && attempts < MAX_ATTEMPTS) {
    const needed = count - dishesGenerated;
    const batchSize = Math.ceil(needed * 1.2);

    const exclusionSuffix = currentAvoidList.length > 0
      ? `\nDo NOT suggest these dishes (already seen): ${currentAvoidList.slice(-20).join(', ')}`
      : '';

    const modePrompt = (attempts > 0 && context !== 'Surprise')
      ? 'Generate UNIQUE, DISTINCT dishes. Be creative.'
      : '';

    const basePrompt = await buildRecipePrompt(constraints, userProfile.cuisines, userProfile.dietaryPreference);

    const tasks = Array.from({ length: batchSize }).map(async (_, taskIndex) => {
      const mustHaveIngredient = mustHaveIndex < mustHaveQueue.length
        ? mustHaveQueue[mustHaveIndex++]
        : null;
      const mustHaveDirective = buildMustHaveDirective(mustHaveIngredient);
      const uniqueSeed = `Seed:${Date.now()}-${attempts}-${taskIndex}-${Math.random().toString(36).slice(2, 8)}`;
      const prompt = `${basePrompt}${exclusionSuffix} ${modePrompt}\n${mustHaveDirective}\n${uniqueSeed}`;
      const result = await generateSingleDishWithRetry(prompt, 5, { complexity, profile: userProfile });

      if (result && isValidDish(result)) {
        if (currentAvoidList.some((name) => normalizeDishName(name) === normalizeDishName(result.name))) {
          return null;
        }

        const dish: Dish = {
          ...result,
          id: crypto.randomUUID(),
          image: result.image || `https://picsum.photos/400/400?random=${Math.floor(Math.random() * 1000)}`,
          ingredients: result.ingredients || [],
          instructions: result.instructions || [],
          allergens: result.allergens || [],
          tags: result.tags || [],
          healthTags: result.healthTags || [],
          macros: result.macros || { calories: 0, protein: 0, carbs: 0, fat: 0 },
          isStaple: false,
        };
        return dish;
      }
      return null;
    });

    const results = await Promise.allSettled(tasks);
    const batchDishes = results
      .filter(r => r.status === 'fulfilled' && r.value)
      .map(r => (r as PromiseFulfilledResult<Dish>).value);

    const uniqueBatch = batchDishes.filter((dish, index, self) =>
      index === self.findIndex((candidate) => normalizeDishName(candidate.name) === normalizeDishName(dish.name))
    );

    const rankedGenerated = rankRecommendationCandidates(
      uniqueBatch.map((dish) => ({ dish, source: 'generated' as const })),
      userProfile,
      rankingOptions,
    );

    for (const candidate of rankedGenerated) {
      if (dishesGenerated >= count) {
        break;
      }
      onDishReady(candidate.dish);
      emittedCandidates.push(buildRecommendationTraceCandidate(candidate, emittedCandidates.length + 1));
      currentAvoidList.push(candidate.dish.name);
      dishesGenerated++;
    }

    attempts++;
    if (dishesGenerated >= count) break;
  }

  if (dishesGenerated < count) {
    const remaining = count - dishesGenerated;
    const fallbackCandidates = rankRecommendationCandidates(
      getStarterFallback(remaining, userProfile, currentAvoidList).map((dish) => ({
        dish,
        source: 'starter' as const,
      })),
      userProfile,
      rankingOptions,
    );
    if (fallbackCandidates.length > 0) {
      console.warn(`[Gemini] Falling back to ${fallbackCandidates.length} starter recipes`);
      fallbackCandidates.forEach((candidate) => {
        if (dishesGenerated < count) {
          onDishReady(candidate.dish);
          emittedCandidates.push(buildRecommendationTraceCandidate(candidate, emittedCandidates.length + 1));
          currentAvoidList.push(candidate.dish.name);
          dishesGenerated++;
        }
      });
    }
  }

  if (traceUserId && emittedCandidates.length > 0) {
    await persistRecommendationRun({
      userId: traceUserId,
      profile: userProfile,
      context: `progressive_${context.toLowerCase()}`,
      requestedCount: count,
      mode: 'progressive',
      candidates: emittedCandidates.slice(0, count),
    });
  }

  return emittedCandidates.slice(0, count);
};
export const enrichDishDetails = async (dish: Dish, userProfile?: UserProfile): Promise<Dish> => {
  try {
    const constraints = userProfile ? await buildDynamicConstraintPrompt(userProfile) : '';
    const prompt = `${CORE_SYSTEM_PROMPT}

Create recipe for: ${dish.name} (${dish.description || ''}).
${constraints}
Return ingredients (with qty/category) and instructions list.
Use minimal tokens. Return JSON.

${SAFETY_GUARDRAILS_PROMPT}

${CORE_SYSTEM_PROMPT}`;

    const data = await secureGenerate(prompt, FULL_RECIPE_SCHEMA, 'cook', userProfile ? { profile: userProfile } : {});
    if (!data) return dish;

    return {
      ...dish,
      ingredients: data.ingredients || [],
      instructions: data.instructions || []
    };
  } catch (e) {
    console.error("Enrich Error:", e);
    return dish;
  }
};

export const analyzeAndGenerateDish = async (
  type: 'text' | 'image' | 'video' | 'pantry',
  input: string | File,
  imageSize: ImageSize = '1K',
  userProfile?: UserProfile,
  customInstruction?: string
): Promise<Dish | null> => {
  try {
    const { contextManager } = await import('./contextManagerService');
    const constraints = userProfile ? await buildDynamicConstraintPrompt(userProfile) : '';

    const sanitizedInstruction = customInstruction
      ? customInstruction
        .replace(/[{}"'`\\]/g, '') // Remove braces, quotes, escapes
        .replace(/\n/g, ' ')       // Remove newlines
        .slice(0, 200)             // Limit length
      : '';
    const extra = sanitizedInstruction ? `Note: ${sanitizedInstruction}` : '';

    const personaContext = contextManager.getCondensedMemory();
    const personaHint = personaContext?.summary
      ? `User goal: ${personaContext.summary}.`
      : '';

    let contents: any;

    if (type === 'text') {
      contents = `${CORE_SYSTEM_PROMPT}

Recipe for: "${input}". 
${constraints} 
${personaHint} 
${extra}

${SAFETY_GUARDRAILS_PROMPT}

${CORE_SYSTEM_PROMPT}

Return JSON.`;
    } else if (type === 'pantry' && typeof input === 'string') {
      contents = `${CORE_SYSTEM_PROMPT}

Pantry Ingredients: ${input}. 
${constraints} 
${personaHint} 
${extra}

${SAFETY_GUARDRAILS_PROMPT}

${CORE_SYSTEM_PROMPT}

Generate a matching dish. Return JSON.`;
    } else if (type === 'image' && input instanceof File) {
      const base64 = await fileToBase64(input);
      contents = {
        contents: [{
          parts: [
            { text: CORE_SYSTEM_PROMPT },
            { inlineData: { mimeType: input.type, data: base64 } },
            { text: `Analyze dish image. ${constraints} ${personaHint} ${SAFETY_GUARDRAILS_PROMPT} ${CORE_SYSTEM_PROMPT} Return recipe JSON.` }
          ]
        }]
      };
    } else {
      return null;
    }

    const dishData = await secureGenerate(contents, LIGHT_DISH_SCHEMA, 'feed', userProfile ? { profile: userProfile } : {});

    if (!dishData) return null;

    return {
      ...dishData,
      id: `imp_${Date.now()}`,
      image: `https://picsum.photos/400/400?random=${Math.floor(Math.random() * 100)}`,
      allergens: []
    };
  } catch (e) {
    console.error("Analysis Error:", e);
    return null;
  }
};

export type CookInstructionLanguage = 'Hindi' | 'English' | 'Marathi';

const getCookLanguageDirective = (language: CookInstructionLanguage): {
  startLabel: string;
  languageInstruction: string;
} => {
  if (language === 'English') {
    return {
      startLabel: "Today's Menu",
      languageInstruction: 'Plain, simple English only. Keep sentences short and direct.',
    };
  }

  if (language === 'Marathi') {
    return {
      startLabel: 'Aajcha Menu',
      languageInstruction: 'Simple Marathi written in English script. Keep it short and practical.',
    };
  }

  return {
    startLabel: 'Aaj ka Menu',
    languageInstruction: 'Simple Hinglish (Hindi in English script). Avoid complex English words.',
  };
};

export const generateCookInstructions = async (
  plan: DayPlan[],
  userProfile?: UserProfile,
  language: CookInstructionLanguage = 'Hindi'
): Promise<string | null> => {
  try {
    const { contextManager } = await import('./contextManagerService');
    const { pineconeService } = await import('./pineconeService');

    const relevantDays = plan.filter(d => d.breakfast || d.lunch || d.dinner);
    if (relevantDays.length === 0) return null;

    const menuSummary = relevantDays.map(d => {
      let dayStr = `${d.day}:`;
      if (d.breakfast) dayStr += ` Breakfast- ${d.breakfast.name} (${d.breakfast.localName}).`;
      if (d.lunch) dayStr += ` Lunch- ${d.lunch.name} (${d.lunch.localName}).`;
      if (d.dinner) dayStr += ` Dinner- ${d.dinner.name} (${d.dinner.localName}).`;
      return dayStr;
    }).join('\n');

    const constraints = userProfile ? await buildDynamicConstraintPrompt(userProfile) : '';

    // Extract Optimized Knowledge Graph Fragment & Context
    const knowledgeGraph = await loadKnowledgeGraph();
    const kgContext = userProfile
      ? await knowledgeGraph.getRelevantSafetyContext(userProfile.allergens, userProfile.conditions)
      : "No constraints provided.";

    // Add session context (e.g. if they just searched for "low carb")
    const sessionContext = contextManager.getOptimizedContext('cook');

    // --- VECTOR OPTIMIZATION: Fetch Prep Tips for Dishes ---
    let vectorPrepTips = '';
    try {
      const dishNames = relevantDays
        .flatMap(d => [d.breakfast?.name, d.lunch?.name, d.dinner?.name])
        .filter(Boolean) as string[];

      if (dishNames.length > 0) {
        const prepQuery = dishNames.slice(0, 3).join(' ') + ' prep instructions soaking marinating';
        const prepResults = await pineconeService.search(prepQuery, 'dishes', 3);
        const tips = prepResults
          .map(m => (m.metadata as any)?.text)
          .filter(Boolean)
          .slice(0, 2);
        if (tips.length > 0) {
          vectorPrepTips = `\nPrep Tips from Database:\n${tips.join('\n')}`;
        }
      }
    } catch (vecErr) {
      console.warn("[generateCookInstructions] Vector prep search failed:", vecErr);
    }
    // --------------------------------------------------------

    const { startLabel, languageInstruction } = getCookLanguageDirective(language);

    const prompt = `
${CORE_SYSTEM_PROMPT}

ROLE: You are an intelligent kitchen assistant for an Indian household. Your goal is to communicate strict cooking instructions to the house help (maid/cook) in simple, easy-to-understand Hinglish.

INPUT DATA:
- Menu: ${menuSummary}
- Critical Constraints: ${constraints}
- Knowledge Graph Context: ${kgContext}
- Additional Tips: ${vectorPrepTips}
- User Preferences: ${sessionContext}

STRICT INSTRUCTIONS:
1. **No Greetings**: Do NOT use "Namaste", "Hello", etc. Start immediately with "${startLabel}".
2. **Tone**: Direct, authoritative but respectful.
3. **Language**: ${languageInstruction}

TASK:
1. Analyze each dish vs each constraint.
2. Generate the final message.

${SAFETY_GUARDRAILS_PROMPT}

${CORE_SYSTEM_PROMPT}

EXAMPLE OUTPUT FORMAT:
"${startLabel}:
Lunch: Rajma Chawal
Dinner: Bhindi Masala

Zaroori Baat:
- Rajma me soda mat dalna.
- Bhindi me kam tel use karna.
- Strictly koi nuts nahi hone chahiye."

RETURN JSON:
{
  "whatsapp_message": "The final message here"
}
`;

    // Schema for Chain-of-Thought
    const COT_SCHEMA = {
      type: Type.OBJECT,
      properties: {
        reasoning: { type: Type.STRING },
        whatsapp_message: { type: Type.STRING }
      }
    };

    // Use adaptive cook model config
    const result = await secureGenerate(prompt, COT_SCHEMA, 'cook');

    // Log reasoning for debug/transparency
    if (result?.reasoning) console.log("[AI Reasoning]:", result.reasoning);

    return result?.whatsapp_message || null;
  } catch (e) {
    console.error("Cook Instruction Error:", e);
    return null;
  }
};

export const generateCookAudio = async (plan: any[]): Promise<string | null> => {
  // Disabled for frugal mode / requires specialized audio model proxy support
  console.warn("TTS is disabled in this version.");
  return null;
};

export const analyzeHealthReport = async (file: File): Promise<string> => {
  try {
    if (file.type === 'application/pdf') {
      return "Unsupported file type. Please upload a clear image (JPG/PNG).";
    }
    if (!file.type.startsWith('image/')) {
      return "Unsupported file type. Please upload a clear image (JPG/PNG).";
    }
    const { pineconeService } = await import('./pineconeService');
    const base64 = await fileToBase64(file);

    const prompt = `Analyze this health/medical/allergy report image and extract dietary-relevant information.

EXTRACT (as JSON):
{
  "allergies": ["list of food allergies"],
  "conditions": ["list of medical conditions"],
  "avoid_keywords": ["general foods/categories to avoid based on report"],
  "notes": "any other recommendations"
}

If not a health report: return { "error": "Unable to analyze" }`;

    // Step 1: Get structured extraction from LLM
    const HEALTH_SCHEMA = {
      type: Type.OBJECT,
      properties: {
        allergies: { type: Type.ARRAY, items: { type: Type.STRING } },
        conditions: { type: Type.ARRAY, items: { type: Type.STRING } },
        avoid_keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
        notes: { type: Type.STRING },
        error: { type: Type.STRING }
      }
    };

    const extraction = await secureGenerate({
      contents: [{
        parts: [
          { inlineData: { mimeType: file.type, data: base64 } },
          { text: prompt }
        ]
      }]
    }, HEALTH_SCHEMA, 'analyze');

    if (extraction?.error) {
      return "Unable to analyze report. Please try uploading a clearer image.";
    }

    // --- VECTOR RAG STEP: Map extracted conditions to specific ingredients ---
    let ragMappedIngredients: string[] = [];
    try {
      const conditionsToMap = [
        ...(extraction?.conditions || []),
        ...(extraction?.avoid_keywords || [])
      ];

      if (conditionsToMap.length > 0) {
        const ragQuery = conditionsToMap.join(' ') + ' ingredients avoid diet restrictions';
        console.log(`[analyzeHealthReport] RAG Query: "${ragQuery}"`);

        const ragResults = await pineconeService.search(ragQuery, 'knowledge_graph', 5);

        // Extract ingredient names from KG that match conditions
        ragMappedIngredients = ragResults
          .filter(m => m.score && m.score > 0.7)
          .map(m => (m.metadata as any)?.name || (m.metadata as any)?.text)
          .filter(Boolean);

        console.log(`[analyzeHealthReport] RAG Mapped ${ragMappedIngredients.length} ingredients:`, ragMappedIngredients);
      }
    } catch (ragErr) {
      console.warn("[analyzeHealthReport] RAG mapping failed:", ragErr);
    }
    // -------------------------------------------------------------------------

    // Format final output combining extraction + RAG mapping
    const allergiesStr = extraction?.allergies?.length > 0
      ? `- Allergies: ${extraction.allergies.join(', ')}`
      : '';
    const conditionsStr = extraction?.conditions?.length > 0
      ? `- Conditions: ${extraction.conditions.join(', ')}`
      : '';
    const avoidStr = extraction?.avoid_keywords?.length > 0
      ? `- Avoid: ${extraction.avoid_keywords.join(', ')}`
      : '';
    const ragStr = ragMappedIngredients.length > 0
      ? `- Specific Ingredients to Exclude (Auto-Mapped): ${ragMappedIngredients.join(', ')}`
      : '';
    const notesStr = extraction?.notes
      ? `- Notes: ${extraction.notes}`
      : '';

    const finalOutput = [allergiesStr, conditionsStr, avoidStr, ragStr, notesStr]
      .filter(Boolean)
      .join('\n');

    return finalOutput || "Unable to analyze report. Please try uploading a clearer image.";
  } catch (error) {
    console.error("Health Report Analysis Error:", error);
    return "Error analyzing report. Please try again.";
  }
};























