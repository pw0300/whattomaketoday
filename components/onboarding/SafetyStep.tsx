import React from 'react';
import { Allergen, HealthCondition, UserProfile } from '../../types';
import { ChevronLeft, Check, ShieldCheck } from 'lucide-react';
import { motion } from 'framer-motion';
import HealthPreferenceControls from '../HealthPreferenceControls';
import {
  applyConditionPlanDefaults,
  pruneConditionPlanPreferences,
} from '../../services/healthConditionPlanService';

interface Props {
  profile: UserProfile;
  onProfileChange: (profile: UserProfile) => void;
  onNext: () => void;
  onBack: () => void;
}

const SafetyStep: React.FC<Props> = ({
  profile,
  onProfileChange,
  onNext,
  onBack,
}) => {
  const toggleAllergen = (value: Allergen) => {
    onProfileChange({
      ...profile,
      allergens: profile.allergens.includes(value)
        ? profile.allergens.filter((item) => item !== value)
        : [...profile.allergens, value],
    });
  };

  const toggleCondition = (value: HealthCondition) => {
    const wasSelected = profile.conditions.includes(value);
    const nextProfile = {
      ...profile,
      conditions: wasSelected
        ? profile.conditions.filter((item) => item !== value)
        : [...profile.conditions, value],
    };
    onProfileChange(
      wasSelected
        ? pruneConditionPlanPreferences(nextProfile)
        : applyConditionPlanDefaults(nextProfile, value),
    );
  };

  return (
    <div className="flex h-full flex-col">
      <div className="mb-6">
        <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.2em] text-[#1A4D2E]/45">
          Step 2 of 4
        </p>
        <h2 className="font-serif text-3xl text-[#1A4D2E] mb-2">
          Safety first
        </h2>
        <p className="text-sm text-[#1A4D2E]/60">
          Tell us what must stay out of the plan. Health guidance is optional,
          but available if you want safer filtering from the start.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto space-y-8 pr-2 no-scrollbar">
        <div>
          <label className="mb-3 block font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#1A4D2E]/45">
            Allergies and restricted items
          </label>
          <div className="grid grid-cols-2 gap-3">
            {Object.values(Allergen).map((allergen) => {
              const isSelected = profile.allergens.includes(allergen);
              return (
                <motion.button
                  key={allergen}
                  onClick={() => toggleAllergen(allergen)}
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  className={`rounded-xl border p-4 text-left transition-all ${
                    isSelected
                      ? 'border-[#1A4D2E] bg-[#1A4D2E] text-white shadow-lg shadow-[#1A4D2E]/15'
                      : 'border-[#1A4D2E]/10 bg-white text-[#1A4D2E]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-bold">{allergen}</span>
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-full ${
                        isSelected
                          ? 'bg-[#F9C74F] text-[#1A4D2E]'
                          : 'bg-[#F8F5F2] text-[#1A4D2E]/25'
                      }`}
                    >
                      <Check size={13} strokeWidth={3} />
                    </span>
                  </div>
                </motion.button>
              );
            })}
          </div>
          <textarea
            value={profile.allergenNotes}
            onChange={(event) =>
              onProfileChange({ ...profile, allergenNotes: event.target.value })
            }
            placeholder="Anything else to avoid? Example: no raw tomatoes, no peanuts in chutney."
            className="mt-3 h-20 w-full rounded-xl border border-[#1A4D2E]/10 bg-[#F8F5F2] p-4 font-mono text-xs outline-none transition focus:border-[#1A4D2E]"
          />
        </div>

        <div className="rounded-2xl border border-[#1A4D2E]/10 bg-white p-4 shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <div>
              <label className="block font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#1A4D2E]/45">
                Optional health guidance
              </label>
              <p className="mt-2 text-sm text-[#1A4D2E]/60">
                Use this only if you want the planner to respect condition-aware
                food preferences from the beginning.
              </p>
            </div>
            <span className="rounded-full border border-[#1A4D2E]/10 bg-[#F8F5F2] px-4 py-2 font-mono text-[10px] font-bold uppercase tracking-[0.15em] text-[#1A4D2E]/65">
              Skip if not needed
            </span>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {Object.values(HealthCondition)
              .filter((condition) => condition !== HealthCondition.None)
              .map((condition) => {
                const isSelected = profile.conditions.includes(condition);
                return (
                  <button
                    key={condition}
                    onClick={() => toggleCondition(condition)}
                    className={`rounded-full border px-4 py-2 text-xs font-bold uppercase tracking-wider transition ${
                      isSelected
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-[#1A4D2E]/10 bg-[#F8F5F2] text-[#1A4D2E]/75'
                    }`}
                  >
                    {condition}
                  </button>
                );
              })}
          </div>

          <div className="mt-4 flex items-center justify-between rounded-xl border border-blue-100 bg-blue-50 px-4 py-3">
            <div>
              <p className="font-bold text-blue-900">Safer filtering</p>
              <p className="text-xs text-blue-800/75">
                Filter higher-risk dishes more aggressively for selected conditions.
              </p>
            </div>
            <button
              onClick={() =>
                onProfileChange({
                  ...profile,
                  strictMedical: !(profile.strictMedical ?? false),
                })
              }
              className={`rounded-full px-4 py-2 text-[10px] font-bold uppercase tracking-wider ${
                profile.strictMedical
                  ? 'bg-blue-700 text-white'
                  : 'bg-white text-blue-800'
              }`}
            >
              {profile.strictMedical ? 'On' : 'Off'}
            </button>
          </div>

          <HealthPreferenceControls
            profile={profile}
            onProfileChange={onProfileChange}
          />

          <textarea
            value={profile.conditionNotes}
            onChange={(event) =>
              onProfileChange({ ...profile, conditionNotes: event.target.value })
            }
            placeholder="Optional note. Example: prefer lower-GI meals, avoid sweet breakfasts, reduce salt."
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
          Continue
        </button>
      </div>
    </div>
  );
};

export default SafetyStep;
