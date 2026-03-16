/**
 * Comprehensive Golden Dataset Seeding Script
 * 
 * Generates high-quality dishes for ALL permutations of:
 * - Dietary Preferences: Vegetarian, Vegan, Non-Vegetarian, Keto, High Protein, Gluten-Free, Paleo
 * - Key Allergens: Gluten, Dairy, Nuts, Eggs, Soy, Shellfish
 * - Major Cuisines: Indian, South Indian, North Indian, Chinese, Thai, Italian, Mediterranean, Mexican
 * - Protein Types (for Non-Veg): Chicken, Mutton, Fish, Prawns, Egg
 * 
 * DUAL STORAGE:
 * 1. Firestore (golden_dataset) - For fast tag-based retrieval
 * 2. Pinecone (golden namespace) - For semantic similarity search
 * 
 * Uses gemini-3-pro-preview (high reasoning) for best quality.
 * Run: npx tsx scripts/seedGoldenDataset.ts
 */

import * as dotenv from 'dotenv';
dotenv.config();

import { GoogleGenerativeAI, SchemaType } from "@google/generative-ai";
import { Pinecone } from '@pinecone-database/pinecone';
import { initializeApp, getApps, cert, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import fs from 'fs';
import path from 'path';

// --- Config ---
const SEED_MODEL = 'gemini-3-pro-preview'; // High quality model for seeding
const EMBEDDING_MODEL = 'text-embedding-004'; // For Pinecone vectors
const API_KEY = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY;
const PINECONE_API_KEY = process.env.VITE_PINECONE_API_KEY || process.env.PINECONE_API_KEY;
const PINECONE_INDEX = process.env.VITE_PINECONE_INDEX || 'tadkasync-main';
const DISHES_PER_CATEGORY = 3; // 3 dishes per unique combination
const DATA_DIR = path.resolve(process.cwd(), 'data');
const PROGRESS_FILE = path.join(DATA_DIR, 'seed-progress.json');
const MAX_RETRIES = Math.max(0, Number.parseInt(process.env.SEED_RETRIES || '2', 10));
const RESUME_ENABLED = process.env.SEED_RESUME !== '0';

if (!API_KEY) {
    console.error("❌ Missing GEMINI_API_KEY");
    process.exit(1);
}

if (!PINECONE_API_KEY) {
    console.error("❌ Missing PINECONE_API_KEY");
    process.exit(1);
}

// --- Firebase Admin Init ---
const PROJECT_ID = process.env.VITE_FIREBASE_PROJECT_ID;
const SERVICE_ACCOUNT_ENV = process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.FIREBASE_SERVICE_ACCOUNT;
const DEFAULT_SERVICE_ACCOUNT_PATH = path.resolve(process.cwd(), 'service-account.json');

const getAdminCredential = () => {
    const serviceAccountPath = SERVICE_ACCOUNT_ENV || (fs.existsSync(DEFAULT_SERVICE_ACCOUNT_PATH) ? DEFAULT_SERVICE_ACCOUNT_PATH : '');
    if (serviceAccountPath) {
        const raw = fs.readFileSync(serviceAccountPath, 'utf8');
        return cert(JSON.parse(raw));
    }
    return applicationDefault();
};

if (getApps().length === 0) {
    try {
        initializeApp({
            projectId: PROJECT_ID,
            credential: getAdminCredential()
        });
    } catch (e: any) {
        console.error("❌ Firebase Admin init failed. Provide a service account JSON via GOOGLE_APPLICATION_CREDENTIALS or place service-account.json in the repo root.");
        console.error(`   Details: ${e.message?.slice(0, 200)}`);
        process.exit(1);
    }
}
const adminDb = getFirestore();
const GOLDEN_COLLECTION = 'golden_dataset';

// --- Gemini Init ---
const genAI = new GoogleGenerativeAI(API_KEY);
const embeddingModel = genAI.getGenerativeModel({ model: EMBEDDING_MODEL });

// --- Pinecone Init ---
const pinecone = new Pinecone({ apiKey: PINECONE_API_KEY });
const pineconeIndex = pinecone.index(PINECONE_INDEX);
const PINECONE_NAMESPACE = 'golden';

// --- Schema for structured output ---
const DISH_SCHEMA = {
    type: SchemaType.OBJECT,
    properties: {
        name: { type: SchemaType.STRING },
        localName: { type: SchemaType.STRING },
        description: { type: SchemaType.STRING },
        cuisine: { type: SchemaType.STRING },
        type: { type: SchemaType.STRING, enum: ['Breakfast', 'Lunch', 'Dinner', 'Snack'] },
        tags: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } },
        healthTags: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } },
        flavorProfile: { type: SchemaType.STRING },
        textureProfile: { type: SchemaType.STRING },
    },
    required: ['name', 'description', 'cuisine', 'type', 'tags']
};

// --- Permutation Definitions ---
const DIETS = [
    'Vegetarian',
    'Vegan',
    'Non-Vegetarian',
    'Keto',
    'High Protein',
    'Gluten-Free',
    'Paleo'
];

const ALLERGEN_COMBOS = [
    [], // No allergens
    ['Gluten'],
    ['Dairy'],
    ['Nuts'],
    ['Gluten', 'Dairy'],
    ['Dairy', 'Nuts'],
    ['Eggs'],
    ['Soy'],
    ['Shellfish']
];

const CUISINES = [
    'North Indian',
    'South Indian',
    'Chinese',
    'Thai',
    'Italian',
    'Mediterranean',
    'Mexican',
    'Japanese',
    'Korean'
];

const NON_VEG_PROTEINS = ['Chicken', 'Mutton', 'Fish', 'Prawns', 'Egg'];

// --- Embedding Generation ---
const generateEmbedding = async (text: string): Promise<number[] | null> => {
    try {
        const result = await embeddingModel.embedContent(text);
        return result.embedding.values;
    } catch (e: any) {
        console.error(`   ❌ Embedding failed:`, e.message?.slice(0, 50));
        return null;
    }
};

// --- Generation Logic ---
type SeedProgress = {
    completed: string[];
    failed: string[];
    updatedAt: number;
};

const loadProgress = (): SeedProgress => {
    try {
        if (!fs.existsSync(PROGRESS_FILE)) {
            return { completed: [], failed: [], updatedAt: Date.now() };
        }
        const raw = fs.readFileSync(PROGRESS_FILE, 'utf8');
        const parsed = JSON.parse(raw) as SeedProgress;
        return {
            completed: Array.isArray(parsed.completed) ? parsed.completed : [],
            failed: Array.isArray(parsed.failed) ? parsed.failed : [],
            updatedAt: parsed.updatedAt || Date.now()
        };
    } catch {
        return { completed: [], failed: [], updatedAt: Date.now() };
    }
};

const saveProgress = (progress: SeedProgress) => {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    progress.updatedAt = Date.now();
    fs.writeFileSync(PROGRESS_FILE, JSON.stringify(progress, null, 2));
};

const generateGoldenBatch = async (
    diet: string,
    allergens: string[],
    cuisine: string,
    protein?: string,
    categoryTag?: string
): Promise<boolean> => {
    const allergenStr = allergens.length > 0 ? `AVOID: ${allergens.join(', ')}.` : '';
    const proteinStr = protein ? `MAIN PROTEIN: ${protein}.` : '';

    const tag = categoryTag || `${diet}|${cuisine}${allergens.length ? '|' + allergens.join('-') : ''}${protein ? '|' + protein : ''}`;
    console.log(`\n🍽️  Generating: ${tag}`);

    const prompt = `
You are a master chef. Generate ${DISHES_PER_CATEGORY} DISTINCT, AUTHENTIC ${cuisine} dishes.

STRICT REQUIREMENTS:
- Diet: ${diet}
${allergenStr}
${proteinStr}
- Regional authenticity with specific names (e.g., "Chettinad Chicken" not "Spicy Chicken")
- Rich, evocative 2-3 sentence descriptions
- Include local/regional names when applicable

${diet === 'Keto' ? 'KETO RULES: Low carb (<20g net carbs), high fat, moderate protein. NO rice, bread, potatoes, sugar.' : ''}
${diet === 'Vegan' ? 'VEGAN RULES: NO animal products including dairy, eggs, honey, ghee.' : ''}
${diet === 'Paleo' ? 'PALEO RULES: NO grains, legumes, dairy, refined sugar. Focus on whole foods.' : ''}

Output a JSON array of ${DISHES_PER_CATEGORY} dishes.
    `;

    const model = genAI.getGenerativeModel({
        model: SEED_MODEL,
        generationConfig: {
            responseMimeType: "application/json",
            responseSchema: { type: SchemaType.ARRAY, items: DISH_SCHEMA } as any
        }
    });

    for (let attempt = 1; attempt <= Math.max(1, MAX_RETRIES + 1); attempt += 1) {
        try {
            const result = await model.generateContent(prompt);
            const dishes = JSON.parse(result.response.text());

            console.log(`   ✅ Received ${dishes.length} dishes.`);

            const pineconeVectors: any[] = [];

            for (const dish of dishes) {
                dish.id = crypto.randomUUID();
                const searchTags = [
                    diet,
                    cuisine,
                    dish.type,
                    ...allergens.map(a => `No-${a}`),
                    ...(protein ? [protein, 'Non-Veg'] : []),
                    ...(diet === 'Vegetarian' || diet === 'Vegan' ? ['Vegetarian'] : []),
                    'Golden'
                ].filter(Boolean);

                // 1. Save to Firestore
                await adminDb.collection(GOLDEN_COLLECTION).add({
                    ...dish,
                    searchTags,
                    category: tag,
                    timestamp: Date.now()
                });

                // 2. Generate embedding for Pinecone
                const embeddingText = `${dish.name} ${dish.description} ${cuisine} ${diet} ${searchTags.join(' ')}`;
                const embedding = await generateEmbedding(embeddingText);

                if (embedding) {
                    pineconeVectors.push({
                        id: dish.id,
                        values: embedding,
                        metadata: {
                            name: dish.name,
                            description: dish.description?.slice(0, 500),
                            cuisine: dish.cuisine,
                            diet,
                            protein: protein || '',
                            tags: searchTags.join(','),
                            type: dish.type,
                            category: tag
                        }
                    });
                }
            }

            // 3. Batch upsert to Pinecone
            if (pineconeVectors.length > 0) {
                await pineconeIndex.namespace(PINECONE_NAMESPACE).upsert(pineconeVectors);
                console.log(`   📍 Upserted ${pineconeVectors.length} vectors to Pinecone.`);
            }

            console.log(`   💾 Saved to Firestore.`);
            return true;
        } catch (e: any) {
            const msg = e.message?.slice(0, 160) || 'Unknown error';
            console.error(`   ❌ Failed (attempt ${attempt}/${MAX_RETRIES + 1}):`, msg);
            if (attempt <= MAX_RETRIES) {
                await sleep(2000 * attempt);
            }
        }
    }

    return false;
};

// --- Rate Limiting ---
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// --- Main Runner ---
const runSeeding = async () => {
    console.log("🚀 Starting Comprehensive Golden Dataset Seeding...");
    console.log(`   Model: ${SEED_MODEL}`);
    console.log(`   Pinecone Index: ${PINECONE_INDEX}`);

    const DRY_RUN = process.argv.includes('--dry-run');
    if (DRY_RUN) console.log("🧪 DRY RUN ENABLED");

    console.log(`   Diets: ${DIETS.length}`);
    console.log(`   Allergen Combos: ${ALLERGEN_COMBOS.length}`);
    console.log(`   Cuisines: ${CUISINES.length}`);

    let totalBatches = 0;
    let completedThisRun = 0;
    let failedThisRun = 0;
    let skipped = 0;

    const progress = loadProgress();
    if (RESUME_ENABLED && progress.completed.length > 0) {
        console.log(`   Resume enabled. Skipping ${progress.completed.length} completed batches from ${PROGRESS_FILE}`);
    }

    const shouldSkip = (tag: string) => RESUME_ENABLED && progress.completed.includes(tag);

    // --- Vegetarian & Vegan (no protein variation needed) ---
    for (const diet of ['Vegetarian', 'Vegan', 'Keto', 'High Protein', 'Gluten-Free', 'Paleo']) {
        for (const cuisine of CUISINES) {
            // Sample 2-3 allergen combos per cuisine to keep it manageable
            const sampledAllergens = ALLERGEN_COMBOS.slice(0, 4);
            for (const allergens of sampledAllergens) {
                // Skip illogical combos (e.g., Gluten-Free diet with Gluten allergen is redundant)
                if (diet === 'Gluten-Free' && allergens.includes('Gluten')) continue;
                if (diet === 'Vegan' && (allergens.includes('Dairy') || allergens.includes('Eggs'))) continue;

                const categoryTag = `${diet}|${cuisine}${allergens.length ? '|' + allergens.join('-') : ''}`;
                if (shouldSkip(categoryTag)) {
                    skipped++;
                    continue;
                }

                const ok = await generateGoldenBatch(diet, allergens, cuisine, undefined, categoryTag);
                if (ok) {
                    progress.completed.push(categoryTag);
                    progress.failed = progress.failed.filter(t => t !== categoryTag);
                    completedThisRun++;
                } else {
                    if (!progress.failed.includes(categoryTag)) progress.failed.push(categoryTag);
                    failedThisRun++;
                }
                saveProgress(progress);
                await sleep(2000); // Rate limit (slightly longer for embedding calls)
                totalBatches++;

                if (DRY_RUN && totalBatches >= 1) {
                    console.log("🧪 Dry run complete (Veg). Exiting early.");
                    process.exit(0);
                }
            }
        }
    }

    // --- Non-Vegetarian (with protein variations) ---
    for (const cuisine of CUISINES) {
        for (const protein of NON_VEG_PROTEINS) {
            // Skip shellfish protein if shellfish allergen is present
            const allergenCombos = ALLERGEN_COMBOS.filter(a =>
                !(protein === 'Prawns' && a.includes('Shellfish')) &&
                !(protein === 'Egg' && a.includes('Eggs'))
            ).slice(0, 3);

            for (const allergens of allergenCombos) {
                const categoryTag = `Non-Vegetarian|${cuisine}${allergens.length ? '|' + allergens.join('-') : ''}|${protein}`;
                if (shouldSkip(categoryTag)) {
                    skipped++;
                    continue;
                }

                const ok = await generateGoldenBatch('Non-Vegetarian', allergens, cuisine, protein, categoryTag);
                if (ok) {
                    progress.completed.push(categoryTag);
                    progress.failed = progress.failed.filter(t => t !== categoryTag);
                    completedThisRun++;
                } else {
                    if (!progress.failed.includes(categoryTag)) progress.failed.push(categoryTag);
                    failedThisRun++;
                }
                saveProgress(progress);
                await sleep(2000);
                totalBatches++;

                if (DRY_RUN && totalBatches >= 1) {
                    console.log("🧪 Dry run complete. Exiting early.");
                    process.exit(0);
                }
            }
        }
    }

    console.log(`\n🎉 Seeding Complete! Total batches attempted: ${totalBatches}`);
    console.log(`   Completed this run: ${completedThisRun}`);
    console.log(`   Skipped (already done): ${skipped}`);
    console.log(`   Failed this run: ${failedThisRun}`);
    console.log(`   Progress file: ${PROGRESS_FILE}`);
    console.log(`   Estimated dishes: ${totalBatches * DISHES_PER_CATEGORY}`);
    console.log(`   Firestore: ${GOLDEN_COLLECTION}`);
    console.log(`   Pinecone: ${PINECONE_INDEX}/${PINECONE_NAMESPACE}`);
    process.exit(0);
};

runSeeding();
