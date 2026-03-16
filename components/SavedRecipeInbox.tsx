import React, { useMemo, useState } from 'react';
import { BookmarkPlus, CheckCircle2, Loader2, Plus, Trash2, Wand2 } from 'lucide-react';
import type { CapturedRecipe, UserProfile } from '../types';
import { createCapturedRecipe, parseCapturedRecipe } from '../services/savedRecipeService';
import { trackEvent } from '../services/analyticsService';
import { useStore } from '../store/useStore';

interface Props {
  userProfile: UserProfile;
}

const SavedRecipeInbox: React.FC<Props> = ({ userProfile }) => {
  const {
    savedRecipes,
    addSavedRecipe,
    updateSavedRecipe,
    removeSavedRecipe,
    approvedDishes,
    setApprovedDishes,
  } = useStore((state) => ({
    savedRecipes: state.savedRecipes,
    addSavedRecipe: state.addSavedRecipe,
    updateSavedRecipe: state.updateSavedRecipe,
    removeSavedRecipe: state.removeSavedRecipe,
    approvedDishes: state.approvedDishes,
    setApprovedDishes: state.setApprovedDishes,
  }));

  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [sourceType, setSourceType] = useState<CapturedRecipe['sourceType']>('url');
  const [title, setTitle] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [parsingId, setParsingId] = useState<string | null>(null);

  const parsedCount = useMemo(
    () => savedRecipes.filter((recipe) => recipe.parseStatus === 'parsed').length,
    [savedRecipes],
  );

  const resetComposer = () => {
    setTitle('');
    setSourceUrl('');
    setNotes('');
    setSourceType('url');
    setIsComposerOpen(false);
  };

  const handleAdd = () => {
    const recipe = createCapturedRecipe({
      title,
      notes,
      sourceType,
      sourceUrl,
    });
    addSavedRecipe(recipe);
    void trackEvent('saved_recipe_added', {
      source_type: sourceType,
      has_url: recipe.sourceUrl ? 1 : 0,
    });
    resetComposer();
  };

  const handleParse = async (recipe: CapturedRecipe) => {
    setParsingId(recipe.id);
    try {
      const parsed = await parseCapturedRecipe(recipe, userProfile);
      updateSavedRecipe(recipe.id, parsed.recipe);
      void trackEvent('saved_recipe_parsed', {
        success: parsed.dish ? 1 : 0,
        source_type: recipe.sourceType,
      });
    } finally {
      setParsingId(null);
    }
  };

  const handleUseInMenu = (recipe: CapturedRecipe) => {
    const dish = recipe.parsedDish;
    if (!dish) return;
    const normalizedName = dish.name.trim().toLowerCase();
    if (
      approvedDishes.some(
        (current) =>
          current.id === dish.id || current.name.trim().toLowerCase() === normalizedName,
      )
    ) {
      return;
    }
    setApprovedDishes((current) => [dish, ...current]);
    void trackEvent('saved_recipe_planned', {
      recipe_id: recipe.id,
      dish_id: dish.id,
    });
  };

  return (
    <div className="rounded-[2rem] border border-[#1A4D2E]/10 bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#1A4D2E]/45">
            Saved recipe inbox
          </p>
          <h3 className="mt-2 font-serif text-2xl text-[#1A4D2E]">
            Stop losing recipes you meant to cook
          </h3>
          <p className="mt-2 max-w-xl text-sm text-[#1A4D2E]/65">
            Save a link or quick note, turn it into a safe structured dish, then add it to this week when it is ready.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsComposerOpen((current) => !current)}
          className="inline-flex items-center gap-2 rounded-full bg-[#1A4D2E] px-4 py-3 font-mono text-xs font-bold uppercase tracking-wider text-white"
        >
          <Plus size={14} />
          Add saved recipe
        </button>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-3">
        <div className="rounded-2xl border border-[#1A4D2E]/10 bg-[#F8F5F2] px-4 py-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#1A4D2E]/45">
            Inbox
          </p>
          <p className="mt-2 text-2xl font-black text-[#1A4D2E]">{savedRecipes.length}</p>
        </div>
        <div className="rounded-2xl border border-[#1A4D2E]/10 bg-[#F8F5F2] px-4 py-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#1A4D2E]/45">
            Ready to use
          </p>
          <p className="mt-2 text-2xl font-black text-[#1A4D2E]">{parsedCount}</p>
        </div>
        <div className="rounded-2xl border border-[#1A4D2E]/10 bg-[#F8F5F2] px-4 py-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#1A4D2E]/45">
            How it works
          </p>
          <p className="mt-2 text-sm text-[#1A4D2E]/65">
            Save first. Parse when ready. Only safe structured dishes get added to your menu.
          </p>
        </div>
      </div>

      {isComposerOpen && (
        <div className="mt-5 rounded-2xl border border-[#1A4D2E]/10 bg-[#F8F5F2] p-4">
          <div className="flex gap-2">
            {(['url', 'manual'] as const).map((option) => {
              const selected = sourceType === option;
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => setSourceType(option)}
                  className={`rounded-full px-4 py-2 text-[11px] font-bold uppercase tracking-wider ${
                    selected
                      ? 'bg-[#1A4D2E] text-white'
                      : 'bg-white text-[#1A4D2E]/75'
                  }`}
                >
                  {option === 'url' ? 'Paste link' : 'Quick note'}
                </button>
              );
            })}
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Recipe title or creator note"
              className="rounded-xl border border-[#1A4D2E]/10 bg-white px-4 py-3 text-sm outline-none focus:border-[#1A4D2E]"
            />
            {sourceType === 'url' && (
              <input
                value={sourceUrl}
                onChange={(event) => setSourceUrl(event.target.value)}
                placeholder="Instagram / blog link"
                className="rounded-xl border border-[#1A4D2E]/10 bg-white px-4 py-3 text-sm outline-none focus:border-[#1A4D2E]"
              />
            )}
          </div>
          <textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="What did you save this for? Example: no onion-garlic, make it lighter, use for Friday dinner."
            className="mt-3 h-24 w-full rounded-xl border border-[#1A4D2E]/10 bg-white px-4 py-3 text-sm outline-none focus:border-[#1A4D2E]"
          />
          <div className="mt-4 flex gap-3">
            <button
              type="button"
              onClick={handleAdd}
              disabled={!title.trim() && !sourceUrl.trim() && !notes.trim()}
              className="rounded-full bg-[#1A4D2E] px-5 py-3 font-mono text-xs font-bold uppercase tracking-wider text-white disabled:cursor-not-allowed disabled:bg-[#1A4D2E]/35"
            >
              Save draft
            </button>
            <button
              type="button"
              onClick={resetComposer}
              className="rounded-full border border-[#1A4D2E]/10 px-5 py-3 font-mono text-xs font-bold uppercase tracking-wider text-[#1A4D2E]"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="mt-5 space-y-3">
        {savedRecipes.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#1A4D2E]/15 bg-[#F8F5F2] px-4 py-6 text-center text-sm text-[#1A4D2E]/60">
            Your saved recipes will land here after the first link or note.
          </div>
        ) : (
          savedRecipes.map((recipe) => (
            <div
              key={recipe.id}
              className="rounded-2xl border border-[#1A4D2E]/10 bg-[#F8F5F2] p-4"
            >
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-2 rounded-full border border-[#1A4D2E]/10 bg-white px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#1A4D2E]/55">
                      <BookmarkPlus size={12} />
                      {recipe.sourceType === 'url' ? 'Link saved' : 'Manual note'}
                    </span>
                    <span
                      className={`rounded-full px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.18em] ${
                        recipe.parseStatus === 'parsed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : recipe.parseStatus === 'failed'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-white text-[#1A4D2E]/55'
                      }`}
                    >
                      {recipe.parseStatus === 'parsed'
                        ? 'Ready'
                        : recipe.parseStatus === 'failed'
                        ? 'Needs edits'
                        : 'Draft'}
                    </span>
                  </div>
                  <h4 className="mt-3 text-lg font-black text-[#1A4D2E]">{recipe.title}</h4>
                  {recipe.sourceUrl && (
                    <p className="mt-1 truncate text-xs text-[#1A4D2E]/50">{recipe.sourceUrl}</p>
                  )}
                  {recipe.notes && (
                    <p className="mt-2 text-sm text-[#1A4D2E]/65">{recipe.notes}</p>
                  )}
                  {recipe.parsedDish && (
                    <p className="mt-2 text-sm font-semibold text-[#1A4D2E]">
                      Parsed as: {recipe.parsedDish.localName || recipe.parsedDish.name}
                    </p>
                  )}
                  {recipe.parseError && (
                    <p className="mt-2 text-sm text-amber-700">{recipe.parseError}</p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleParse(recipe)}
                    disabled={parsingId === recipe.id}
                    className="inline-flex items-center gap-2 rounded-full border border-[#1A4D2E]/10 bg-white px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#1A4D2E] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {parsingId === recipe.id ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Wand2 size={14} />
                    )}
                    Parse
                  </button>
                  {recipe.parsedDish && (
                    <button
                      type="button"
                      onClick={() => handleUseInMenu(recipe)}
                      className="inline-flex items-center gap-2 rounded-full bg-[#1A4D2E] px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-white"
                    >
                      <CheckCircle2 size={14} />
                      Add to menu
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => removeSavedRecipe(recipe.id)}
                    className="inline-flex items-center gap-2 rounded-full border border-[#1A4D2E]/10 bg-white px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#1A4D2E]/70"
                  >
                    <Trash2 size={14} />
                    Remove
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default SavedRecipeInbox;
