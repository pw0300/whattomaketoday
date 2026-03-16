import type { CapturedRecipe, UserProfile } from '../types';
import { analyzeAndGenerateDish } from './geminiService';
import { dishPassesProfileSafety } from './recommendationService';

const normalizeTitleFromUrl = (value: string) => {
  try {
    const url = new URL(value);
    const slug = url.pathname
      .split('/')
      .filter(Boolean)
      .pop();
    if (!slug) {
      return value;
    }
    return slug
      .replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, (match) => match.toUpperCase());
  } catch {
    return value;
  }
};

const buildSavedRecipePrompt = (recipe: CapturedRecipe) =>
  [
    recipe.title.trim(),
    recipe.notes?.trim(),
    recipe.sourceUrl ? `Source link: ${recipe.sourceUrl.trim()}` : '',
  ]
    .filter(Boolean)
    .join('. ');

export const createCapturedRecipe = ({
  title,
  notes,
  sourceType,
  sourceUrl,
}: {
  title: string;
  notes?: string;
  sourceType: CapturedRecipe['sourceType'];
  sourceUrl?: string;
}): CapturedRecipe => {
  const now = Date.now();
  const resolvedTitle =
    title.trim() ||
    (sourceUrl ? normalizeTitleFromUrl(sourceUrl.trim()) : 'Saved recipe');

  return {
    id: `saved_${now}_${Math.random().toString(36).slice(2, 8)}`,
    title: resolvedTitle,
    notes: notes?.trim() || '',
    sourceType,
    sourceUrl: sourceUrl?.trim() || undefined,
    createdAt: now,
    updatedAt: now,
    parseStatus: 'draft',
  };
};

export const parseCapturedRecipe = async (
  recipe: CapturedRecipe,
  profile: UserProfile,
) => {
  const prompt = buildSavedRecipePrompt(recipe);
  if (!prompt.trim()) {
    return {
      recipe: {
        ...recipe,
        parseStatus: 'failed' as const,
        parseError: 'Add a title or a short note before trying to use this recipe.',
        updatedAt: Date.now(),
      },
      dish: null,
    };
  }

  const dish = await analyzeAndGenerateDish(
    'text',
    `Saved recipe to structure into a cookable dish: ${prompt}`,
    '1K',
    profile,
    'Infer the real dish and keep it practical for weekly meal planning.',
  );

  if (!dish) {
    return {
      recipe: {
        ...recipe,
        parseStatus: 'failed' as const,
        parseError: 'We could not turn this saved recipe into a structured meal yet.',
        updatedAt: Date.now(),
      },
      dish: null,
    };
  }

  if (!dishPassesProfileSafety(dish, profile)) {
    return {
      recipe: {
        ...recipe,
        parseStatus: 'failed' as const,
        parseError: 'This saved recipe does not match the current safety or diet settings.',
        updatedAt: Date.now(),
      },
      dish: null,
    };
  }

  return {
    recipe: {
      ...recipe,
      parseStatus: 'parsed' as const,
      parsedDish: dish,
      parseError: undefined,
      updatedAt: Date.now(),
    },
    dish,
  };
};
