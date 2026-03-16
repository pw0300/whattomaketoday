import React, { useEffect, useRef, useState } from 'react';
import { UserProfile, DayPlan } from '../types';
import { generateCookInstructions, type CookInstructionLanguage } from '../services/geminiService';
import { X, MessageCircle, Mic, Volume2, Copy, Check } from 'lucide-react';
import { trackEvent } from '../services/analyticsService';

interface Props {
    plan: DayPlan[];
    userProfile?: UserProfile;
    onClose: () => void;
    title?: string;
    contextLabel?: string;
    notePlaceholder?: string;
    primaryActionLabel?: string;
}

const FALLBACK_TITLES: Record<CookInstructionLanguage, string> = {
    Hindi: 'Aaj ka Menu:',
    English: "Today's Menu:",
    Marathi: 'Aajcha Menu:',
};

const FALLBACK_NOTE: Record<CookInstructionLanguage, string> = {
    Hindi: 'Zaroori Baat: Profile ke dietary rules follow karna.',
    English: 'Important: Follow the dietary restrictions in the profile.',
    Marathi: 'Mahatvache: Profile madhil dietary rules follow kara.',
};

const formatMealLine = (label: string, meal?: { name: string; localName?: string } | null): string | null => {
    if (!meal) return null;
    const displayName = meal.localName || meal.name;
    return `${label}: ${displayName}`;
};

const buildFallbackInstructions = (plan: DayPlan[], language: CookInstructionLanguage): string => {
    const relevantDays = plan.filter(day => day.breakfast || day.lunch || day.dinner);
    if (relevantDays.length === 0) {
        return 'Could not generate instructions. No meals are planned yet.';
    }

    const lines: string[] = [
        'Could not generate instructions. Sharing meal plan instead.',
        '',
        FALLBACK_TITLES[language],
    ];

    relevantDays.forEach(day => {
        lines.push(day.day);
        const breakfastLine = formatMealLine('Breakfast', day.breakfast);
        const lunchLine = formatMealLine('Lunch', day.lunch);
        const dinnerLine = formatMealLine('Dinner', day.dinner);
        if (breakfastLine) lines.push(breakfastLine);
        if (lunchLine) lines.push(lunchLine);
        if (dinnerLine) lines.push(dinnerLine);
        lines.push('');
    });

    lines.push(FALLBACK_NOTE[language]);
    return lines.join('\n').trim();
};

const getNoteHeading = (language: CookInstructionLanguage): string => {
    if (language === 'English') return 'Today\'s changes:';
    if (language === 'Marathi') return 'Aajche badal:';
    return 'Aaj ke changes:';
};

const formatCookNotes = (notes: string, language: CookInstructionLanguage): string => {
    const normalizedLines = notes
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

    if (normalizedLines.length === 0) {
        return '';
    }

    return `${getNoteHeading(language)}\n${normalizedLines.map((line) => `- ${line}`).join('\n')}`;
};

const DelegateModal: React.FC<Props> = ({
    plan,
    userProfile,
    onClose,
    title = 'Cook Delegate',
    contextLabel = 'Today\'s handoff',
    notePlaceholder = 'Any modifications for the cook? Example: Less oil, no onion-garlic, make extra for dinner.',
    primaryActionLabel = 'Send to Cook (WhatsApp)',
}) => {
    const [language, setLanguage] = useState<CookInstructionLanguage>('Hindi');
    const [instructions, setInstructions] = useState<string>('');
    const [cookNotes, setCookNotes] = useState('');
    const [loading, setLoading] = useState(false);
    const [copied, setCopied] = useState(false);
    const requestIdRef = useRef(0);
    const formattedNotes = formatCookNotes(cookNotes, language);
    const composedInstructions = formattedNotes
        ? `${instructions}\n\n${formattedNotes}`
        : instructions;

    useEffect(() => {
        void generateBrief(language);
        void trackEvent('delegate_language_change', { language });
    }, [language, plan, userProfile]);

    const generateBrief = async (selectedLanguage: CookInstructionLanguage) => {
        const requestId = requestIdRef.current + 1;
        requestIdRef.current = requestId;
        setLoading(true);
        try {
            const text = await generateCookInstructions(plan, userProfile, selectedLanguage);
            if (requestIdRef.current !== requestId) return;
            setInstructions(text || buildFallbackInstructions(plan, selectedLanguage));
        } catch (e) {
            if (requestIdRef.current !== requestId) return;
            console.error('DelegateModal Error:', e);
            setInstructions(buildFallbackInstructions(plan, selectedLanguage));
        } finally {
            if (requestIdRef.current !== requestId) return;
            setLoading(false);
        }
    };

    const handleSpeak = () => {
        if ('speechSynthesis' in window) {
            const utterance = new SpeechSynthesisUtterance(instructions);
            // Try to find a Hindi voice if selected
            if (language === 'Hindi') {
                const voices = window.speechSynthesis.getVoices();
                const hindiVoice = voices.find(v => v.lang.includes('hi'));
                if (hindiVoice) utterance.voice = hindiVoice;
            }
            window.speechSynthesis.speak(utterance);
        } else {
            alert("Text-to-Speech not supported in this browser.");
        }
    };

    const handleWhatsApp = () => {
        const url = `https://wa.me/?text=${encodeURIComponent(composedInstructions)}`;
        if (url.length > 2000) {
            navigator.clipboard.writeText(composedInstructions);
            alert('The brief is too long for a direct WhatsApp link. It has been copied to your clipboard.');
            void trackEvent('delegate_whatsapp_copy_fallback', { context: contextLabel.toLowerCase().replace(/\s+/g, '_') });
            return;
        }
        window.open(url, '_blank');
        void trackEvent('delegate_whatsapp_send', {
            context: contextLabel.toLowerCase().replace(/\s+/g, '_'),
            has_custom_notes: cookNotes.trim().length > 0 ? 1 : 0,
        });
    };

    const handleCopy = () => {
        navigator.clipboard.writeText(composedInstructions);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
        void trackEvent('delegate_copy');
    };

    return (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="bg-paper w-full max-w-md rounded-2xl shadow-2xl border-2 border-ink overflow-hidden flex flex-col max-h-[90vh]">

                {/* Header */}
                <div className="bg-ink text-white p-4 flex justify-between items-center shrink-0">
                    <div className="flex items-center gap-2">
                        <Mic size={20} className="text-brand-300" />
                        <div>
                            <h2 className="font-black uppercase tracking-wide text-lg">{title}</h2>
                            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/60">{contextLabel}</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="hover:bg-white/20 p-1 rounded-full text-white/70 hover:text-white transition">
                        <X size={24} />
                    </button>
                </div>

                {/* Controls */}
                <div className="p-4 border-b border-gray-200 bg-gray-50 flex gap-2 shrink-0">
                    {(['Hindi', 'English', 'Marathi'] as CookInstructionLanguage[]).map(lang => (
                        <button
                            key={lang}
                            onClick={() => setLanguage(lang)}
                            className={`flex-1 py-2 text-xs font-bold uppercase rounded-lg border-2 transition-all ${language === lang
                                ? 'bg-brand-500 text-white border-brand-600 shadow-sm'
                                : 'bg-white text-gray-500 border-gray-200 hover:border-brand-200'
                                }`}
                        >
                            {lang}
                        </button>
                    ))}
                </div>

                {/* Content Area */}
                <div className="p-6 flex-1 overflow-y-auto min-h-0 bg-white">
                    <div className="mb-5 rounded-2xl border border-gray-200 bg-gray-50 p-4">
                        <label className="mb-2 block font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-gray-500">
                            Optional cook note
                        </label>
                        <textarea
                            value={cookNotes}
                            onChange={(event) => setCookNotes(event.target.value)}
                            rows={3}
                            placeholder={notePlaceholder}
                            className="w-full resize-none rounded-xl border border-gray-200 bg-white px-3 py-3 text-sm text-gray-700 outline-none transition focus:border-brand-300 focus:ring-2 focus:ring-brand-100"
                        />
                    </div>

                    {loading ? (
                        <div className="flex flex-col items-center justify-center h-full space-y-4 text-gray-400">
                            <div className="w-8 h-8 border-4 border-brand-500 border-t-transparent rounded-full animate-spin"></div>
                            <p className="font-mono text-xs uppercase animate-pulse">Translating to {language}...</p>
                        </div>
                    ) : (
                        <div className="prose prose-sm max-w-none">
                            <div className="whitespace-pre-wrap font-sans text-gray-700 leading-relaxed text-sm">
                                {composedInstructions}
                            </div>
                        </div>
                    )}
                </div>

                {/* Action Bar */}
                <div className="p-4 bg-gray-50 border-t border-gray-200 shrink-0 space-y-3">

                    {/* Secondary Actions */}
                    <div className="flex gap-3">
                        <button
                            onClick={handleSpeak}
                            disabled={loading || !instructions}
                            className="flex-1 bg-white border border-gray-300 text-gray-600 py-2.5 text-xs font-bold uppercase rounded-lg flex items-center justify-center gap-2 hover:bg-gray-50 transition"
                        >
                            <Volume2 size={16} />
                            Read Aloud
                        </button>

                        <button
                            onClick={handleCopy}
                            disabled={loading || !instructions}
                            className="flex-1 bg-white border border-gray-300 text-gray-600 py-2.5 text-xs font-bold uppercase rounded-lg flex items-center justify-center gap-2 hover:bg-gray-50 transition"
                        >
                            {copied ? <Check size={16} className="text-green-500" /> : <Copy size={16} />}
                            {copied ? "Copied" : "Copy"}
                        </button>
                    </div>

                    {/* Primary Action */}
                    <button
                        onClick={handleWhatsApp}
                        disabled={loading || !instructions}
                        className="w-full bg-[#25D366] text-white py-3.5 font-bold uppercase rounded-xl flex items-center justify-center gap-2 hover:brightness-105 transition shadow-hard-sm active:shadow-none active:translate-y-0.5 border-2 border-[#128C7E]"
                    >
                        <MessageCircle size={22} fill="currentColor" />
                        {primaryActionLabel}
                    </button>
                </div>

            </div>
        </div>
    );
};

export default DelegateModal;
