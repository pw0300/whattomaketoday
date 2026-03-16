import React, { useState } from 'react';
import {
  DietaryPreference,
  SpicePreference,
  UserProfile,
} from '../../types';
import { ArrowRight, ChevronLeft, Heart, Plus, X } from 'lucide-react';

interface Props {
  profile: UserProfile;
  onProfileChange: (profile: UserProfile) => void;
  onNext: () => void;
  onBack: () => void;
}

const DIETARY_OPTIONS: DietaryPreference[] = [
  'Vegetarian',
  'Non-Vegetarian',
  'Vegan',
  'Any',
];

const SPICE_OPTIONS: SpicePreference[] = ['Any', 'Mild', 'Medium', 'Hot'];

const CUISINE_SUGGESTIONS = [
  'North Indian',
  'South Indian',
  'Gujarati',
  'Punjabi',
  'Italian',
  'Mediterranean',
  'Chinese',
  'Thai',
];

const PlanningStep: React.FC<Props> = ({
  profile,
  onProfileChange,
  onNext,
  onBack,
}) => {
  const [favoriteInput, setFavoriteInput] = useState('');

  const toggleCuisine = (value: string) => {
    onProfileChange({
      ...profile,
      cuisines: profile.cuisines.includes(value)
        ? profile.cuisines.filter((item) => item !== value)
        : [...profile.cuisines, value],
    });
  };

  const addFavorite = () => {
    const trimmed = favoriteInput.trim();
    if (!trimmed) {
      return;
    }

    onProfileChange({
      ...profile,
      likedDishes: [...(profile.likedDishes || []), trimmed],
    });
    setFavoriteInput('');
  };

  const removeFavorite = (value: string) => {
    onProfileChange({
      ...profile,
      likedDishes: (profile.likedDishes || []).filter((item) => item !== value),
    });
  };

  return (
    <div className="flex h-full flex-col">
      <div className="mb-6">
        <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.2em] text-[#1A4D2E]/45">
          Step 3 of 4
        </p>
        <h2 className="font-serif text-3xl text-[#1A4D2E] mb-2">
          Planning basics
        </h2>
        <p className="text-sm text-[#1A4D2E]/60">
          Just enough detail to make the first weekly plan feel right. Pantry,
          biometrics, and deeper health tuning can come later.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto space-y-8 pr-2 no-scrollbar">
        <div>
          <label className="mb-3 block font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#1A4D2E]/45">
            Diet and meals
          </label>
          <div className="grid grid-cols-2 gap-3">
            {DIETARY_OPTIONS.map((option) => (
              <button
                key={option}
                onClick={() =>
                  onProfileChange({ ...profile, dietaryPreference: option })
                }
                className={`rounded-xl border px-4 py-3 text-sm font-bold transition ${
                  profile.dietaryPreference === option
                    ? 'border-[#1A4D2E] bg-[#1A4D2E] text-white'
                    : 'border-[#1A4D2E]/10 bg-white text-[#1A4D2E]'
                }`}
              >
                {option}
              </button>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3">
            {[1, 2, 3].map((value) => (
              <button
                key={value}
                onClick={() =>
                  onProfileChange({ ...profile, mealsPerDay: value })
                }
                className={`rounded-xl border px-4 py-3 text-xs font-bold uppercase tracking-wider transition ${
                  (profile.mealsPerDay || 2) === value
                    ? 'border-[#F9C74F] bg-[#F9C74F] text-[#1A4D2E]'
                    : 'border-[#1A4D2E]/10 bg-white text-[#1A4D2E]/75'
                }`}
              >
                {value === 1 ? '1 meal' : `${value} meals`}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-3 block font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#1A4D2E]/45">
            Preferred cuisines
          </label>
          <div className="flex flex-wrap gap-2">
            {CUISINE_SUGGESTIONS.map((cuisine) => (
              <button
                key={cuisine}
                onClick={() => toggleCuisine(cuisine)}
                className={`rounded-full border px-4 py-2 text-xs font-bold uppercase tracking-wider transition ${
                  profile.cuisines.includes(cuisine)
                    ? 'border-[#1A4D2E] bg-[#1A4D2E] text-white'
                    : 'border-[#1A4D2E]/10 bg-white text-[#1A4D2E]/75'
                }`}
              >
                {cuisine}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-3 block font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#1A4D2E]/45">
            Spice preference
          </label>
          <div className="flex flex-wrap gap-2">
            {SPICE_OPTIONS.map((option) => (
              <button
                key={option}
                onClick={() =>
                  onProfileChange({ ...profile, spicePreference: option })
                }
                className={`rounded-full border px-4 py-2 text-xs font-bold uppercase tracking-wider transition ${
                  (profile.spicePreference || 'Any') === option
                    ? 'border-[#F9C74F] bg-[#F9C74F] text-[#1A4D2E]'
                    : 'border-[#1A4D2E]/10 bg-white text-[#1A4D2E]/75'
                }`}
              >
                {option}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-[#1A4D2E]/10 bg-white p-4 shadow-sm">
          <label className="mb-3 block font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#1A4D2E]/45">
            Favorites and notes
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={favoriteInput}
              onChange={(event) => setFavoriteInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  addFavorite();
                }
              }}
              placeholder="Add a favorite dish you already know you like"
              className="flex-1 rounded-xl border border-[#1A4D2E]/10 bg-[#F8F5F2] px-4 py-3 text-sm outline-none transition focus:border-[#1A4D2E]"
            />
            <button
              onClick={addFavorite}
              className="rounded-xl bg-[#F9C74F] px-4 text-[#1A4D2E] transition hover:bg-yellow-400"
            >
              <Plus size={18} />
            </button>
          </div>

          {(profile.likedDishes || []).length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {(profile.likedDishes || []).map((dish) => (
                <span
                  key={dish}
                  className="inline-flex items-center gap-2 rounded-full border border-[#F9C74F]/50 bg-[#F9C74F]/15 px-3 py-1 text-xs font-bold text-[#1A4D2E]"
                >
                  <Heart size={12} />
                  {dish}
                  <button onClick={() => removeFavorite(dish)}>
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}

          <textarea
            value={profile.additionalNotes || ''}
            onChange={(event) =>
              onProfileChange({
                ...profile,
                additionalNotes: event.target.value,
              })
            }
            placeholder="Optional note. Example: prefer mild dinners, no late meals, want higher-protein lunches."
            className="mt-4 h-20 w-full rounded-xl border border-[#1A4D2E]/10 bg-[#F8F5F2] p-4 font-mono text-xs outline-none transition focus:border-[#1A4D2E]"
          />
        </div>
      </div>

      <div className="mt-6 flex gap-4">
        <button
          onClick={onBack}
          className="flex h-14 w-14 items-center justify-center rounded-full border border-[#1A4D2E]/10 text-[#1A4D2E] transition hover:bg-gray-50"
        >
          <ChevronLeft size={24} />
        </button>
        <button
          onClick={onNext}
          className="flex-1 rounded-full bg-[#1A4D2E] px-6 py-4 font-mono text-sm font-bold uppercase tracking-widest text-white shadow-xl transition hover:bg-[#143d24]"
        >
          Continue <ArrowRight size={18} className="inline-block" />
        </button>
      </div>
    </div>
  );
};

export default PlanningStep;
