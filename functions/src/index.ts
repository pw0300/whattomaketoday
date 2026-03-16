import * as functions from "firebase-functions/v1";
import * as admin from "firebase-admin";
import { GoogleGenerativeAI } from "@google/generative-ai";
import cors from "cors";
import { geminiApiKey, geminiModel, pineconeApiKey, pineconeIndexName, allowAnon, allowedOrigins, enforceAppCheck, LEGAL_VERSION } from "./config";

// Initialize Admin SDK FIRST (before importing scheduler modules that use it)
admin.initializeApp();

// Now safe to import modules that use admin.firestore()
import { analyzeNewIngredients } from "./scheduler/ingredientEnrichment";
import { analyzeTrends } from "./scheduler/trendAnalysis";

// CORS handler (credentials + strict allowlist)
const corsHandler = cors({
    origin: (origin, callback) => {
        if (!origin) {
            callback(null, true);
            return;
        }
        callback(null, isOriginAllowed(origin));
    },
    credentials: true
});

const withCors = (
    req: functions.https.Request,
    res: functions.Response,
    handler: () => void
) => {
    corsHandler(req, res, () => {
        if (req.method === 'OPTIONS') {
            res.status(204).end();
            return;
        }
        handler();
    });
};

// Simple in-memory rate limiter (best-effort, per instance)
const RATE_WINDOW_MS = 60 * 1000;
const RATE_LIMITS = {
    generate: 30,
    embed: 60,
    vector: 30
};
const DEFAULT_EMBEDDING_MODEL = "gemini-embedding-001";
const DEFAULT_GENERATION_MODEL = "gemini-2.5-flash";
type TaskType = "feed" | "cook" | "analyze" | "enrich";
type Complexity = "low" | "medium" | "high";
const STRICT_DIETS = new Set(["keto", "paleo", "vegan"]);
const MAX_PROMPT_LENGTH = 6000;
const MAX_QUERY_LENGTH = 500;
const MAX_TOP_K = 20;
const rateState = new Map<string, { count: number; resetAt: number }>();

const normalizeTaskType = (value: unknown): TaskType => {
    const normalized = typeof value === "string" ? value.trim().toLowerCase() : "";
    if (normalized === "cook" || normalized === "analyze" || normalized === "enrich") {
        return normalized;
    }
    return "feed";
};

const normalizeComplexity = (value: unknown): Complexity | undefined => {
    if (typeof value !== "string") return undefined;
    const normalized = value.trim().toLowerCase();
    if (normalized === "low" || normalized === "medium" || normalized === "high") {
        return normalized;
    }
    return undefined;
};

const calculateComplexity = (profile: unknown): Complexity | undefined => {
    if (!profile || typeof profile !== "object") return undefined;
    const raw = profile as { allergens?: unknown; dietaryPreference?: unknown };
    const allergens = Array.isArray(raw.allergens) ? raw.allergens : [];
    const allergenCount = allergens.length;
    const dietaryPreference = typeof raw.dietaryPreference === "string"
        ? raw.dietaryPreference.trim().toLowerCase()
        : "";
    const isStrictDiet = STRICT_DIETS.has(dietaryPreference);

    if (allergenCount >= 3 || (allergenCount >= 2 && isStrictDiet)) return "high";
    if (allergenCount >= 1 || isStrictDiet) return "medium";
    return "low";
};

const selectGenerationModel = (_taskType: TaskType, _complexity?: Complexity): string => {
    return DEFAULT_GENERATION_MODEL;
};

const parseGenerationConfig = (
    value: unknown
): { temperature?: number; maxOutputTokens?: number } => {
    if (!value || typeof value !== "object") return {};
    const raw = value as { temperature?: unknown; maxOutputTokens?: unknown };
    const parsed: { temperature?: number; maxOutputTokens?: number } = {};

    const temperature = Number(raw.temperature);
    if (Number.isFinite(temperature)) {
        parsed.temperature = Math.max(0, Math.min(2, temperature));
    }

    const maxOutputTokens = Number(raw.maxOutputTokens);
    if (Number.isFinite(maxOutputTokens)) {
        parsed.maxOutputTokens = Math.max(1, Math.min(8192, Math.floor(maxOutputTokens)));
    }

    return parsed;
};

const getClientIp = (req: functions.https.Request): string => {
    const forwarded = req.header('x-forwarded-for')?.split(',')[0]?.trim();
    return forwarded || req.ip || 'unknown';
};

const getAllowedOrigins = (): string[] => {
    const raw = allowedOrigins.value();
    if (raw) {
        return raw.split(',').map(o => o.trim()).filter(Boolean);
    }
    // Default allowlist (prod + local dev)
    return [
        'https://tadkasync.web.app',
        'https://tadkasync.firebaseapp.com',
        'https://whattoeat-91e87.web.app',
        'https://whattoeat-91e87.firebaseapp.com',
        'http://localhost:3000'
    ];
};

const isOriginAllowed = (origin?: string | null): boolean => {
    if (!origin) return false;
    const allowed = getAllowedOrigins();
    return allowed.includes(origin);
};

const checkRateLimit = (key: string, limit: number): boolean => {
    const now = Date.now();
    const entry = rateState.get(key);
    if (!entry || entry.resetAt <= now) {
        rateState.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
        return true;
    }
    if (entry.count >= limit) return false;
    entry.count += 1;
    return true;
};

const verifyAuth = async (req: functions.https.Request) => {
    const authHeader = req.header('authorization') || '';
    if (!authHeader.startsWith('Bearer ')) return null;
    const token = authHeader.slice(7).trim();
    if (!token) return null;
    try {
        return await admin.auth().verifyIdToken(token);
    } catch {
        return null;
    }
};

const verifyAppCheck = async (req: functions.https.Request): Promise<boolean> => {
    if (enforceAppCheck.value() !== 'true') return true;
    const token = req.header('x-firebase-appcheck');
    if (!token) return false;
    try {
        await admin.appCheck().verifyToken(token);
        return true;
    } catch {
        return false;
    }
};

const enforceAccess = async (
    req: functions.https.Request,
    res: functions.Response,
    limit: number
): Promise<{ uid?: string; ip: string } | null> => {
    const ip = getClientIp(req);
    const origin = req.header('origin');
    const authUser = await verifyAuth(req);

    const appCheckOk = await verifyAppCheck(req);
    if (!appCheckOk) {
        res.status(401).json({ error: 'App Check required' });
        return null;
    }

    if (!authUser) {
        if (allowAnon.value() !== 'true') {
            res.status(401).json({ error: 'Authentication required' });
            return null;
        }
        if (!isOriginAllowed(origin)) {
            res.status(403).json({ error: 'Origin not allowed' });
            return null;
        }
    }

    const rateKey = authUser ? `uid:${authUser.uid}` : `ip:${ip}|origin:${origin || 'none'}`;
    if (!checkRateLimit(rateKey, limit)) {
        res.status(429).json({ error: 'Too many requests' });
        return null;
    }

    return { uid: authUser?.uid, ip };
};

const hasRequiredLegalAcceptance = (consentData: admin.firestore.DocumentData | undefined): boolean => {
    if (!consentData) return false;
    return (
        consentData.acceptedLegalVersion === LEGAL_VERSION &&
        consentData.termsAcceptedAt != null &&
        consentData.privacyAcceptedAt != null
    );
};

const hasValidAIConsent = async (uid: string): Promise<boolean> => {
    const consentSnap = await admin.firestore().collection('user_consents').doc(uid).get();
    if (!consentSnap.exists) return false;
    const consentData = consentSnap.data();
    return Boolean(consentData?.aiProcessing) && hasRequiredLegalAcceptance(consentData);
};

export const generate = functions.runWith({ secrets: [geminiApiKey] }).https.onRequest((req, res) => {
    withCors(req, res, async () => {
        // Enforce POST
        if (req.method !== 'POST') {
            res.status(405).send('Method Not Allowed');
            return;
        }

        const access = await enforceAccess(req, res, RATE_LIMITS.generate);
        if (!access) return;
        if (!access.uid) {
            res.status(401).json({ error: "Authentication required" });
            return;
        }
        if (!(await hasValidAIConsent(access.uid))) {
            res.status(403).json({ error: "AI consent with legal acceptance is required" });
            return;
        }

        try {
            const bodySize = JSON.stringify(req.body || {}).length;
            if (bodySize > 500000) {
                res.status(413).json({ error: 'Payload too large' });
                return;
            }
            const { prompt, contents, schema, modelName, taskType, complexity, profile, config } = req.body || {};
            const hasPrompt = typeof prompt === "string" && prompt.trim().length > 0;
            const hasContents = Array.isArray(contents) && contents.length > 0;
            if (!hasPrompt && !hasContents) {
                res.status(400).json({ error: "Missing prompt or contents" });
                return;
            }
            if (hasPrompt && prompt.trim().length > MAX_PROMPT_LENGTH) {
                res.status(413).json({ error: "Prompt too long" });
                return;
            }
            if (modelName != null && typeof modelName !== "string") {
                res.status(400).json({ error: "Invalid modelName" });
                return;
            }

            const normalizedTaskType = normalizeTaskType(taskType);
            const normalizedComplexity =
                normalizeComplexity(complexity) ?? calculateComplexity(profile);
            const explicitModel =
                typeof modelName === "string" && modelName.trim().length > 0
                    ? modelName.trim()
                    : undefined;
            const routedModel = explicitModel
                || selectGenerationModel(normalizedTaskType, normalizedComplexity)
                || geminiModel.value()
                || DEFAULT_GENERATION_MODEL;
            const generationOverrides = parseGenerationConfig(config);

            // Security Check
            const apiKey = geminiApiKey.value();

            if (!apiKey) {
                console.error("Missing GEMINI_API_KEY configuration");
                res.status(500).json({ error: 'Server misconfiguration: Missing API Key' });
                return;
            }

            console.log(
                `[Generate] Routed model=${routedModel} task=${normalizedTaskType} complexity=${normalizedComplexity || "n/a"} explicit=${explicitModel ? "yes" : "no"}`
            );

            // Initialize Gemini
            const genAI = new GoogleGenerativeAI(apiKey);
            const model = genAI.getGenerativeModel({
                model: routedModel,
                generationConfig: {
                    responseMimeType: "application/json",
                    responseSchema: schema,
                    ...generationOverrides
                }
            });

            // Prepare Input
            const input = hasContents ? { contents } : prompt.trim();

            // Generate
            const result = await model.generateContent(input);
            const response = await result.response;
            let text = response.text();

            // Sanitize
            text = text.replace(/```json/g, '').replace(/```/g, '').trim();

            console.log(`[Generate] Success. Response length: ${text.length}`);
            console.log(`[Generate] Output snippet: ${text.substring(0, 100)}`);

            // Return JSON
            res.json(JSON.parse(text));

        } catch (error: any) {
            console.error("[Generate] Error:", error);
            res.status(500).json({
                error: 'Failed to generate content'
            });
        }
    });
});

export const embed = functions.runWith({ secrets: [geminiApiKey] }).https.onRequest((req, res) => {
    withCors(req, res, async () => {
        // Enforce POST
        if (req.method !== 'POST') {
            res.status(405).send('Method Not Allowed');
            return;
        }

        const access = await enforceAccess(req, res, RATE_LIMITS.embed);
        if (!access) return;
        if (!access.uid) {
            res.status(401).json({ error: "Authentication required" });
            return;
        }
        if (!(await hasValidAIConsent(access.uid))) {
            res.status(403).json({ error: "AI consent with legal acceptance is required" });
            return;
        }

        try {
            const { text, modelName } = req.body;

            if (!text || typeof text !== 'string') {
                res.status(400).json({ error: 'Missing or invalid text' });
                return;
            }
            if (text.length > 4000) {
                res.status(413).json({ error: 'Text too long' });
                return;
            }

            const apiKey = geminiApiKey.value();
            if (!apiKey) {
                console.error("Missing GEMINI_API_KEY configuration");
                res.status(500).json({ error: 'Server misconfiguration: Missing API Key' });
                return;
            }

            const genAI = new GoogleGenerativeAI(apiKey);
            const model = genAI.getGenerativeModel({ model: modelName || DEFAULT_EMBEDDING_MODEL });
            const result = await model.embedContent(text);
            const embedding = result.embedding.values;

            if (!embedding) {
                res.status(500).json({ error: 'Failed to generate embedding' });
                return;
            }

            res.json(embedding);
        } catch (error: any) {
            console.error("[Embed] Error:", error);
            res.status(500).json({ error: 'Failed to generate embedding' });
        }
    });
});


export const vectorSearch = functions.runWith({ secrets: [geminiApiKey, pineconeApiKey] }).https.onRequest((req, res) => {
    withCors(req, res, async () => {
        if (req.method !== 'POST') {
            res.status(405).send('Method Not Allowed');
            return;
        }

        const access = await enforceAccess(req, res, RATE_LIMITS.vector);
        if (!access) return;
        if (!access.uid) {
            res.status(401).json({ error: "Authentication required" });
            return;
        }
        if (!(await hasValidAIConsent(access.uid))) {
            res.status(403).json({ error: "AI consent with legal acceptance is required" });
            return;
        }

        try {
            const { query, topK = 5, namespace = 'default', filter } = req.body;
            if (typeof query !== "string" || !query.trim()) {
                res.status(400).json({ error: "Missing or invalid query" });
                return;
            }
            const normalizedQuery = query.trim();
            if (normalizedQuery.length > MAX_QUERY_LENGTH) {
                res.status(413).json({ error: "Query too long" });
                return;
            }
            const requestedTopK = Number(topK);
            if (!Number.isFinite(requestedTopK)) {
                res.status(400).json({ error: "Invalid topK" });
                return;
            }
            const safeTopK = Math.max(1, Math.min(MAX_TOP_K, Math.floor(requestedTopK)));
            const safeNamespace = typeof namespace === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(namespace)
                ? namespace
                : "default";
            const safeFilter = filter && typeof filter === "object" ? filter : undefined;

            // 1. Secrets
            const geminiKey = geminiApiKey.value();
            const pineconeKey = pineconeApiKey.value();

            if (!geminiKey || !pineconeKey) {
                console.error("Missing Keys");
                res.status(500).json({ error: 'Server Config Error: Missing Keys' });
                return;
            }

            // 2. Generate Embedding (Gemini)
            const genAI = new GoogleGenerativeAI(geminiKey);
            const model = genAI.getGenerativeModel({ model: DEFAULT_EMBEDDING_MODEL });
            const result = await model.embedContent(normalizedQuery);
            const embedding = result.embedding.values;

            if (!embedding) {
                res.status(500).json({ error: 'Failed to generate embedding' });
                return;
            }

            // 3. Query Pinecone (Node SDK)
            // Dynamic import not needed here as we are in Node env, but standard import is fine
            const { Pinecone } = require('@pinecone-database/pinecone');
            const pc = new Pinecone({ apiKey: pineconeKey });
            const index = pc.index(pineconeIndexName.value() || "tadkasync-main");

            const queryResponse = await index.namespace(safeNamespace).query({
                vector: embedding,
                topK: safeTopK,
                includeMetadata: true,
                ...(safeFilter ? { filter: safeFilter } : {})
            });

            console.log(`[VectorSearch] Query: "${normalizedQuery.substring(0, 20)}..." -> ${queryResponse.matches?.length || 0} matches`);

            res.json({ matches: queryResponse.matches || [] });

        } catch (error: any) {
            console.error("[VectorSearch] Error:", error);
            res.status(500).json({ error: "Vector search failed" });
        }
    });
});

/**
 * Scheduled Jobs
 */
export const dailyIngredientEnrichment = functions.runWith({ secrets: [geminiApiKey] }).pubsub.schedule('every 24 hours').onRun(analyzeNewIngredients);

export const weeklyTrendAnalysis = functions.pubsub.schedule('every sunday 00:00').onRun(analyzeTrends);
