import React, { useState, useEffect } from 'react';
import { UserProfile, AppConsent } from '../types';
import { motion, AnimatePresence } from 'framer-motion';
import { ChefHat, Check } from 'lucide-react';
import { trackEvent } from '../services/analyticsService';
import { LEGAL_VERSION } from '../constants';
import { pruneConditionPlanPreferences } from '../services/healthConditionPlanService';

import WelcomeStep from './onboarding/WelcomeStep';
import SafetyStep from './onboarding/SafetyStep';
import PlanningStep from './onboarding/PlanningStep';
import ConsentStep from './onboarding/ConsentStep';

interface Props {
  onComplete: (profile: UserProfile, consent: AppConsent) => void;
}

const TOTAL_STEPS = 4;

const Onboarding: React.FC<Props> = ({ onComplete }) => {
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [consent, setConsent] = useState<AppConsent>({
    aiProcessing: true,
    cloudSync: false,
    source: 'web',
  });
  const [legalAccepted, setLegalAccepted] = useState(false);

  const [profile, setProfile] = useState<UserProfile>({
    name: '',
    allergens: [],
    allergenNotes: '',
    conditions: [],
    conditionNotes: '',
    healthReportSummary: '',
    cuisines: [],
    cuisineNotes: '',
    dietaryPreference: 'Any',
    customNotes: '',
    spicePreference: 'Any',
    mustHaveIngredients: [],
    adaptiveMacros: true,
    strictMedical: false,
    glycemicMode: undefined,
    proteinPriority: undefined,
    satietyPriority: undefined,
    sodiumSensitivity: undefined,
    sweetBreakfastPreference: undefined,
    additionalNotes: '',
    dailyTargets: { protein: 0, carbs: 0, fat: 0, calories: 0 },
    isOnboarded: false,
    biometrics: {
      age: 30,
      gender: 'Female',
      weight: 70,
      height: 170,
      activityLevel: 'Moderate',
      goal: 'Maintain'
    },
    mealsPerDay: 2,
    likedDishes: []
  });

  useEffect(() => {
    if (step === 0) {
      const timer = setTimeout(() => {
        setStep(1);
      }, 2500);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [step]);

  useEffect(() => {
    if (step === 1) {
      void trackEvent('onboarding_start');
    }
    if (step > 0 && step <= TOTAL_STEPS) {
      void trackEvent('onboarding_step', { step, total_steps: TOTAL_STEPS });
    }
  }, [step]);

  useEffect(() => {
    if (profile.biometrics) {
      const { age, gender, weight, height, activityLevel, goal } = profile.biometrics;

      if (!age || !weight || !height || isNaN(age) || isNaN(weight) || isNaN(height) ||
        age < 10 || age > 120 || weight < 20 || weight > 300 || height < 100 || height > 250) {
        return;
      }

      let bmr = (10 * weight) + (6.25 * height) - (5 * age);
      bmr += gender === 'Male' ? 5 : -161;
      const multipliers: Record<string, number> = {
        'Sedentary': 1.2, 'Light': 1.375, 'Moderate': 1.55, 'Active': 1.725
      };
      let tdee = Math.round(bmr * multipliers[activityLevel]);
      if (goal === 'Lose') tdee -= 500;
      if (goal === 'Gain') tdee += 500;

      const protein = Math.round((tdee * 0.3) / 4);
      const carbs = Math.round((tdee * 0.35) / 4);
      const fat = Math.round((tdee * 0.35) / 9);

      setProfile(prev => ({
        ...prev,
        dailyTargets: { calories: tdee, protein, carbs, fat }
      }));
    }
  }, [profile.biometrics, profile.mealsPerDay]);

  const handleNext = () => {
    setDirection(1);
    setStep(prev => prev + 1);
  };

  const handleBack = () => {
    setDirection(-1);
    setStep(prev => prev - 1);
  };

  const handleFinish = () => {
    setDirection(1);
    setStep(5);
    void trackEvent('onboarding_submit');

    const defaultTargets = profile.dailyTargets?.calories
      ? profile.dailyTargets
      : { calories: 2000, protein: 100, carbs: 220, fat: 70 };
    const finalProfile = pruneConditionPlanPreferences({
      ...profile,
      cuisines: profile.cuisines.length > 0 ? profile.cuisines : ['North Indian', 'Italian'],
      dailyTargets: defaultTargets,
      isOnboarded: true
    });
    const now = Date.now();
    const finalConsent: AppConsent = {
      ...consent,
      acceptedLegalVersion: LEGAL_VERSION,
      termsAcceptedAt: now,
      privacyAcceptedAt: now,
      acceptedAt: now,
      source: 'web',
    };

    if (finalProfile.uid) {
      import('../services/preWarmService').then(({ preWarmService }) => {
        preWarmService.startPreWarming(finalProfile.uid!, finalProfile);
      }).catch(console.warn);
    }

    setTimeout(() => {
      onComplete(finalProfile, finalConsent);
    }, 2000);
  };

  const variants = {
    enter: (dir: number) => ({ x: dir > 0 ? 50 : -50, opacity: 0 }),
    center: { x: 0, opacity: 1 },
    exit: (dir: number) => ({ x: dir < 0 ? 50 : -50, opacity: 0 })
  };

  if (step === 0) {
    return (
      <div className="flex flex-col min-h-screen bg-[#F8F5F2] items-center justify-center text-[#1A4D2E] p-6 font-sans">
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          className="flex flex-col items-center gap-6"
        >
          <div className="relative">
            <ChefHat size={80} className="text-[#1A4D2E]" strokeWidth={1} />
            <motion.div
              className="absolute -top-2 -right-2 w-4 h-4 bg-[#F9C74F] rounded-full"
              animate={{ scale: [1, 1.2, 1] }}
              transition={{ repeat: Infinity, duration: 1.5 }}
            />
          </div>
          <div className="text-center">
            <motion.h1
              className="font-serif text-2xl mb-2"
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.5 }}
            >
              TadkaSync
            </motion.h1>
            <motion.p
              className="font-mono text-xs uppercase tracking-widest opacity-60"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.8 }}
            >
              Preparing your weekly kitchen planner...
            </motion.p>
          </div>
        </motion.div>
      </div>
    );
  }

  if (step === 5) {
    return (
      <div className="flex flex-col min-h-screen bg-[#1A4D2E] items-center justify-center text-[#F8F5F2] p-6 font-sans">
        <motion.div
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="flex flex-col items-center gap-6"
        >
          <div className="w-24 h-24 bg-[#F8F5F2] rounded-full flex items-center justify-center text-[#1A4D2E]">
            <Check size={48} strokeWidth={4} />
          </div>
          <div className="text-center">
            <h2 className="font-serif text-3xl mb-2">Profile ready</h2>
            <p className="font-mono text-xs uppercase tracking-widest opacity-80">Building your first weekly menu...</p>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-[#F8F5F2] items-center justify-center text-[#1A4D2E] p-6 font-sans">
      <div className="w-full max-w-xl mb-10 flex flex-col gap-2">
        <div className="flex justify-between text-xs font-mono uppercase tracking-widest opacity-60">
          <span>Progress</span>
          <span>{step} / {TOTAL_STEPS}</span>
        </div>
        <div className="h-1 w-full bg-[#1A4D2E]/10 rounded-full overflow-hidden">
          <motion.div
            className="h-full bg-[#F9C74F]"
            initial={{ width: 0 }}
            animate={{ width: `${(step / TOTAL_STEPS) * 100}%` }}
            transition={{ ease: 'circOut', duration: 0.5 }}
          />
        </div>
      </div>

      <div className="w-full max-w-xl bg-white p-8 md:p-12 rounded-[2rem] shadow-xl border border-[#1A4D2E]/5 relative overflow-hidden min-h-[500px] flex flex-col">
        <div className="absolute -top-32 -right-32 w-64 h-64 bg-[#1A4D2E]/5 rounded-full blur-3xl pointer-events-none" />

        <AnimatePresence mode="wait" custom={direction}>
          <motion.div
            key={step}
            custom={direction}
            variants={variants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.3 }}
            className="flex-1 flex flex-col"
          >
            {step === 1 && <WelcomeStep profile={profile} onProfileChange={setProfile} onNext={handleNext} />}
            {step === 2 && <SafetyStep profile={profile} onProfileChange={setProfile} onNext={handleNext} onBack={handleBack} />}
            {step === 3 && <PlanningStep profile={profile} onProfileChange={setProfile} onNext={handleNext} onBack={handleBack} />}
            {step === 4 && (
              <ConsentStep
                consent={consent}
                legalAccepted={legalAccepted}
                onConsentChange={(update) => setConsent((prev) => ({ ...prev, ...update }))}
                onLegalAcceptedChange={setLegalAccepted}
                onBack={handleBack}
                onFinish={handleFinish}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="mt-8 text-center opacity-40 font-mono text-[10px] uppercase tracking-widest">
        Pantry-aware weekly planning for Indian homes
      </div>
    </div>
  );
};

export default Onboarding;
