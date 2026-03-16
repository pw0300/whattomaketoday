import { defineString, defineSecret } from "firebase-functions/params";

export const geminiApiKey = defineSecret("GEMINI_API_KEY");
export const pineconeApiKey = defineSecret("PINECONE_API_KEY");
export const pineconeIndexName = defineString("PINECONE_INDEX_NAME", { default: "tadkasync-3072" });
export const geminiModel = defineString("GEMINI_MODEL", { default: "gemini-2.5-flash" });
export const allowAnon = defineString("ALLOW_ANON", { default: "false" });
export const allowedOrigins = defineString("ALLOWED_ORIGINS", { default: "" });
export const enforceAppCheck = defineString("ENFORCE_APP_CHECK", { default: "true" });
export const LEGAL_VERSION = "2026-02-04";
