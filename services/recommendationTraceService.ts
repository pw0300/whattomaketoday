import { addDoc, collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { STORAGE_KEYS } from '../constants';
import { DayPlan, Dish, UserProfile } from '../types';
import { db } from './firebaseService';
import { getLocalJSON, setLocalJSON } from '../utils/storage';
import type { RecommendationCandidate, RecommendationSource } from './recommendationService';

export type RecommendationOutcome =
  | 'shown'
  | 'liked'
  | 'disliked'
  | 'planned'
  | 'cooked'
  | 'removed_from_plan';

export interface RecommendationCandidateTrace extends RecommendationCandidate {
  dish: Dish;
  source: RecommendationSource;
  rank: number;
}

interface RecommendationAssignment {
  runId: string;
  dishId: string;
  rank: number;
  source: string;
  context: string;
  createdAt: number;
  platform: 'web';
}

interface PersistRecommendationRunInput {
  userId?: string;
  profile: UserProfile;
  context: string;
  requestedCount: number;
  mode?: 'batch' | 'progressive';
  note?: string;
  candidates: RecommendationCandidateTrace[];
}

const MAX_ASSIGNMENTS = 240;
const emittedOutcomeKeys = new Set<string>();

const normalize = (value: string) => value.trim().toLowerCase();

const buildProfileSnapshot = (profile: UserProfile) => ({
  dietaryPreference: profile.dietaryPreference,
  cuisines: profile.cuisines || [],
  allergens: profile.allergens || [],
  conditions: profile.conditions || [],
  mealsPerDay: profile.mealsPerDay || null,
  spicePreference: profile.spicePreference || null,
  adaptiveMacros: profile.adaptiveMacros ?? null,
  strictMedical: profile.strictMedical ?? null
});

const readAssignments = () =>
  getLocalJSON<Record<string, RecommendationAssignment>>(
    STORAGE_KEYS.RECOMMENDATION_ASSIGNMENTS,
    {}
  );

const writeAssignments = (
  assignments: Record<string, RecommendationAssignment>
) => {
  const limitedEntries = Object.entries(assignments)
    .sort(([, left], [, right]) => right.createdAt - left.createdAt)
    .slice(0, MAX_ASSIGNMENTS);
  setLocalJSON(
    STORAGE_KEYS.RECOMMENDATION_ASSIGNMENTS,
    Object.fromEntries(limitedEntries)
  );
};

const rememberAssignments = (
  runId: string,
  context: string,
  candidates: RecommendationCandidateTrace[]
) => {
  const nextAssignments = readAssignments();
  const now = Date.now();

  candidates.forEach((candidate, index) => {
    nextAssignments[candidate.dish.id] = {
      runId,
      dishId: candidate.dish.id,
      rank: candidate.rank || index + 1,
      source: candidate.source,
      context,
      createdAt: now + index,
      platform: 'web'
    };
  });

  writeAssignments(nextAssignments);
};

export const buildRecommendationCandidateDoc = (
  runId: string,
  context: string,
  candidate: RecommendationCandidateTrace
) => ({
  runId,
  dishId: candidate.dish.id,
  rank: candidate.rank,
  source: candidate.source,
  context,
  retrievalScore: candidate.retrievalScore ?? null,
  rerankScore: candidate.rerankScore ?? null,
  score: candidate.score ?? candidate.dish.matchScore ?? null,
  queryVariant: candidate.queryVariant ?? null,
  namespace: candidate.namespace ?? null,
  filterApplied: candidate.filterApplied ?? [],
  preRerankRank: candidate.preRerankRank ?? null,
  postRerankRank: candidate.postRerankRank ?? candidate.rank,
  reasonTags: candidate.reasonTags ?? [],
  dish: {
    id: candidate.dish.id,
    name: candidate.dish.name,
    localName: candidate.dish.localName,
    cuisine: candidate.dish.cuisine,
    type: candidate.dish.type,
    primaryIngredient: candidate.dish.primaryIngredient || null,
    tags: candidate.dish.tags || [],
    healthTags: candidate.dish.healthTags || []
  },
  createdAt: serverTimestamp(),
  createdAtMs: Date.now()
});

export const persistRecommendationRun = async ({
  userId,
  profile,
  context,
  requestedCount,
  mode = 'batch',
  note,
  candidates
}: PersistRecommendationRunInput): Promise<string | null> => {
  if (candidates.length === 0) {
    return null;
  }

  const runId = crypto.randomUUID();
  rememberAssignments(runId, context, candidates);

  if (!db) {
    return runId;
  }

  try {
    const runRef = doc(collection(db, 'recommendation_runs'), runId);
    const batch = writeBatch(db);

    batch.set(runRef, {
      runId,
      userId: userId || null,
      platform: 'web',
      context,
      requestedCount,
      candidateCount: candidates.length,
      mode,
      note: note || null,
      profileSnapshot: buildProfileSnapshot(profile),
      createdAt: serverTimestamp(),
      createdAtMs: Date.now()
    });

    candidates.forEach((candidate, index) => {
      const candidateId = `${String(index + 1).padStart(3, '0')}_${candidate.dish.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
      batch.set(
        doc(collection(runRef, 'candidates'), candidateId),
        buildRecommendationCandidateDoc(runId, context, candidate)
      );
    });

    await batch.commit();
  } catch (error) {
    console.warn('[RecommendationTrace] Failed to persist run', error);
  }

  return runId;
};

const readAssignmentForDish = (dishId: string) => {
  const assignments = readAssignments();
  return assignments[dishId] || null;
};

export const recordRecommendationOutcomeForDish = async (
  dish: Dish,
  outcome: RecommendationOutcome,
  extras: Record<string, unknown> = {}
): Promise<void> => {
  const assignment = readAssignmentForDish(dish.id);
  if (!assignment || !db) {
    return;
  }

  const outcomeKey = `${assignment.runId}:${dish.id}:${outcome}`;
  if ((outcome === 'shown' || outcome === 'planned') && emittedOutcomeKeys.has(outcomeKey)) {
    return;
  }
  emittedOutcomeKeys.add(outcomeKey);

  try {
    const runRef = doc(collection(db, 'recommendation_runs'), assignment.runId);
    await addDoc(collection(runRef, 'outcomes'), {
      runId: assignment.runId,
      dishId: dish.id,
      outcome,
      source: assignment.source,
      rank: assignment.rank,
      context: assignment.context,
      platform: 'web',
      dish: {
        id: dish.id,
        name: dish.name,
        localName: dish.localName,
        cuisine: dish.cuisine,
        type: dish.type
      },
      createdAt: serverTimestamp(),
      createdAtMs: Date.now(),
      ...extras
    });
  } catch (error) {
    console.warn('[RecommendationTrace] Failed to persist outcome', error);
  }
};

const extractPlannedDishes = (plan: DayPlan[]) => {
  const dishes: Dish[] = [];
  plan.forEach((day) => {
    if (day.breakfast) dishes.push(day.breakfast);
    if (day.lunch) dishes.push(day.lunch);
    if (day.dinner) dishes.push(day.dinner);
  });
  return dishes;
};

const countPlannedDishes = (plan: DayPlan[]) => {
  const counts = new Map<string, Dish[]>();
  extractPlannedDishes(plan).forEach((dish) => {
    const key = normalize(dish.id);
    if (!key) {
      return;
    }
    const existing = counts.get(key) || [];
    existing.push(dish);
    counts.set(key, existing);
  });
  return counts;
};

export const recordPlanChanges = async (
  previousPlan: DayPlan[],
  nextPlan: DayPlan[]
): Promise<void> => {
  const previousCounts = countPlannedDishes(previousPlan);
  const nextCounts = countPlannedDishes(nextPlan);
  const tasks: Promise<void>[] = [];

  nextCounts.forEach((dishes, key) => {
    const previous = previousCounts.get(key) || [];
    for (let index = previous.length; index < dishes.length; index += 1) {
      tasks.push(
        recordRecommendationOutcomeForDish(dishes[index], 'planned', {
          mealPlanEvent: 'added_to_plan'
        })
      );
    }
  });

  previousCounts.forEach((dishes, key) => {
    const next = nextCounts.get(key) || [];
    for (let index = next.length; index < dishes.length; index += 1) {
      tasks.push(
        recordRecommendationOutcomeForDish(dishes[index], 'removed_from_plan', {
          mealPlanEvent: 'removed_from_plan'
        })
      );
    }
  });

  if (tasks.length === 0) {
    return;
  }

  await Promise.allSettled(tasks);
};