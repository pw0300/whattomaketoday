import type { Pinecone as PineconeType } from '@pinecone-database/pinecone';
import type { UserProfile } from '../types';
import { env } from '../config/env';
import { recommendationConfig } from './recommendationConfig';
import { generateEmbedding } from './geminiService';
import { fetchWithTimeout } from '../utils/network';

const INDEX_NAME = env.pinecone.indexName || 'tadkasync-main';
const retrievalConfig = recommendationConfig.retrieval;
const DEFAULT_NAMESPACE = retrievalConfig.defaultNamespace || 'dishes';

const readEnvList = (keys: string[]) => {
    for (const key of keys) {
        const value =
            (typeof process !== 'undefined' && process.env ? process.env[key] : '') ||
            (typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env[key] : '');
        if (value) {
            return value
                .split(',')
                .map((entry) => entry.trim())
                .filter(Boolean);
        }
    }
    return [] as string[];
};

const LEGACY_NAMESPACES = [...new Set([
    ...readEnvList(['PINECONE_LEGACY_NAMESPACES', 'VITE_PINECONE_LEGACY_NAMESPACES']),
    ...((retrievalConfig.legacyNamespaces || []) as string[]),
].filter((namespace) => namespace && namespace !== DEFAULT_NAMESPACE))];

type RerankContext = {
    profile?: UserProfile;
    sessionContext?: string;
    query?: string;
};

type SearchOptions = {
    topK?: number;
    profile?: UserProfile;
    filter?: object;
    mealType?: string;
};

type HybridSearchOptions = {
    topK?: number;
    alpha?: number;
    userInteractionCount?: number;
    rerank?: RerankContext;
    mealType?: string;
    queryVariant?: string;
    filterApplied?: string[];
};

type ExpandedSearchOptions = HybridSearchOptions & {
    minResults?: number;
    profile?: UserProfile;
};

type RetrievedMatch = {
    id?: string;
    score?: number;
    metadata?: Record<string, any>;
    [key: string]: any;
};

export interface ExpandedSearchPlanEntry {
    queryVariant: string;
    query: string;
    namespace: string;
    filterApplied: string[];
}

export const getRecommendationNamespaces = (primaryNamespace: string = DEFAULT_NAMESPACE) => {
    if (primaryNamespace !== DEFAULT_NAMESPACE) {
        return [primaryNamespace];
    }
    return [primaryNamespace, ...LEGACY_NAMESPACES];
};

const normalizeText = (text: string): string =>
    text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const toTokenSet = (text: string): Set<string> => {
    if (!text) return new Set();
    return new Set(
        normalizeText(text)
            .split(' ')
            .filter(token => token.length > 2)
    );
};

const countOverlap = (source: Set<string>, target: Set<string>): number => {
    let count = 0;
    target.forEach(token => {
        if (source.has(token)) count += 1;
    });
    return count;
};

const asStringArray = (value: any): string[] => {
    if (!value) return [];
    if (Array.isArray(value)) return value.filter(v => typeof v === 'string');
    if (typeof value === 'string') return [value];
    return [];
};

const parseIngredientNames = (value: any): string[] => {
    if (!value) return [];
    const raw = Array.isArray(value) ? value : (() => {
        if (typeof value !== 'string') return [];
        try {
            const parsed = JSON.parse(value);
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    })();
    return raw
        .map((entry: any) => {
            if (!entry) return '';
            if (typeof entry === 'string') return entry;
            if (typeof entry.name === 'string') return entry.name;
            return '';
        })
        .filter(Boolean);
};

const buildEnrichedQuery = (query: string, profile?: UserProfile): string => {
    if (!profile) return query;
    const cuisineText = (profile.cuisines || []).join(' ');
    const dietaryPreference = profile.dietaryPreference && profile.dietaryPreference !== 'Any'
        ? profile.dietaryPreference
        : '';
    const prefix = [dietaryPreference, cuisineText].filter(Boolean).join(' ');
    if (!prefix) return query;
    return `${prefix} ${query}`.trim();
};

const normalizeDietTags = (diet?: UserProfile['dietaryPreference']) => {
    if (!diet || diet === 'Any') return [] as string[];
    if (diet === 'Vegetarian') return ['Vegetarian', 'Vegan'];
    if (diet === 'Vegan') return ['Vegan'];
    if (diet === 'Non-Vegetarian') {
        return ['Non-Veg', 'Non-Vegetarian', 'Non Veg', 'NonVeg', 'Non-veg'];
    }
    return [diet];
};

const buildFilterLabels = (profile?: UserProfile, mealType?: string) => {
    const labels: string[] = [];
    normalizeDietTags(profile?.dietaryPreference).slice(0, 1).forEach((dietTag) => {
        labels.push(`diet:${normalizeText(dietTag)}`);
    });
    (profile?.cuisines || []).slice(0, 2).forEach((cuisine) => {
        labels.push(`cuisine:${normalizeText(cuisine)}`);
    });
    if (mealType) {
        labels.push(`mealType:${normalizeText(mealType)}`);
    }
    return labels;
};

const buildPreferenceFilter = (profile?: UserProfile, namespace?: string, mealType?: string): object | undefined => {
    if (!profile || namespace !== DEFAULT_NAMESPACE) return undefined;

    const clauses: object[] = [];
    const dietTags = normalizeDietTags(profile.dietaryPreference);
    if (dietTags.length > 0) {
        clauses.push({ tags: { $in: dietTags } });
    }

    const cuisines = (profile.cuisines || []).filter(Boolean);
    if (cuisines.length > 0) {
        clauses.push({ cuisine: { $in: cuisines.slice(0, 5) } });
    }

    if (mealType) {
        clauses.push({ type: { $eq: mealType } });
    }

    if (clauses.length === 0) return undefined;
    if (clauses.length === 1) return clauses[0];
    return { $and: clauses };
};

const buildDishText = (metadata: Record<string, any>): string => {
    const tags = asStringArray(metadata.tags);
    const healthTags = asStringArray(metadata.healthTags);
    const ingredients = parseIngredientNames(metadata.ingredients);
    const parts = [
        metadata.text,
        metadata.name,
        metadata.localName,
        metadata.description,
        metadata.cuisine,
        metadata.primaryIngredient,
        metadata.type,
        metadata.flavorProfile,
        metadata.textureProfile,
        metadata.glycemicIndex,
        ...tags,
        ...healthTags,
        ...ingredients
    ].filter(Boolean);
    return normalizeText(parts.join(' '));
};

const VALID_MEAL_TYPES = new Set(['Breakfast', 'Lunch', 'Dinner', 'Snack']);
const LOW_SIGNAL_NAME_PATTERN = /\b(recipe|recipes|dish|dishes|meal|meals|series|variety|explosion|ideas?)\b/i;
const LIGHTWEIGHT_PATTERN = /\b(light|lightweight|quick|easy|simple|weeknight|low calorie|soup|salad|stew)\b/i;
const HEAVY_PATTERN = /\b(biryani|butter|cream|fried|festive|rich|loaded)\b/i;
const MEAL_TYPE_KEYWORDS: Record<string, string[]> = {
    Breakfast: ['breakfast', 'idli', 'dosa', 'upma', 'pongal', 'poha', 'thepla', 'appam', 'omelette', 'omelet', 'shakshuka'],
    Lunch: ['lunch', 'thali', 'rice', 'curry', 'dal', 'biryani', 'sambar', 'chole'],
    Dinner: ['dinner', 'curry', 'biryani', 'stew', 'roast', 'masala', 'saag'],
    Snack: ['snack', 'chaat', 'dhokla', 'pakora', 'cutlet', 'roll', 'toast']
};

const isValidMealType = (value: string | null | undefined): value is 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack' =>
    Boolean(value && VALID_MEAL_TYPES.has(value));

const getMealTypeSignalText = (metadata: Record<string, any> = {}) => normalizeText([
    metadata.type,
    metadata.name,
    metadata.localName,
    metadata.description,
    metadata.text,
    ...asStringArray(metadata.tags),
    ...asStringArray(metadata.healthTags)
].filter(Boolean).join(' '));

export const inferRecommendedMealType = (metadata: Record<string, any> = {}): 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack' | null => {
    const explicitType = typeof metadata.type === 'string' ? metadata.type.trim() : '';
    if (isValidMealType(explicitType)) {
        return explicitType;
    }

    const signalText = getMealTypeSignalText(metadata);
    for (const [mealType, keywords] of Object.entries(MEAL_TYPE_KEYWORDS)) {
        if (keywords.some((keyword) => signalText.includes(normalizeText(keyword)))) {
            return mealType as 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack';
        }
    }

    return null;
};

const isLowSignalTitle = (value: string | undefined) => {
    const title = normalizeText(value || '');
    if (!title) return true;
    return LOW_SIGNAL_NAME_PATTERN.test(title);
};

export const scoreRetrievedMetadataQuality = (metadata: Record<string, any> = {}): number => {
    let score = 0;
    const name = normalizeText(metadata.name || '');
    const description = normalizeText(metadata.description || '');
    const cuisine = normalizeText(metadata.cuisine || '');
    const primaryIngredient = normalizeText(metadata.primaryIngredient || '');
    const tags = asStringArray(metadata.tags);
    const healthTags = asStringArray(metadata.healthTags);
    const ingredients = parseIngredientNames(metadata.ingredients);
    const inferredMealType = inferRecommendedMealType(metadata);

    if (name) score += 0.18;
    if (description.length >= 20) score += 0.12;
    if (cuisine) score += 0.10;
    if (inferredMealType) score += 0.14;
    if (primaryIngredient) score += 0.10;
    if (tags.length > 0) score += 0.10;
    if (healthTags.length > 0) score += 0.06;
    if (ingredients.length >= 3) score += 0.12;
    if (typeof metadata.text === 'string' && metadata.text.length >= 80) score += 0.05;
    if (metadata.seededBy === 'curated_reference_catalog') score += 0.18;
    if (metadata.seededBy === 'open_reference_catalog') score += 0.14;

    if (typeof metadata.type === 'string' && normalizeText(metadata.type) === 'dish') score -= 0.12;
    if (isLowSignalTitle(metadata.name)) score -= 0.25;
    if (!cuisine) score -= 0.05;

    return Math.max(0, Math.min(1, score));
};

const extractRequestedMealType = (query: string, profile?: UserProfile) => {
    const inferred = inferRecommendedMealType({
        name: query,
        description: query,
        text: query,
        tags: [query],
    });
    if (inferred) {
        return inferred;
    }
    if ((profile?.mealsPerDay || 2) <= 2) {
        return 'Dinner';
    }
    return null;
};

export const rerankRetrievedMatches = (matches: RetrievedMatch[], rerank: RerankContext = {}) => {
    const profile = rerank.profile;
    const mustHave = (profile?.mustHaveIngredients || [])
        .map(item => item.name)
        .filter(Boolean)
        .map(name => normalizeText(name));

    const queryText = [rerank.query, rerank.sessionContext].filter(Boolean).join(' ').trim();
    const queryTokens = toTokenSet(queryText);
    const requestedMealType = extractRequestedMealType(queryText, profile);
    const noteText = [
        profile?.allergenNotes,
        profile?.conditionNotes,
        profile?.cuisineNotes,
        profile?.customNotes,
        profile?.additionalNotes,
        profile?.healthReportSummary
    ]
        .filter(Boolean)
        .join(' ');
    const noteTokens = toTokenSet(noteText);
    const sessionTokens = toTokenSet(rerank.sessionContext || '');
    const dietaryPref = profile?.dietaryPreference;
    const wantsLightweight = LIGHTWEIGHT_PATTERN.test(queryText);
    const wantsHearty = HEAVY_PATTERN.test(queryText);

    return matches
        .map((match, index) => {
            const metadata = match.metadata || {};
            const sourceNamespace = typeof match._namespace === 'string' ? match._namespace : DEFAULT_NAMESPACE;
            const dishText = buildDishText(metadata);
            const dishTokens = toTokenSet(dishText);
            const inferredMealType = inferRecommendedMealType(metadata);
            const metadataQuality = scoreRetrievedMetadataQuality(metadata);
            const title = typeof metadata.name === 'string' ? metadata.name : '';
            const description = typeof metadata.description === 'string' ? metadata.description : '';
            let score = match.score ?? 0;

            const mustHaveMatches = mustHave.filter(ing => dishText.includes(ing)).length;
            if (mustHave.length > 0) {
                if (mustHaveMatches > 0) {
                    score += Math.min(0.24, mustHaveMatches * 0.08);
                } else {
                    score -= 0.08;
                }
            }

            const tagText = normalizeText([
                ...(asStringArray(metadata.tags)),
                ...(asStringArray(metadata.healthTags)),
                metadata.flavorProfile,
                metadata.textureProfile,
                metadata.glycemicIndex
            ].filter(Boolean).join(' '));
            const surfaceText = `${title} ${description} ${tagText}`;
            const tagTokens = toTokenSet(tagText);
            const tagOverlap = countOverlap(tagTokens, queryTokens);
            score += Math.min(0.25, tagOverlap * 0.05);

            if (requestedMealType) {
                if (inferredMealType === requestedMealType) {
                    score += 0.18;
                } else if (inferredMealType) {
                    score -= 0.14;
                } else {
                    score -= 0.06;
                }
            }

            if (metadata.seededBy === 'curated_reference_catalog') {
                score += 0.12;
            }
            if (metadata.seededBy === 'open_reference_catalog') {
                score += 0.08;
            }
            if (sourceNamespace !== DEFAULT_NAMESPACE) {
                score -= 0.06;
            }

            score += (metadataQuality - 0.5) * 0.28;
            if (metadataQuality < 0.35) {
                score -= 0.12;
            }

            if (isLowSignalTitle(title)) {
                score -= 0.18;
            }

            if (wantsLightweight) {
                if (LIGHTWEIGHT_PATTERN.test(surfaceText)) {
                    score += 0.08;
                }
                if (HEAVY_PATTERN.test(surfaceText)) {
                    score -= 0.08;
                }
            }

            if (wantsHearty) {
                if (HEAVY_PATTERN.test(surfaceText)) {
                    score += 0.08;
                }
                if (LIGHTWEIGHT_PATTERN.test(surfaceText)) {
                    score -= 0.05;
                }
            }

            const tagLower = tagText;
            if (dietaryPref === 'Vegetarian' || dietaryPref === 'Vegan') {
                if (tagLower.includes('non veg') || tagLower.includes('non-veg')) score -= 0.2;
            } else if (dietaryPref === 'Non-Vegetarian') {
                if (tagLower.includes('vegetarian') || tagLower.includes('vegan')) score -= 0.1;
                if (tagLower.includes('non veg') || tagLower.includes('non-veg')) score += 0.1;
            }

            const noteOverlap = countOverlap(dishTokens, noteTokens);
            score += Math.min(0.2, noteOverlap * 0.03);

            const sessionOverlap = countOverlap(dishTokens, sessionTokens);
            score += Math.min(0.15, sessionOverlap * 0.02);

            return {
                ...match,
                score,
                _rerankScore: score,
                _metadataQuality: metadataQuality,
                _normalizedMealType: inferredMealType,
                _preRerankRank: match._preRerankRank ?? index + 1,
            };
        })
        .sort((a, b) => (b.score || 0) - (a.score || 0))
        .map((match, index) => ({
            ...match,
            _postRerankRank: index + 1,
        }));
};
const QUERY_SYNONYMS: Record<string, string[]> = {
    'chicken': ['poultry', 'murgh', 'kukkad'],
    'mutton': ['lamb', 'gosht', 'meat'],
    'fish': ['seafood', 'machli', 'meen'],
    'paneer': ['cottage cheese', 'tofu'],
    'egg': ['anda', 'omelette'],
    'curry': ['gravy', 'masala', 'shorba'],
    'fry': ['fried', 'tawa', 'shallow fry'],
    'roast': ['tandoor', 'grilled', 'baked'],
    'biryani': ['pulao', 'rice dish'],
    'spicy': ['hot', 'mirchi', 'teekha'],
    'mild': ['light', 'less spicy', 'mellow'],
    'north indian': ['punjabi', 'mughlai', 'delhi'],
    'south indian': ['tamil', 'kerala', 'andhra', 'karnataka'],
    'chinese': ['indo chinese', 'manchurian', 'hakka'],
    'vegetarian': ['veg', 'shakahari'],
    'non-vegetarian': ['non-veg', 'meat', 'maansahari'],
    'vegan': ['plant based', 'dairy free'],
    'dal': ['lentils', 'daal', 'sambar'],
    'roti': ['chapati', 'phulka', 'bread'],
    'rice': ['chawal', 'bhaat'],
};

const expandQuery = (query: string): string[] => {
    const queries = [query];
    const lowerQuery = query.toLowerCase();

    for (const [term, synonyms] of Object.entries(QUERY_SYNONYMS)) {
        if (lowerQuery.includes(term)) {
            synonyms.forEach(syn => {
                queries.push(lowerQuery.replace(term, syn));
            });
        }
        synonyms.forEach(syn => {
            if (lowerQuery.includes(syn)) {
                queries.push(lowerQuery.replace(syn, term));
            }
        });
    }

    return [...new Set(queries)].slice(0, 5);
};

const dedupeMatches = (matches: RetrievedMatch[]): RetrievedMatch[] => {
    const seen = new Map<string, RetrievedMatch>();
    matches.forEach((match) => {
        const id = match.id || match.metadata?.id || match.metadata?.name;
        if (!id) return;
        const existing = seen.get(id);
        if (!existing || (match.score || 0) > (existing.score || 0)) {
            seen.set(id, match);
        }
    });
    return Array.from(seen.values());
};

const buildPantryAwareQuery = (baseQuery: string, profile?: UserProfile, sessionContext?: string) => {
    const mustHave = (profile?.mustHaveIngredients || []).slice(0, 2).map(item => item.name).filter(Boolean);
    const pantryTerms = mustHave.length > 0 ? mustHave.join(' ') : 'pantry friendly';
    const context = sessionContext ? ` ${sessionContext}` : '';
    return `${baseQuery} use ${pantryTerms}${context}`.trim();
};

export const buildExpandedSearchPlan = (
    baseQuery: string,
    profile?: UserProfile,
    options: { namespace?: string; mealType?: string; sessionContext?: string } = {}
): ExpandedSearchPlanEntry[] => {
    const namespace = options.namespace || DEFAULT_NAMESPACE;
    const filterApplied = buildFilterLabels(profile, options.mealType);
    const cuisineText = (profile?.cuisines || []).slice(0, 2).join(' ');
    const dietText = profile?.dietaryPreference && profile.dietaryPreference !== 'Any'
        ? profile.dietaryPreference
        : 'popular';
    const mealType = options.mealType || ((profile?.mealsPerDay || 2) <= 2 ? 'Dinner' : 'Lunch');

    return [
        {
            queryVariant: 'base_intent',
            query: baseQuery,
            namespace,
            filterApplied,
        },
        {
            queryVariant: 'profile_enriched',
            query: buildEnrichedQuery(baseQuery, profile),
            namespace,
            filterApplied,
        },
        {
            queryVariant: 'pantry_aware',
            query: buildPantryAwareQuery(baseQuery, profile, options.sessionContext),
            namespace,
            filterApplied,
        },
        {
            queryVariant: 'planner_slot',
            query: `${dietText} ${mealType} ${cuisineText} ${baseQuery}`.trim(),
            namespace,
            filterApplied,
        },
        {
            queryVariant: 'cuisine_fallback',
            query: `${dietText} ${cuisineText} popular dishes`.trim(),
            namespace,
            filterApplied,
        },
        {
            queryVariant: 'broad_diet_fallback',
            query: `${dietText} ${mealType.toLowerCase()}`.trim(),
            namespace,
            filterApplied,
        },
    ];
};

export const assessRetrievalQuality = (
    matches: RetrievedMatch[],
    options: { minResults?: number } = {}
) => {
    const minResults = options.minResults ?? retrievalConfig.minResults;
    if (matches.length === 0) {
        return {
            averageScore: 0,
            strongCount: 0,
            diversity: 0,
            averageMetadataQuality: 0,
            lowQualityCount: 0,
            isWeak: true,
            shouldWidenQuery: true,
        };
    }

    const averageScore = matches.reduce((sum, match) => sum + (match.score || 0), 0) / matches.length;
    const strongCount = matches.filter((match) => (match.score || 0) >= retrievalConfig.weakScoreThreshold).length;
    const metadataQualities = matches.map((match) =>
        typeof match._metadataQuality === 'number'
            ? match._metadataQuality
            : scoreRetrievedMetadataQuality(match.metadata || {})
    );
    const averageMetadataQuality =
        metadataQualities.reduce((sum, score) => sum + score, 0) / metadataQualities.length;
    const lowQualityCount = metadataQualities.filter((score) => score < 0.35).length;
    const diversity = new Set(
        matches.map((match) => {
            const cuisine = normalizeText(match.metadata?.cuisine || '');
            const ingredient = normalizeText(match.metadata?.primaryIngredient || '');
            return `${cuisine}:${ingredient}`;
        }).filter(Boolean)
    ).size;

    const tooFew = matches.length < minResults;
    const tooWeak = averageScore < retrievalConfig.weakScoreThreshold;
    const tooNarrow = matches.length > 1 && diversity <= 1;
    const tooNoisy = averageMetadataQuality < 0.46 || lowQualityCount >= Math.ceil(matches.length / 2);
    const notEnoughStrong = strongCount < Math.min(retrievalConfig.minStrongResults, minResults);
    const isWeak = tooFew || tooWeak || tooNarrow || tooNoisy;

    return {
        averageScore,
        strongCount,
        diversity,
        averageMetadataQuality,
        lowQualityCount,
        isWeak,
        shouldWidenQuery: isWeak || notEnoughStrong,
    };
};

const annotateMatches = (
    matches: RetrievedMatch[],
    queryVariant: string,
    namespace: string,
    filterApplied: string[]
) => matches.map((match, index) => ({
    ...match,
    _queryVariant: queryVariant,
    _namespace: namespace,
    _filterApplied: filterApplied,
    _retrievalScore: match._semanticScore ?? match.score ?? 0,
    _metadataQuality:
        typeof match._metadataQuality === 'number'
            ? match._metadataQuality
            : scoreRetrievedMetadataQuality(match.metadata || {}),
    _normalizedMealType:
        match._normalizedMealType ?? inferRecommendedMealType(match.metadata || {}),
    _preRerankRank: match._preRerankRank ?? index + 1,
    _postRerankRank: match._postRerankRank ?? index + 1,
}));

export interface VectorRecord {
    id: string;
    text: string;
    metadata: Record<string, any>;
}

class PineconeService {
    private pc: PineconeType | null = null;
    private indexName: string = INDEX_NAME;
    private isInitialized = false;

    constructor() {
        this.init();
    }

    private async init() {
        if (typeof window !== 'undefined') {
            return;
        }

        const apiKey = env.pinecone.apiKey;
        if (apiKey) {
            try {
                const { Pinecone } = await import('@pinecone-database/pinecone');
                this.pc = new Pinecone({ apiKey });
                this.isInitialized = true;
                console.log('[Pinecone] Service Initialized.');
            } catch (e) {
                console.warn('[Pinecone] Initialization failed:', e);
            }
        } else {
            console.warn('[Pinecone] Missing API Key. Vector features disabled.');
        }
    }

    getClient() {
        return this.pc;
    }

    getIndex() {
        if (!this.pc) return null;
        return this.pc.index(this.indexName);
    }

    async upsert(records: VectorRecord[], namespace: string = DEFAULT_NAMESPACE) {
        if (!this.pc) return;

        try {
            const index = this.getIndex();
            if (!index) return;

            const vectors = await Promise.all(records.map(async (rec) => {
                const embedding = await generateEmbedding(rec.text);
                if (!embedding) return null;

                return {
                    id: rec.id,
                    values: embedding,
                    metadata: {
                        ...rec.metadata,
                        text: rec.text
                    }
                };
            }));

            const validVectors = vectors.filter(v => v !== null) as any[];

            if (validVectors.length > 0) {
                await index.namespace(namespace).upsert(validVectors);
                console.log(`[Pinecone] Upserted ${validVectors.length} records to namespace '${namespace}'.`);
            }
        } catch (e) {
            console.error('[Pinecone] Upsert Error:', e);
        }
    }

    async search(query: string, namespace: string = DEFAULT_NAMESPACE, topK: number = 5, options: SearchOptions = {}) {
        const enrichedQuery = options.profile ? buildEnrichedQuery(query, options.profile) : query;
        const filter = options.filter ?? buildPreferenceFilter(options.profile, namespace, options.mealType);
        if (this.pc) {
            try {
                const index = this.getIndex();
                if (!index) return [];

                const queryEmbedding = await generateEmbedding(enrichedQuery);
                if (!queryEmbedding) return [];

                const results = await index.namespace(namespace).query({
                    vector: queryEmbedding,
                    topK,
                    includeMetadata: true,
                    ...(filter ? { filter } : {})
                });

                return annotateMatches(results.matches || [], 'semantic_search', namespace, buildFilterLabels(options.profile, options.mealType));
            } catch (e) {
                console.error('[Pinecone] SDK Search Error:', e);
                return [];
            }
        }

        try {
            const { getAuthHeaders } = await import('./authHeaders');
            const host = typeof window !== 'undefined' ? window.location.hostname : '';
            const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0' || host === '::1';
            const PROJECT_ID = 'whattoeat-91e87';
            const REGION = 'us-central1';

            const url = isLocal
                ? `http://127.0.0.1:5001/${PROJECT_ID}/${REGION}/vectorSearch`
                : `https://${REGION}-${PROJECT_ID}.cloudfunctions.net/vectorSearch`;

            const authHeaders = await getAuthHeaders();
            const response = await fetchWithTimeout(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...authHeaders },
                body: JSON.stringify({ query: enrichedQuery, namespace, topK, filter }),
                timeoutMs: 8000
            });

            if (!response.ok) {
                console.warn(`[Pinecone] Proxy Error ${response.status}: ${await response.text()}`);
                return [];
            }

            const data = await response.json();
            return annotateMatches(data.matches || [], 'semantic_search', namespace, buildFilterLabels(options.profile, options.mealType));

        } catch (e) {
            console.error('[Pinecone] Proxy Search Failed:', e);
            return [];
        }
    }

    async hybridSearch(
        query: string,
        namespace: string = DEFAULT_NAMESPACE,
        options: HybridSearchOptions = {}
    ) {
        const profile = options.rerank?.profile;
        const enrichedQuery = buildEnrichedQuery(query, profile);
        const filter = buildPreferenceFilter(profile, namespace, options.mealType);
        const filterApplied = options.filterApplied || buildFilterLabels(profile, options.mealType);
        const queryVariant = options.queryVariant || 'hybrid_search';

        if (!this.pc) {
            const fallbackResults = await this.search(query, namespace, options.topK ?? 5, { profile, filter, mealType: options.mealType });
            const rerankedFallback = options.rerank ? rerankRetrievedMatches(fallbackResults, options.rerank) : fallbackResults;
            return annotateMatches(rerankedFallback, queryVariant, namespace, filterApplied);
        }

        const { topK = 5, userInteractionCount = 0 } = options;
        const alpha = options.alpha ?? Math.max(
            retrievalConfig.alphaMin,
            retrievalConfig.alphaBase - (userInteractionCount * retrievalConfig.alphaUserDecay)
        );

        try {
            const index = this.getIndex();
            if (!index) return [];

            const queryEmbedding = await generateEmbedding(enrichedQuery);
            if (!queryEmbedding) return [];

            const semanticResults = await index.namespace(namespace).query({
                vector: queryEmbedding,
                topK: topK * 2,
                includeMetadata: true,
                ...(filter ? { filter } : {})
            });

            const matches = (semanticResults.matches || []).map((match, index) => ({
                ...match,
                _preRerankRank: index + 1,
            }));
            if (matches.length === 0) return [];

            const queryTerms = enrichedQuery.toLowerCase().split(/\s+/).filter(t => t.length > 2);

            const scoredResults = matches.map(match => {
                const semanticScore = match.score || 0;
                let bm25Score = 0;
                const metadata = match.metadata || {};
                const textContent = [
                    metadata.text || '',
                    metadata.name || '',
                    metadata.cuisine || '',
                    Array.isArray(metadata.tags) ? metadata.tags.join(' ') : (metadata.tags || '')
                ].join(' ').toLowerCase();

                queryTerms.forEach(term => {
                    if (textContent.includes(term)) {
                        bm25Score += 1 / queryTerms.length;
                    }
                });

                const hybridScore = (alpha * bm25Score) + ((1 - alpha) * semanticScore);

                return {
                    ...match,
                    score: hybridScore,
                    _semanticScore: semanticScore,
                    _bm25Score: bm25Score
                };
            });

            scoredResults.sort((a, b) => (b.score || 0) - (a.score || 0));
            const reranked = options.rerank
                ? rerankRetrievedMatches(scoredResults, options.rerank)
                : scoredResults.map((match, index) => ({ ...match, _postRerankRank: index + 1 }));
            console.log(`[Pinecone] Hybrid search (alpha=${alpha.toFixed(2)}): ${reranked.length} results`);
            return annotateMatches(reranked.slice(0, topK), queryVariant, namespace, filterApplied);

        } catch (e) {
            console.error('[Pinecone] Hybrid Search Error:', e);
            return [];
        }
    }

    isAvailable(): boolean {
        return this.isInitialized && this.pc !== null;
    }

    async expandedSearch(
        baseQuery: string,
        namespace: string = DEFAULT_NAMESPACE,
        options: ExpandedSearchOptions = {}
    ): Promise<RetrievedMatch[]> {
        const { minResults = retrievalConfig.minResults, topK = 10, profile } = options;
        const runPlan = async (planEntries: ExpandedSearchPlanEntry[]) => {
            let planMatches: RetrievedMatch[] = [];
            for (const entry of planEntries) {
                const results = await this.hybridSearch(entry.query, entry.namespace, {
                    ...options,
                    topK: entry.queryVariant.includes('fallback') ? topK * 2 : topK,
                    queryVariant: entry.queryVariant,
                    filterApplied: entry.filterApplied,
                    rerank: {
                        ...options.rerank,
                        profile,
                        query: entry.query,
                    },
                });

                planMatches = dedupeMatches([...planMatches, ...results]);
                const quality = assessRetrievalQuality(planMatches, { minResults });
                if (planMatches.length >= minResults && !quality.shouldWidenQuery) {
                    break;
                }
            }
            return planMatches;
        };

        const primaryPlan = buildExpandedSearchPlan(baseQuery, profile, {
            namespace,
            mealType: options.mealType,
            sessionContext: options.rerank?.sessionContext,
        });

        let allMatches = await runPlan(primaryPlan);
        let quality = assessRetrievalQuality(allMatches, { minResults });

        if (namespace === DEFAULT_NAMESPACE && (allMatches.length < minResults || quality.shouldWidenQuery)) {
            for (const legacyNamespace of getRecommendationNamespaces(namespace).slice(1)) {
                const legacyPlan = buildExpandedSearchPlan(baseQuery, profile, {
                    namespace: legacyNamespace,
                    mealType: options.mealType,
                    sessionContext: options.rerank?.sessionContext,
                });
                const legacyMatches = await runPlan(legacyPlan);
                if (legacyMatches.length === 0) {
                    continue;
                }
                allMatches = dedupeMatches([...allMatches, ...legacyMatches]);
                allMatches = rerankRetrievedMatches(allMatches, {
                    ...options.rerank,
                    profile,
                    query: baseQuery,
                });
                quality = assessRetrievalQuality(allMatches, { minResults });
                if (allMatches.length >= minResults && !quality.shouldWidenQuery) {
                    break;
                }
            }
        }

        allMatches.sort((a, b) => (b.score || 0) - (a.score || 0));
        const highQuality = allMatches.filter((match) =>
            (match.score || 0) >= 0.42 && (match._metadataQuality || 0) >= 0.4
        );
        const mediumQuality = allMatches.filter((match) =>
            (match.score || 0) >= 0.28 && (match._metadataQuality || 0) >= 0.25
        );
        const selectedMatches =
            highQuality.length >= minResults
                ? highQuality
                : mediumQuality.length > 0
                    ? mediumQuality
                    : allMatches;

        return selectedMatches.slice(0, topK).map((match, index) => ({
            ...match,
            _postRerankRank: match._postRerankRank ?? index + 1,
        }));
    }
}

export const pineconeService = new PineconeService();
