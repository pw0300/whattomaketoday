import { Pinecone } from '@pinecone-database/pinecone';
import { GoogleGenerativeAI } from '@google/generative-ai';
import * as dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { ensureDishTags } from '../utils/tagUtils';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const EMBEDDING_MODEL = 'gemini-embedding-001';

const oldIndexName = process.env.PINECONE_INDEX_OLD || 'tadkasync-main';
const newIndexName = process.env.PINECONE_INDEX_NEW || 'tadkasync-3072';
const namespaceFilter = process.env.PINECONE_NAMESPACE;

const listLimit = Number.parseInt(process.env.PINECONE_LIST_LIMIT || '100', 10);
const fetchBatchSize = Number.parseInt(process.env.PINECONE_FETCH_BATCH || '100', 10);
const embedBatchSize = Number.parseInt(process.env.PINECONE_EMBED_BATCH || '10', 10);
const delayMs = Number.parseInt(process.env.PINECONE_DELAY_MS || '300', 10);
const limitTotal = Number.parseInt(process.env.PINECONE_MIGRATION_LIMIT || '0', 10);

const pineconeApiKey = process.env.PINECONE_API_KEY;
const geminiApiKey = process.env.GEMINI_API_KEY;

if (!pineconeApiKey) {
    console.error('Missing PINECONE_API_KEY in .env');
    process.exit(1);
}
if (!geminiApiKey) {
    console.error('Missing GEMINI_API_KEY in .env');
    process.exit(1);
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const asOptionalString = (value: unknown): string | undefined => {
    if (typeof value === 'string') return value;
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    return undefined;
};

const parseIngredientNames = (value: any): string[] => {
    if (!value) return [];
    if (Array.isArray(value)) {
        return value
            .map((entry: any) => {
                if (!entry) return '';
                if (typeof entry === 'string') return entry;
                if (typeof entry.name === 'string') return entry.name;
                return '';
            })
            .filter(Boolean);
    }
    if (typeof value === 'string') {
        try {
            const parsed = JSON.parse(value);
            if (Array.isArray(parsed)) {
                return parsed
                    .map((entry: any) => {
                        if (!entry) return '';
                        if (typeof entry === 'string') return entry;
                        if (typeof entry.name === 'string') return entry.name;
                        return '';
                    })
                    .filter(Boolean);
            }
        } catch {
            return [];
        }
    }
    return [];
};

const resolveText = (metadata: Record<string, any>, fallbackId: string): string | null => {
    const textValue = metadata?.text;
    if (typeof textValue === 'string' && textValue.trim().length > 0) {
        return textValue.trim();
    }

    const name = metadata?.name || metadata?.displayName || metadata?.title;
    const cuisine = metadata?.cuisine;
    const description = metadata?.description;
    const tags = Array.isArray(metadata?.tags) ? metadata.tags.join(', ') : metadata?.tags;
    const healthTags = Array.isArray(metadata?.healthTags) ? metadata.healthTags.join(', ') : metadata?.healthTags;
    const type = metadata?.type;

    const parts = [
        name ? `Name: ${name}` : null,
        cuisine ? `Cuisine: ${cuisine}` : null,
        description ? `Description: ${description}` : null,
        tags ? `Tags: ${tags}` : null,
        healthTags ? `Health: ${healthTags}` : null,
        type ? `Type: ${type}` : null
    ].filter(Boolean);

    if (parts.length > 0) {
        return parts.join('. ');
    }

    console.warn(`No text/metadata to embed for record ${fallbackId}; skipping.`);
    return null;
};

async function main() {
    const pc = new Pinecone({ apiKey: pineconeApiKey });

    const indexList = await pc.listIndexes();
    const indexNames = indexList.indexes?.map(i => i.name) || [];
    if (!indexNames.includes(oldIndexName)) {
        console.error(`Old index not found: ${oldIndexName}`);
        process.exit(1);
    }
    if (!indexNames.includes(newIndexName)) {
        console.error(`New index not found: ${newIndexName}`);
        console.error('Create it first (3072 dims), then rerun this migration.');
        process.exit(1);
    }

    const oldIndex = pc.index(oldIndexName);
    const newIndex = pc.index(newIndexName);

    const genAI = new GoogleGenerativeAI(geminiApiKey);
    const embedModel = genAI.getGenerativeModel({ model: EMBEDDING_MODEL });

    const namespaces: string[] = [];
    if (namespaceFilter) {
        namespaces.push(namespaceFilter);
    } else {
        let nextToken: string | undefined = undefined;
        do {
            const resp = await oldIndex.listNamespaces(100, nextToken);
            (resp.namespaces || []).forEach(ns => {
                if (ns.name) namespaces.push(ns.name);
            });
            nextToken = resp.pagination?.next || undefined;
        } while (nextToken);
    }

    if (namespaces.length === 0) {
        namespaces.push('default');
    }

    let migratedTotal = 0;

    for (const namespace of namespaces) {
        console.log(`\n--- Migrating namespace: ${namespace} ---`);
        let nextToken: string | undefined = undefined;

        do {
            const listResp = await oldIndex.namespace(namespace).listPaginated({
                limit: listLimit,
                paginationToken: nextToken
            });
            const ids = (listResp.vectors || []).map(v => v.id).filter(Boolean) as string[];
            nextToken = listResp.pagination?.next || undefined;

            for (let i = 0; i < ids.length; i += fetchBatchSize) {
                const idBatch = ids.slice(i, i + fetchBatchSize);
                const fetchResp = await oldIndex.namespace(namespace).fetch(idBatch);
                const records = Object.entries(fetchResp.records || {}).map(([id, record]) => ({
                    ...record,
                    id: record.id || id
                }));

                const upsertVectors: any[] = [];
                for (let j = 0; j < records.length; j += embedBatchSize) {
                    const embedBatch = records.slice(j, j + embedBatchSize);
                    const vectors = await Promise.all(embedBatch.map(async (record) => {
                        const metadata = { ...(record.metadata || {}) };
                        const shouldTag = namespace === 'dishes' || metadata._type === 'dish' || metadata.type === 'dish';
                        if (shouldTag) {
                            const ingredientNames = parseIngredientNames(metadata.ingredients);
                            const existingTags = Array.isArray(metadata.tags)
                                ? metadata.tags
                                : (typeof metadata.tags === 'string'
                                    ? metadata.tags.split(',').map((tag: string) => tag.trim()).filter(Boolean)
                                    : undefined);
                            const healthTags = Array.isArray(metadata.healthTags)
                                ? metadata.healthTags
                                : (typeof metadata.healthTags === 'string'
                                    ? metadata.healthTags.split(',').map((tag: string) => tag.trim()).filter(Boolean)
                                    : undefined);
                            const allergens = Array.isArray(metadata.allergens)
                                ? metadata.allergens
                                : (typeof metadata.allergens === 'string'
                                    ? metadata.allergens.split(',').map((tag: string) => tag.trim()).filter(Boolean)
                                    : undefined);
                            const normalizedTags = ensureDishTags({
                                name: asOptionalString(metadata.name)
                                    || asOptionalString(metadata.displayName)
                                    || asOptionalString(metadata.title),
                                description: asOptionalString(metadata.description),
                                tags: existingTags,
                                healthTags,
                                ingredients: ingredientNames.map(name => ({ name })),
                                allergens
                            });
                            metadata.tags = normalizedTags;
                        }
                        const text = resolveText(metadata, record.id);
                        if (!text) return null;
                        try {
                            const result = await embedModel.embedContent(text);
                            const values = result.embedding.values;
                            if (!values) return null;
                            return {
                                id: record.id,
                                values,
                                metadata: { ...metadata, text }
                            };
                        } catch (e) {
                            console.warn(`Embedding failed for ${record.id}:`, e);
                            return null;
                        }
                    }));
                    vectors.filter(Boolean).forEach(v => upsertVectors.push(v));
                    if (delayMs > 0) await sleep(delayMs);
                }

                if (upsertVectors.length > 0) {
                    await newIndex.namespace(namespace).upsert(upsertVectors);
                    migratedTotal += upsertVectors.length;
                    console.log(`Upserted ${upsertVectors.length} records (total ${migratedTotal}).`);
                }

                if (limitTotal > 0 && migratedTotal >= limitTotal) {
                    console.log(`Migration limit reached (${limitTotal}). Stopping.`);
                    return;
                }
            }
        } while (nextToken);
    }

    console.log(`\n✅ Migration complete. Total records migrated: ${migratedTotal}`);
}

main().catch(error => {
    console.error('Migration failed:', error);
    process.exit(1);
});
