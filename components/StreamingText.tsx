/**
 * StreamingText Component
 * 
 * Simulates token-by-token "AI reasoning" text display for perceived latency reduction.
 * Shows dynamic chef reasoning while AI generation is in progress.
 */
import React, { useState, useEffect, useCallback } from 'react';

interface StreamingTextProps {
    phrases?: string[];
    typingSpeed?: number;  // ms per character
    pauseBetweenPhrases?: number;  // ms pause between phrases
    className?: string;
}

const DEFAULT_CHEF_THOUGHTS = [
    "Analyzing your taste preferences...",
    "Cross-referencing dietary constraints...",
    "Checking seasonal ingredient availability...",
    "Balancing nutritional macros...",
    "Matching cuisine authenticity patterns...",
    "Filtering allergen-safe options...",
    "Scoring dishes by predicted enjoyment...",
    "Crafting personalized recommendations...",
    "Optimizing for your health goals...",
    "Curating chef-approved selections...",
];

export const StreamingText: React.FC<StreamingTextProps> = ({
    phrases = DEFAULT_CHEF_THOUGHTS,
    typingSpeed = 30,
    pauseBetweenPhrases = 800,
    className = ""
}) => {
    const [displayText, setDisplayText] = useState("");
    const [phraseIndex, setPhraseIndex] = useState(0);
    const [charIndex, setCharIndex] = useState(0);
    const [isDeleting, setIsDeleting] = useState(false);
    const [isPaused, setIsPaused] = useState(false);

    const currentPhrase = phrases[phraseIndex % phrases.length];

    useEffect(() => {
        if (isPaused) {
            const pauseTimer = setTimeout(() => {
                setIsPaused(false);
                setIsDeleting(true);
            }, pauseBetweenPhrases);
            return () => clearTimeout(pauseTimer);
        }

        const timer = setTimeout(() => {
            if (!isDeleting) {
                // Typing forward
                if (charIndex < currentPhrase.length) {
                    setDisplayText(currentPhrase.slice(0, charIndex + 1));
                    setCharIndex(charIndex + 1);
                } else {
                    // Finished typing, pause then delete
                    setIsPaused(true);
                }
            } else {
                // Deleting
                if (charIndex > 0) {
                    setDisplayText(currentPhrase.slice(0, charIndex - 1));
                    setCharIndex(charIndex - 1);
                } else {
                    // Finished deleting, move to next phrase
                    setIsDeleting(false);
                    setPhraseIndex((phraseIndex + 1) % phrases.length);
                }
            }
        }, isDeleting ? typingSpeed / 2 : typingSpeed);

        return () => clearTimeout(timer);
    }, [charIndex, isDeleting, isPaused, currentPhrase, phrases, phraseIndex, typingSpeed, pauseBetweenPhrases]);

    return (
        <span className={`font-mono ${className}`}>
            <span className="text-brand-300">&gt;_ </span>
            <span>{displayText}</span>
            <span className="animate-pulse text-brand-400">|</span>
        </span>
    );
};

export default StreamingText;
