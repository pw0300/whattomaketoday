import { Pinecone } from '@pinecone-database/pinecone';
import * as dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

dotenv.config({ path: path.resolve(rootDir, '.env') });

const apiKey = process.env.PINECONE_API_KEY;
const indexName = process.env.PINECONE_INDEX_NAME || 'tadkasync-main';
const namespace = process.env.PINECONE_NAMESPACE || 'dishes';
const sampleLimit = Number.parseInt(process.env.PINECONE_AUDIT_SAMPLE_LIMIT || '50', 10);
const pineconeServicePath = path.join(rootDir, 'services', 'pineconeService.ts');
const traceServicePath = path.join(rootDir, 'services', 'recommendationTraceService.ts');
const recommendationProfilePath = path.join(rootDir, 'tadkasync', 'assets', 'recommendation', 'recommendation_profile.json');

const normalizeTag = (tag) => tag.trim().toLowerCase();
const asStringArray = (value) => {
  if (!value) return [];
  if (Array.isArray(value)) return value.filter((entry) => typeof entry === 'string');
  if (typeof value === 'string') return value.split(',').map((entry) => entry.trim()).filter(Boolean);
  return [];
};

const readSource = (filePath) => {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return '';
  }
};

const readRecommendationProfile = () => {
  try {
    return JSON.parse(fs.readFileSync(recommendationProfilePath, 'utf8'));
  } catch {
    return {};
  }
};

const extractMatches = (source, regex) => {
  const values = [];
  for (const match of source.matchAll(regex)) {
    if (match[1]) values.push(match[1]);
  }
  return [...new Set(values)];
};

const printStaticAudit = (reason) => {
  const pineconeSource = readSource(pineconeServicePath);
  const traceSource = readSource(traceServicePath);
  const recommendationProfile = readRecommendationProfile();
  const queryVariants = extractMatches(pineconeSource, /queryVariant:\s*'([^']+)'/g);
  const traceFields = extractMatches(
    traceSource,
    /(retrievalScore|rerankScore|queryVariant|namespace|filterApplied|preRerankRank|postRerankRank|reasonTags)/g,
  );
  const legacyNamespaces = Array.isArray(recommendationProfile.retrieval?.legacyNamespaces)
    ? recommendationProfile.retrieval.legacyNamespaces
    : [];

  console.log('=== Pinecone Recommendation Audit (Static Fallback) ===');
  console.log(`Reason: ${reason}`);
  console.log(`Configured index: ${indexName}`);
  console.log(`Configured namespace target: ${namespace}`);
  console.log(`Configured legacy namespaces: ${legacyNamespaces.join(', ') || 'none'}`);
  console.log('Retrieval config:', JSON.stringify(recommendationProfile.retrieval || {}, null, 2));
  console.log(`Namespace standardized to dishes: ${namespace === 'dishes'}`);
  console.log(`Query ladder variants: ${queryVariants.join(', ') || 'not found'}`);
  console.log(`Trace diagnostics wired: ${traceFields.join(', ') || 'not found'}`);
  console.log('Live record counts and metadata completeness require Pinecone credentials plus network access.');
};

async function runLiveAudit() {
  const pinecone = new Pinecone({ apiKey });
  const index = pinecone.index(indexName);
  const stats = await index.describeIndexStats();

  console.log('=== Pinecone Recommendation Audit ===');
  console.log(`Index: ${indexName}`);
  console.log(`Namespace target: ${namespace}`);
  console.log(`Total records: ${stats.totalRecordCount || 0}`);
  console.log('Namespaces:');
  Object.entries(stats.namespaces || {}).forEach(([name, info]) => {
    console.log(`- ${name}: ${info.recordCount} records`);
  });

  const listResponse = await index.namespace(namespace).listPaginated({ limit: sampleLimit });
  const ids = (listResponse.vectors || []).map((vector) => vector.id).filter(Boolean);
  if (ids.length === 0) {
    console.log('No sample vectors found in namespace.');
    return;
  }

  const fetchResponse = await index.namespace(namespace).fetch(ids);
  const records = Object.values(fetchResponse.records || {});
  const requiredFields = ['name', 'cuisine', 'type', 'tags', 'healthTags', 'ingredients', 'primaryIngredient'];
  const completeness = Object.fromEntries(requiredFields.map((field) => {
    const present = records.filter((record) => {
      const value = record?.metadata?.[field];
      if (Array.isArray(value)) return value.length > 0;
      return value !== undefined && value !== null && String(value).trim().length > 0;
    }).length;
    return [field, Number((present / records.length).toFixed(3))];
  }));

  const dietTagCounts = new Map();
  const seededByCounts = new Map();
  records.forEach((record) => {
    const tags = asStringArray(record?.metadata?.tags);
    const seededBy = record?.metadata?.seededBy || 'unknown';
    seededByCounts.set(seededBy, (seededByCounts.get(seededBy) || 0) + 1);
    tags.forEach((tag) => {
      const normalized = normalizeTag(tag);
      if (normalized.includes('veg')) {
        dietTagCounts.set(normalized, (dietTagCounts.get(normalized) || 0) + 1);
      }
    });
  });

  console.log('Sample size:', records.length);
  console.log('Metadata completeness:', JSON.stringify(completeness, null, 2));
  console.log('Seeded-by sample:', JSON.stringify(Object.fromEntries([...seededByCounts.entries()].sort((a, b) => b[1] - a[1])), null, 2));
  console.log('Diet-tag normalization sample:', JSON.stringify(Object.fromEntries([...dietTagCounts.entries()].sort((a, b) => b[1] - a[1])), null, 2));
  console.log('Score distribution audit: run a live retrieval query against this namespace to inspect score spread.');
}

async function main() {
  if (!apiKey) {
    printStaticAudit('Missing PINECONE_API_KEY in .env');
    return;
  }

  try {
    await runLiveAudit();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    printStaticAudit(`Live Pinecone audit failed: ${message}`);
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  printStaticAudit(`Unhandled audit failure: ${message}`);
  process.exit(0);
});
