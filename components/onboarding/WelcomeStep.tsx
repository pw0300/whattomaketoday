import React from 'react';
import { ChefHat, ArrowRight } from 'lucide-react';
import { UserProfile } from '../../types';

interface Props {
    profile: UserProfile;
    onProfileChange: (p: UserProfile) => void;
    onNext: () => void;
}

const WelcomeStep: React.FC<Props> = ({ profile, onProfileChange, onNext }) => {
    return (
        <div className="flex flex-col h-full">
            <div className="flex-1 flex flex-col items-center justify-center text-center space-y-6">
                <div className="bg-brand-100 p-4 rounded-full mb-4">
                    <ChefHat size={48} className="text-brand-600" />
                </div>

                <h2 className="text-3xl font-display font-black text-ink">
                    Welcome to <span className="text-brand-500">TadkaSync</span>.
                </h2>

                <p className="text-ink-light max-w-sm leading-relaxed">
                    I help Indian households plan the week around pantry stock, health needs, and everyday cravings without losing variety.
                </p>

                <div className="w-full max-w-xs pt-4">
                    <label className="block text-xs font-bold uppercase tracking-widest text-ink-light mb-2">
                        What should I call you?
                    </label>
                    <input
                        type="text"
                        value={profile.name}
                        onChange={(e) => onProfileChange({ ...profile, name: e.target.value })}
                        placeholder="Enter your name..."
                        className="w-full bg-gray-50 border-2 border-gray-100 rounded-xl px-4 py-3 font-medium text-ink focus:border-brand-500 focus:bg-white transition-all outline-none text-center text-lg"
                        autoFocus
                    />
                </div>
            </div>

            <div className="pt-8">
                <button
                    onClick={onNext}
                    disabled={!profile.name || profile.name.trim().length < 2}
                    className="w-full bg-ink text-white py-4 rounded-xl font-bold uppercase tracking-widest hover:bg-black transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    Continue <ArrowRight size={16} />
                </button>
            </div>
        </div>
    );
};

export default WelcomeStep;
