import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Sparkles, X, ArrowRight } from 'lucide-react';
import { trackEvent } from '../services/analyticsService';

interface Props {
  open: boolean;
  onClose: () => void;
  onOpenPlanner: () => void;
}

const DailyListReadyPopup: React.FC<Props> = ({ open, onClose, onOpenPlanner }) => {
  useEffect(() => {
    if (open) {
      void trackEvent('daily_list_ready_view');
    }
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[90] flex items-end justify-center bg-black/40 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 220, damping: 24 }}
            className="w-full max-w-md px-5 pb-6"
          >
            <div className="relative overflow-hidden rounded-2xl border border-white/30 bg-white/70 shadow-[0_20px_60px_rgba(15,23,42,0.35)] backdrop-blur-xl">
              <div className="absolute -top-16 -right-16 h-48 w-48 rounded-full bg-brand-400/30 blur-3xl" />
              <div className="absolute -bottom-20 -left-16 h-52 w-52 rounded-full bg-amber-200/40 blur-3xl" />

              <div className="relative p-5">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/40 bg-white/80 shadow-sm">
                      <Sparkles size={20} className="text-brand-600" />
                    </div>
                    <div>
                      <p className="text-[10px] font-mono uppercase tracking-widest text-ink/50">Daily list</p>
                      <h3 className="text-xl font-black uppercase text-ink leading-none">Your Menu Is Ready</h3>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      void trackEvent('daily_list_ready_dismiss');
                      onClose();
                    }}
                    className="rounded-full border border-white/40 bg-white/60 p-2 text-ink/60 transition hover:text-ink"
                    aria-label="Dismiss"
                  >
                    <X size={16} />
                  </button>
                </div>

                <p className="mt-4 text-xs font-mono text-ink/70">
                  Open the planner to review today&apos;s meals, add cook notes, and send the WhatsApp brief.
                </p>

                <div className="mt-5 flex items-center gap-3">
                  <button
                    onClick={() => {
                      void trackEvent('daily_list_ready_open_planner');
                      onOpenPlanner();
                    }}
                    className="flex-1 rounded-xl border-2 border-ink bg-ink px-4 py-3 text-[11px] font-black uppercase text-white shadow-hard transition hover:translate-y-1 hover:shadow-none"
                  >
                    Open planner
                  </button>
                  <button
                    onClick={() => {
                      void trackEvent('daily_list_ready_later');
                      onClose();
                    }}
                    className="rounded-xl border-2 border-ink/20 bg-white/70 px-4 py-3 text-[10px] font-bold uppercase text-ink/70 transition hover:text-ink"
                  >
                    Later
                  </button>
                </div>

                <div className="mt-4 flex items-center justify-between text-[9px] font-mono uppercase tracking-widest text-ink/40">
                  <span>Next step: Today card &amp; cook brief</span>
                  <ArrowRight size={12} />
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default DailyListReadyPopup;
