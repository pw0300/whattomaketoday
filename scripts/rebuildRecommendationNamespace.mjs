import { GoogleGenerativeAI } from '@google/generative-ai';
import { Pinecone } from '@pinecone-database/pinecone';
import * as dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import dishes from '../data/curatedReferenceDishes.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
dotenv.config({ path: path.resolve(rootDir, '.env') });

const NAMESPACE = process.env.PINECONE_NAMESPACE || 'dishes';
const DRY_RUN = process.argv.includes('--dry-run');
const SKIP_FIRESTORE = process.argv.includes('--skip-firestore');
const serviceAccountPath =
  process.env.GOOGLE_APPLICATION_CREDENTIALS ||
  process.env.SERVICE_ACCOUNT_PATH ||
  path.resolve(rootDir, 'service-account.json');
const pineconeApiKey = process.env.PINECONE_API_KEY || process.env.VITE_PINECONE_API_KEY;
const pineconeIndexName = process.env.PINECONE_INDEX_NAME || process.env.VITE_PINECONE_INDEX || 'tadkasync-main';
const geminiApiKey = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY;
const backupNamespace =
  process.env.PINECONE_BACKUP_NAMESPACE ||
  `${NAMESPACE}_legacy_${new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 12)}`;

const unique = (values) => [...new Set(values.filter(Boolean))];
const normalize = (value) => String(value || '').trim();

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
  if (SKIP_FIRESTORE || !fs.existsSync(serviceAccountPath)) {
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

const buildReferenceVector = async (embedModel, dish) => {
  const text = buildEmbeddingText(dish);
  const result = await embedModel.embedContent(text);
  const seededBy = dish.seededBy || 'curated_reference_catalog';
  const referenceSource = dish.referenceSource || {};
  return {
    id: dish.id,
    values: result.embedding.values,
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
      seededBy,
      ...(referenceSource.provider ? { referenceSourceProvider: referenceSource.provider } : {}),
      ...(referenceSource.license ? { referenceSourceLicense: referenceSource.license } : {}),
      ...(referenceSource.source ? { referenceSourceName: referenceSource.source } : {}),
      ...(referenceSource.sourceTitle ? { referenceSourceTitle: referenceSource.sourceTitle } : {}),
      ...(referenceSource.sourceUrl ? { referenceSourceUrl: referenceSource.sourceUrl } : {}),
      ...(referenceSource.sourcePath ? { referenceSourcePath: referenceSource.sourcePath } : {}),
    },
  };
};

const listAllIds = async (index, namespace) => {
  const ids = [];
  let paginationToken;
  do {
    const response = await index.namespace(namespace).listPaginated({
      limit: 100,
      paginationToken,
    });
    ids.push(...(response.vectors || []).map((vector) => vector.id).filter(Boolean));
    paginationToken = response.pagination?.next || undefined;
  } while (paginationToken);
  return ids;
};
const fetchRecords = async (index, namespace, ids) => {
  const records = [];
  for (let offset = 0; offset < ids.length; offset += 100) {
    const batch = ids.slice(offset, offset + 100);
    const response = await index.namespace(namespace).fetch(batch);
    for (const [recordId, record] of Object.entries(response.records || {})) {
      if (!Array.isArray(record?.values) || record.values.length === 0) {
        continue;
      }
      records.push({
        id: record.id || recordId,
        values: record.values,
        metadata: record.metadata || {},
      });
    }
  }
  return records;
};

const upsertInBatches = async (target, vectors, batchSize = 50) => {
  let written = 0;
  for (let offset = 0; offset < vectors.length; offset += batchSize) {
    const batch = vectors.slice(offset, offset + batchSize);
    if (batch.length === 0) continue;
    await target.upsert(batch);
    written += batch.length;
  }
  return written;
};

async function main() {
  validateCatalog(dishes);
  if (!pineconeApiKey || !geminiApiKey) {
    throw new Error('Missing Pinecone or Gemini API credentials in .env');
  }

  const pinecone = new Pinecone({ apiKey: pineconeApiKey });
  const index = pinecone.index(pineconeIndexName);
  const adminDb = getAdminDb();
  const existingIds = await listAllIds(index, NAMESPACE);

  console.log(JSON.stringify({
    action: 'rebuild_recommendation_namespace',
    index: pineconeIndexName,
    namespace: NAMESPACE,
    backupNamespace,
    existingRecordCount: existingIds.length,
    curatedRecordCount: dishes.length,
    firestoreSync: Boolean(adminDb),
    dryRun: DRY_RUN,
  }, null, 2));

  if (DRY_RUN) {
    return;
  }

  let backupCount = 0;
  if (existingIds.length > 0) {
    const existingRecords = await fetchRecords(index, NAMESPACE, existingIds);
    backupCount = await upsertInBatches(index.namespace(backupNamespace), existingRecords);
  }

  await index.namespace(NAMESPACE).deleteAll();

  const embedModel = new GoogleGenerativeAI(geminiApiKey).getGenerativeModel({
    model: 'gemini-embedding-001',
  });
  const curatedVectors = [];
  for (const dish of dishes) {
    curatedVectors.push(await buildReferenceVector(embedModel, dish));
  }
  const rebuiltCount = await upsertInBatches(index.namespace(NAMESPACE), curatedVectors);

  let firestoreCount = 0;
  if (adminDb) {
    for (const dish of dishes) {
      await adminDb.collection('cached_dishes').doc(dish.id).set({
        ...dish,
        searchTags: buildSearchTags(dish),
        createdAt: Timestamp.now(),
        seededBy: dish.seededBy || 'curated_reference_catalog',
        referenceSource: dish.referenceSource || null,
      }, { merge: true });
      firestoreCount += 1;
    }
  }

  console.log(JSON.stringify({
    status: 'ok',
    backupNamespace,
    backupCount,
    rebuiltCount,
    firestoreCount,
  }, null, 2));
}

main().catch((error) => {
  console.error('Recommendation namespace rebuild failed:', error);
  process.exit(1);
});
