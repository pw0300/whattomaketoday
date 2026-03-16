import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Heart, X, Star, Hand } from 'lucide-react';

interface Props {
    onDismiss: () => void;
}

const SwipeTutorialOverlay: React.FC<Props> = ({ onDismiss }) => {
    return (
        <AnimatePresence>
            <motion.div
                className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-black/60 backdrop-blur-md"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={onDismiss}
            >
                {/* Animated Hand Gesture */}
                <motion.div
                    className="relative mb-12"
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ delay: 0.2, type: 'spring' }}
                >
                    {/* Hand Animation */}
                    <motion.div
                        animate={{ x: [0, 40, 0, -40, 0], opacity: [1, 0.8, 1, 0.8, 1] }}
                        transition={{ repeat: Infinity, duration: 2.5, ease: "easeInOut" }}
                    >
                        <Hand size={64} className="text-white drop-shadow-[0_0_15px_rgba(255,255,255,0.5)]" />
                    </motion.div>

                    {/* Like Hint (Right) */}
                    <motion.div
                        className="absolute -right-24 top-2 flex flex-col items-center gap-1"
                        animate={{ x: [0, 5, 0], opacity: [0.3, 1, 0.3] }}
                        transition={{ repeat: Infinity, duration: 2.5, delay: 0.5 }}
                    >
                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-green-500/20 backdrop-blur-sm border border-green-500/50 shadow-[0_0_15px_rgba(34,197,94,0.3)]">
                            <Heart size={24} className="text-green-400 fill-green-400/20" />
                        </div>
                        <span className="text-[10px] uppercase font-black tracking-widest text-green-400 drop-shadow-md">Like</span>
                    </motion.div>

                    {/* Pass Hint (Left) */}
                    <motion.div
                        className="absolute -left-24 top-2 flex flex-col items-center gap-1"
                        animate={{ x: [0, -5, 0], opacity: [0.3, 1, 0.3] }}
                        transition={{ repeat: Infinity, duration: 2.5, delay: 1.5 }}
                    >
                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/20 backdrop-blur-sm border border-rose-500/50 shadow-[0_0_15px_rgba(244,63,94,0.3)]">
                            <X size={24} className="text-rose-400" />
                        </div>
                        <span className="text-[10px] uppercase font-black tracking-widest text-rose-400 drop-shadow-md">Pass</span>
                    </motion.div>

                    {/* Staple Hint (Up) */}
                    <motion.div
                        className="absolute left-1/2 -translate-x-1/2 -top-28 flex flex-col items-center gap-1"
                        animate={{ y: [0, -5, 0], opacity: [0.3, 1, 0.3] }}
                        transition={{ repeat: Infinity, duration: 2.5, delay: 1.0 }}
                    >
                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-400/20 backdrop-blur-sm border border-amber-400/50 shadow-[0_0_15px_rgba(251,191,36,0.3)]">
                            <Star size={24} className="text-amber-400 fill-amber-400/20" />
                        </div>
                        <span className="text-[10px] uppercase font-black tracking-widest text-amber-400 drop-shadow-md">Staple</span>
                    </motion.div>
                </motion.div>

                {/* Text Guidelines */}
                <motion.div
                    className="text-center space-y-3"
                    initial={{ y: 20, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: 0.4 }}
                >
                    <h2 className="text-3xl font-black uppercase text-transparent bg-clip-text bg-gradient-to-r from-white to-white/70 tracking-tighter">
                        How it works
                    </h2>
                    <p className="text-white/60 font-medium text-sm max-w-[240px] mx-auto leading-relaxed">
                        Swipe <span className="text-green-400 font-bold">Right</span> to add.<br />
                        Swipe <span className="text-rose-400 font-bold">Left</span> to pass.<br />
                        Swipe <span className="text-amber-400 font-bold">Up</span> to staple.
                    </p>
                </motion.div>

                {/* Dismiss Button */}
                <motion.button
                    onClick={(e) => {
                        e.stopPropagation();
                        onDismiss();
                    }}
                    className="mt-16 rounded-full border border-white/20 bg-white/10 px-10 py-4 text-xs font-bold uppercase tracking-widest text-white backdrop-blur-xl transition hover:bg-white/20 active:scale-95 hover:shadow-[0_0_20px_rgba(255,255,255,0.2)]"
                    initial={{ y: 20, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: 0.6 }}
                >
                    Got it
                </motion.button>
            </motion.div>
        </AnimatePresence>
    );
};

export default SwipeTutorialOverlay;
