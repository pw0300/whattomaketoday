import { GoogleGenerativeAI } from '@google/generative-ai';
import { Pinecone } from '@pinecone-database/pinecone';
import * as dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import dishes from '../data/curatedReferenceDishes.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
dotenv.config({ path: path.resolve(rootDir, '.env') });

const DRY_RUN = process.argv.includes('--dry-run');
const FIRESTORE_ONLY = process.argv.includes('--firestore-only');
const PINECONE_ONLY = process.argv.includes('--pinecone-only');

const pineconeApiKey = process.env.PINECONE_API_KEY || process.env.VITE_PINECONE_API_KEY;
const pineconeIndexName = process.env.PINECONE_INDEX_NAME || process.env.VITE_PINECONE_INDEX || 'tadkasync-main';
const geminiApiKey = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY;
const serviceAccountPath = process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.SERVICE_ACCOUNT_PATH || path.resolve(rootDir, 'service-account.json');

const normalize = (value) => String(value || '').trim();
const unique = (values) => [...new Set(values.filter(Boolean))];

const validateCatalog = (entries) => {
  const ids = new Set();
  const names = new Set();
  entries.forEach((dish) => {
    if (!dish.id || !dish.name || !dish.cuisine || !dish.type) {
      throw new Error(`Incomplete dish record: ${JSON.stringify({ id: dish.id, name: dish.name })}`);
    }
    if (!Array.isArray(dish.ingredients) || dish.ingredients.length < 4) {
      throw new Error(`Dish ${dish.id} needs at least 4 ingredients.`);
    }
    if (!Array.isArray(dish.instructions) || dish.instructions.length < 3) {
      throw new Error(`Dish ${dish.id} needs at least 3 instructions.`);
    }
    if (ids.has(dish.id)) {
      throw new Error(`Duplicate dish id: ${dish.id}`);
    }
    const normalizedName = dish.name.toLowerCase();
    if (names.has(normalizedName)) {
      throw new Error(`Duplicate dish name: ${dish.name}`);
    }
    ids.add(dish.id);
    names.add(normalizedName);
  });
};

const buildSearchTags = (dish) => unique([
  ...(dish.tags || []),
  ...(dish.healthTags || []),
  dish.cuisine,
  dish.type,
  dish.primaryIngredient,
]);

const buildEmbeddingText = (dish) => [
  dish.name,
  dish.localName,
  dish.description,
  `Cuisine: ${dish.cuisine}`,
  `Meal: ${dish.type}`,
  `Primary Ingredient: ${dish.primaryIngredient || ''}`,
  `Tags: ${(dish.tags || []).join(', ')}`,
  `Health: ${(dish.healthTags || []).join(', ')}`,
  `Ingredients: ${(dish.ingredients || []).map((item) => item.name).join(', ')}`,
].filter(Boolean).join('. ');

const getAdminDb = () => {
  if (!fs.existsSync(serviceAccountPath)) {
    return null;
  }

  if (getApps().length === 0) {
    const raw = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));
    initializeApp({
      credential: cert(raw),
      projectId: raw.project_id,
    });
  }

  return getFirestore();
};

const generateEmbedding = async (genAI, text) => {
  if (!genAI) return null;
  const model = genAI.getGenerativeModel({ model: 'gemini-embedding-001' });
  const result = await model.embedContent(text);
  return result.embedding.values;
};

async function main() {
  validateCatalog(dishes);

  const adminDb = PINECONE_ONLY ? null : getAdminDb();
  const canUseFirestore = Boolean(adminDb);
  const canUsePinecone = Boolean(!FIRESTORE_ONLY && pineconeApiKey && geminiApiKey);

  if (!canUseFirestore && !canUsePinecone) {
    throw new Error('No configured backend target found. Provide Firebase admin credentials or Pinecone + Gemini keys.');
  }

  console.log(`Seeding ${dishes.length} curated reference dishes.`);
  console.log(`Dry run: ${DRY_RUN}`);
  console.log(`Firestore enabled: ${canUseFirestore}`);
  console.log(`Pinecone enabled: ${canUsePinecone}`);

  if (DRY_RUN) {
    console.log('Sample dishes:', dishes.slice(0, 5).map((dish) => dish.name).join(', '));
    return;
  }

  if (canUseFirestore) {
    for (const dish of dishes) {
      const payload = {
        ...dish,
        searchTags: buildSearchTags(dish),
        createdAt: Timestamp.now(),
        seededBy: 'curated_reference_catalog',
      };
      await adminDb.collection('cached_dishes').doc(dish.id).set(payload, { merge: true });
    }
    console.log(`Firestore upserted ${dishes.length} dishes into cached_dishes.`);
  }

  if (canUsePinecone) {
    const genAI = new GoogleGenerativeAI(geminiApiKey);
    const pinecone = new Pinecone({ apiKey: pineconeApiKey });
    const index = pinecone.index(pineconeIndexName);
    const vectors = [];

    for (const dish of dishes) {
      const text = buildEmbeddingText(dish);
      const values = await generateEmbedding(genAI, text);
      if (!values) continue;
      vectors.push({
        id: dish.id,
        values,
        metadata: {
          id: dish.id,
          name: dish.name,
          localName: dish.localName,
          description: dish.description,
          cuisine: dish.cuisine,
          type: dish.type,
          primaryIngredient: dish.primaryIngredient,
          tags: dish.tags,
          healthTags: dish.healthTags || [],
          ingredients: dish.ingredients.map((item) => item.name),
          flavorProfile: dish.flavorProfile || null,
          textureProfile: dish.textureProfile || null,
          glycemicIndex: dish.glycemicIndex || null,
          text,
          seededBy: 'curated_reference_catalog',
        }
      });
    }

    if (vectors.length > 0) {
      await index.namespace('dishes').upsert(vectors);
    }
    console.log(`Pinecone upserted ${vectors.length} dishes into namespace dishes.`);
  }
}

main().catch((error) => {
  console.error('Curated reference seeding failed:', error);
  process.exit(1);
});

