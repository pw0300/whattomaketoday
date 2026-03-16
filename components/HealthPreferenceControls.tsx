import React from 'react';
import {
  HealthCondition,
  type GlycemicMode,
  type ProteinPriority,
  type SatietyPriority,
  type SodiumSensitivity,
  type SweetBreakfastPreference,
  type UserProfile,
} from '../types';
import {
  applyConditionPlanDefaults,
  getActiveHealthConditionPlans,
} from '../services/healthConditionPlanService';

interface Props {
  profile: UserProfile;
  onProfileChange: (profile: UserProfile) => void;
}

const choiceBase =
  'rounded-full border px-4 py-2 text-xs font-bold uppercase tracking-wider transition';

const renderChoices = <T extends string>(
  value: T | undefined,
  options: readonly T[],
  onChange: (next: T) => void,
) => (
  <div className="mt-3 flex flex-wrap gap-2">
    {options.map((option) => {
      const selected = value === option;
      return (
        <button
          key={option}
          type="button"
          onClick={() => onChange(option)}
          className={`${choiceBase} ${
            selected
              ? 'border-[#1A4D2E] bg-[#1A4D2E] text-white'
              : 'border-[#1A4D2E]/10 bg-[#F8F5F2] text-[#1A4D2E]/75'
          }`}
        >
          {option}
        </button>
      );
    })}
  </div>
);

const HealthPreferenceControls: React.FC<Props> = ({ profile, onProfileChange }) => {
  const hasDiabetes = profile.conditions.includes(HealthCondition.Diabetes);
  const hasPcos = profile.conditions.includes(HealthCondition.PCOS);
  const hasHypertension = profile.conditions.includes(HealthCondition.Hypertension);
  const activePlans = getActiveHealthConditionPlans(profile);

  if (!hasDiabetes && !hasPcos && !hasHypertension) {
    return null;
  }

  const setField = <K extends keyof UserProfile>(field: K, value: UserProfile[K]) => {
    onProfileChange({
      ...profile,
      [field]: value,
    });
  };

  return (
    <div className="mt-4 rounded-2xl border border-[#1A4D2E]/10 bg-[#F8F5F2] p-4">
      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#1A4D2E]/45">
        Health fit controls
      </p>
      <p className="mt-2 text-sm text-[#1A4D2E]/60">
        These settings are optional. They only adjust how the planner ranks meals for the selected condition.
      </p>

      <div className="mt-4 space-y-3">
        {activePlans.map((plan) => (
          <div
            key={plan.condition}
            className="rounded-2xl border border-[#1A4D2E]/10 bg-white p-4"
          >
            <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#1A4D2E]/45">
                  {plan.label}
                </p>
                <h4 className="mt-2 text-sm font-black uppercase tracking-wide text-[#1A4D2E]">
                  {plan.title}
                </h4>
                <p className="mt-2 text-sm text-[#1A4D2E]/65">{plan.summary}</p>
                <ul className="mt-3 space-y-1 text-sm text-[#1A4D2E]/70">
                  {plan.planningRules.map((rule) => (
                    <li key={rule}>• {rule}</li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={() =>
                  onProfileChange(applyConditionPlanDefaults(profile, plan.condition))
                }
                className="rounded-full bg-[#1A4D2E] px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-white"
              >
                Apply defaults
              </button>
            </div>
          </div>
        ))}
      </div>

      {(hasDiabetes || hasPcos) && (
        <div className="mt-4">
          <p className="text-xs font-bold uppercase tracking-wider text-[#1A4D2E]">
            Glycemic mode
          </p>
          {renderChoices<GlycemicMode>(
            profile.glycemicMode,
            ['Balanced', 'Tighter Control'],
            (next) => setField('glycemicMode', next),
          )}
        </div>
      )}

      {hasPcos && (
        <>
          <div className="mt-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[#1A4D2E]">
              Protein priority
            </p>
            {renderChoices<ProteinPriority>(
              profile.proteinPriority,
              ['Normal', 'High'],
              (next) => setField('proteinPriority', next),
            )}
          </div>

          <div className="mt-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[#1A4D2E]">
              Satiety priority
            </p>
            {renderChoices<SatietyPriority>(
              profile.satietyPriority,
              ['Normal', 'High'],
              (next) => setField('satietyPriority', next),
            )}
          </div>
        </>
      )}

      {(hasDiabetes || hasPcos) && (
        <div className="mt-4">
          <p className="text-xs font-bold uppercase tracking-wider text-[#1A4D2E]">
            Sweet breakfasts
          </p>
          {renderChoices<SweetBreakfastPreference>(
            profile.sweetBreakfastPreference,
            ['Allow', 'Reduce'],
            (next) => setField('sweetBreakfastPreference', next),
          )}
        </div>
      )}

      {hasHypertension && (
        <div className="mt-4">
          <p className="text-xs font-bold uppercase tracking-wider text-[#1A4D2E]">
            Sodium sensitivity
          </p>
          {renderChoices<SodiumSensitivity>(
            profile.sodiumSensitivity,
            ['Normal', 'Low Sodium'],
            (next) => setField('sodiumSensitivity', next),
          )}
        </div>
      )}
    </div>
  );
};

export default HealthPreferenceControls;
