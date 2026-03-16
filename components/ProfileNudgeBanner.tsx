import React, { useState } from 'react';
import { ArrowRight, ShieldCheck, Package, Heart, X } from 'lucide-react';
import { AppView, UserProfile } from '../types';
import { selectProfileNudge, type ProfileNudge } from '../services/profileNudgeService';

type Nudge = ProfileNudge & {
  icon: typeof ShieldCheck;
  onAction: () => void;
};

interface Props {
  view: AppView;
  userProfile: UserProfile;
  pantryCount: number;
  approvedCount: number;
  onOpenProfile: () => void;
  onOpenPantry: () => void;
  onEnableStrictMedical: () => void;
}

const ProfileNudgeBanner: React.FC<Props> = ({
  view,
  userProfile,
  pantryCount,
  approvedCount,
  onOpenProfile,
  onOpenPantry,
  onEnableStrictMedical,
}) => {
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  const picked = selectProfileNudge({
    view,
    userProfile,
    pantryCount,
    approvedCount,
  });
  const nudge: Nudge | null = picked
    ? {
        ...picked,
        icon:
          picked.key === 'pantry'
            ? Package
            : picked.key === 'favorites'
            ? Heart
            : ShieldCheck,
        onAction:
          picked.key === 'pantry'
            ? onOpenPantry
            : picked.key === 'strict_medical'
            ? onEnableStrictMedical
            : onOpenProfile,
      }
    : null;

  if (!nudge || dismissedKey === nudge.key) {
    return null;
  }

  const Icon = nudge.icon;

  return (
    <div className="mx-auto mb-3 max-w-md px-4">
      <div className="rounded-2xl border border-[#1A4D2E]/10 bg-white/90 p-4 shadow-sm backdrop-blur">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-xl bg-[#F8F5F2] p-2 text-[#1A4D2E]">
            <Icon size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#1A4D2E]/45">
              {nudge.eyebrow}
            </p>
            <h3 className="mt-1 text-sm font-black uppercase tracking-wide text-[#1A4D2E]">
              {nudge.title}
            </h3>
            <p className="mt-1 text-sm text-[#1A4D2E]/65">{nudge.body}</p>
            <button
              onClick={nudge.onAction}
              className="mt-3 inline-flex items-center gap-2 rounded-full bg-[#1A4D2E] px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-white transition hover:bg-[#143d24]"
            >
              {nudge.cta}
              <ArrowRight size={14} />
            </button>
          </div>
          <button
            onClick={() => setDismissedKey(nudge.key)}
            className="rounded-full p-1 text-[#1A4D2E]/35 transition hover:bg-[#F8F5F2] hover:text-[#1A4D2E]"
            aria-label="Dismiss nudge"
          >
            <X size={16} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProfileNudgeBanner;
