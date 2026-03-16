import React from 'react';
import { Link } from 'react-router-dom';
import { AppConsent } from '../../types';
import { LEGAL_VERSION } from '../../constants';
import { ChevronLeft } from 'lucide-react';

interface Props {
    consent: AppConsent;
    legalAccepted: boolean;
    onConsentChange: (update: Partial<AppConsent>) => void;
    onLegalAcceptedChange: (accepted: boolean) => void;
    onBack: () => void;
    onFinish: () => void;
}

const ConsentStep: React.FC<Props> = ({
    consent,
    legalAccepted,
    onConsentChange,
    onLegalAcceptedChange,
    onBack,
    onFinish,
}) => {
    return (
        <div className="flex flex-col h-full">
            <div className="mb-6">
                <h2 className="font-serif text-3xl text-[#1A4D2E] mb-2">Privacy and consent</h2>
                <p className="text-[#1A4D2E]/60 font-sans text-sm">
                    TadkaSync works locally by default. AI processing helps personalize recommendations, and cloud sync is optional.
                </p>
            </div>

            <div className="flex-1 overflow-y-auto no-scrollbar pr-2 space-y-4">
                <div className="bg-white rounded-2xl border border-[#1A4D2E]/10 p-4">
                    <label className="flex items-start gap-3 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={consent.aiProcessing}
                            onChange={(e) => onConsentChange({ aiProcessing: e.target.checked })}
                            className="mt-1 w-4 h-4 accent-[#1A4D2E]"
                        />
                        <span className="text-sm text-[#1A4D2E]">
                            Allow AI processing of your pantry, preference, and health profile to improve meal recommendations.
                        </span>
                    </label>
                </div>

                <div className="bg-white rounded-2xl border border-[#1A4D2E]/10 p-4">
                    <label className="flex items-start gap-3 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={consent.cloudSync}
                            onChange={(e) => onConsentChange({ cloudSync: e.target.checked })}
                            className="mt-1 w-4 h-4 accent-[#1A4D2E]"
                        />
                        <span className="text-sm text-[#1A4D2E]">
                            Optional: sync your profile, recommendations, and plan across devices. You can keep using TadkaSync locally without this.
                        </span>
                    </label>
                </div>

                <div className="bg-[#F8F5F2] rounded-2xl border border-[#1A4D2E]/10 p-4 text-xs text-[#1A4D2E]/80">
                    <p className="mb-2">
                        Legal version: <span className="font-mono">{LEGAL_VERSION}</span>
                    </p>
                    <label className="flex items-start gap-3 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={legalAccepted}
                            onChange={(e) => onLegalAcceptedChange(e.target.checked)}
                            className="mt-0.5 w-4 h-4 accent-[#1A4D2E]"
                        />
                        <span>
                            I agree to the{' '}
                            <Link to="/terms" className="underline font-semibold hover:text-[#143d24]" target="_blank" rel="noreferrer">
                                Terms of Use
                            </Link>{' '}
                            and{' '}
                            <Link to="/privacy" className="underline font-semibold hover:text-[#143d24]" target="_blank" rel="noreferrer">
                                Privacy Policy
                            </Link>
                            .
                        </span>
                    </label>
                </div>
            </div>

            <div className="flex gap-4 mt-4">
                <button
                    onClick={onBack}
                    className="w-14 h-14 rounded-full border border-[#1A4D2E]/10 flex items-center justify-center text-[#1A4D2E] hover:bg-gray-50 transition-colors"
                >
                    <ChevronLeft size={24} />
                </button>
                <button
                    onClick={onFinish}
                    disabled={!legalAccepted}
                    className="flex-1 bg-[#1A4D2E] text-[#F8F5F2] h-14 rounded-full font-mono text-sm uppercase tracking-widest font-bold shadow-xl hover:bg-[#143d24] hover:shadow-2xl hover:scale-[1.01] transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                >
                    Build My Week
                </button>
            </div>
        </div>
    );
};

export default ConsentStep;
