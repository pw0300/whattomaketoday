import { db } from './firebaseService';
import { collection, addDoc, getDocs, query, where, limit } from 'firebase/firestore';
import { Dish, UserProfile } from '../types';
import { pineconeService } from './pineconeService';

export interface DatasetEntry {
    id?: string;
    dish: Partial<Dish>;
    profileContext: {
        dietaryPreference?: string;
        allergens?: string[];
        cuisines?: string[];
    };
    rating: 'positive' | 'negative' | 'neutral';
    timestamp: number;
    sourceModel?: string;
}

const DATASET_COLLECTION = 'fine_tuning_dataset';
const GOLDEN_COLLECTION = 'golden_dataset';
const GOLDEN_NAMESPACE = 'golden';

/**
 * Log a user interaction for future training.
 * Fire-and-forget: doesn't block UI.
 */
export const logInteraction = (
    dish: Dish,
    profile: UserProfile,
    rating: DatasetEntry['rating'],
    sourceModel: string = 'gemini-2.5-flash'
): void => {
    if (!db) return;

    const entry: DatasetEntry = {
        dish: { id: dish.id, name: dish.name, cuisine: dish.cuisine, tags: dish.tags },
        profileContext: {
            dietaryPreference: profile.dietaryPreference,
            allergens: profile.allergens,
            cuisines: profile.cuisines
        },
        rating,
        timestamp: Date.now(),
        sourceModel
    };

    // Non-blocking write
    addDoc(collection(db, DATASET_COLLECTION), entry).catch(e =>
        console.warn("[DatasetService] Log failed:", e.message)
    );
};

/**
 * Retrieve Golden Examples for Few-Shot Prompting via Tag Search (Fast).
 * Returns high-quality dishes matching the given tag (e.g., "Chicken", "Vegetarian").
 */
export const getGoldenExamples = async (
    tag: string = 'Non-Veg',
    count: number = 3
): Promise<Dish[]> => {
    if (!db) return [];

    try {
        const q = query(
            collection(db, GOLDEN_COLLECTION),
            where('searchTags', 'array-contains', tag),
            limit(10)
        );

        const snapshot = await getDocs(q);
        if (snapshot.empty) return [];

        const pool = snapshot.docs.map(d => d.data() as Dish);

        // Randomize for variety
        return pool.sort(() => 0.5 - Math.random()).slice(0, count);
    } catch (e) {
        console.warn("[DatasetService] Golden fetch failed:", e);
        return [];
    }
};

/**
 * Retrieve Golden Examples via Semantic Search (Pinecone).
 * Finds dishes similar to the query text using embeddings.
 * Best for finding "dishes similar to what user likes".
 */
export const getGoldenExamplesSemantic = async (
    queryText: string,
    count: number = 3,
    filter?: { diet?: string; cuisine?: string; protein?: string }
): Promise<Partial<Dish>[]> => {
    if (!pineconeService.isAvailable()) {
        console.warn("[DatasetService] Pinecone not available, falling back to tag search");
        return getGoldenExamples(queryText, count);
    }

    try {
        // Build Pinecone filter from options
        const pineconeFilter: Record<string, any> = {};
        if (filter?.diet) pineconeFilter.diet = { $eq: filter.diet };
        if (filter?.cuisine) pineconeFilter.cuisine = { $eq: filter.cuisine };
        if (filter?.protein) pineconeFilter.protein = { $eq: filter.protein };

        const results = await pineconeService.search(
            queryText,
            GOLDEN_NAMESPACE,
            count * 2, // Fetch more, then filter
            { filter: Object.keys(pineconeFilter).length > 0 ? pineconeFilter : undefined }
        );

        if (!results || results.length === 0) {
            return getGoldenExamples(queryText, count);
        }

        // Map Pinecone results to Dish-like objects
        return results.slice(0, count).map((match: any) => ({
            id: match.id,
            name: match.metadata?.name || '',
            description: match.metadata?.description || '',
            cuisine: match.metadata?.cuisine || '',
            type: match.metadata?.type || 'Dinner',
            tags: match.metadata?.tags?.split(',') || [],
            matchScore: Math.round((match.score || 0) * 100)
        }));
    } catch (e) {
        console.warn("[DatasetService] Semantic search failed:", e);
        return getGoldenExamples(queryText, count);
    }
};

/**
 * Smart Golden Retrieval: Uses semantic search if available, falls back to tags.
 */
export const getSmartGoldenExamples = async (
    profile: UserProfile,
    count: number = 3
): Promise<Partial<Dish>[]> => {
    // Build a query from user's liked dishes or cuisines
    const likedDishes = profile.likedDishes?.slice(0, 3).join(', ') || '';
    const cuisines = profile.cuisines?.slice(0, 2).join(' ') || '';
    const queryText = `${likedDishes} ${cuisines} ${profile.dietaryPreference}`.trim();

    if (!queryText) {
        // No context, use tag-based
        return getGoldenExamples(profile.dietaryPreference || 'Vegetarian', count);
    }

    return getGoldenExamplesSemantic(queryText, count, {
        diet: profile.dietaryPreference,
        cuisine: profile.cuisines?.[0]
    });
};

/**
 * Save a Golden Example (System or Admin curated).
 */
export const saveGoldenExample = async (dish: Dish, searchTags: string[]): Promise<void> => {
    if (!db) return;

    const record = { ...dish, searchTags, timestamp: Date.now() };
    await addDoc(collection(db, GOLDEN_COLLECTION), record);
};

