/**
 * Validate Golden Dataset Coverage
 *
 * Checks Firestore for missing category tags in the golden_dataset collection.
 * Run: npx tsx scripts/validateGoldenDataset.ts
 */

import * as dotenv from 'dotenv';
dotenv.config();

import fs from 'fs';
import path from 'path';
import { initializeApp, getApps, cert, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const PROJECT_ID = process.env.VITE_FIREBASE_PROJECT_ID;
const SERVICE_ACCOUNT_ENV = process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.FIREBASE_SERVICE_ACCOUNT;
const DEFAULT_SERVICE_ACCOUNT_PATH = path.resolve(process.cwd(), 'service-account.json');
const DATA_DIR = path.resolve(process.cwd(), 'data');
const OUTPUT_FILE = path.join(DATA_DIR, 'seed-missing.json');

const getAdminCredential = () => {
    const serviceAccountPath = SERVICE_ACCOUNT_ENV || (fs.existsSync(DEFAULT_SERVICE_ACCOUNT_PATH) ? DEFAULT_SERVICE_ACCOUNT_PATH : '');
    if (serviceAccountPath) {
        const raw = fs.readFileSync(serviceAccountPath, 'utf8');
        return cert(JSON.parse(raw));
    }
    return applicationDefault();
};

if (getApps().length === 0) {
    try {
        initializeApp({
            projectId: PROJECT_ID,
            credential: getAdminCredential()
        });
    } catch (e: any) {
        console.error("❌ Firebase Admin init failed. Provide a service account JSON via GOOGLE_APPLICATION_CREDENTIALS or place service-account.json in the repo root.");
        console.error(`   Details: ${e.message?.slice(0, 200)}`);
        process.exit(1);
    }
}

const adminDb = getFirestore();
const GOLDEN_COLLECTION = 'golden_dataset';

const DIETS = [
    'Vegetarian',
    'Vegan',
    'Non-Vegetarian',
    'Keto',
    'High Protein',
    'Gluten-Free',
    'Paleo'
];

const ALLERGEN_COMBOS = [
    [], // No allergens
    ['Gluten'],
    ['Dairy'],
    ['Nuts'],
    ['Gluten', 'Dairy'],
    ['Dairy', 'Nuts'],
    ['Eggs'],
    ['Soy'],
    ['Shellfish']
];

const CUISINES = [
    'North Indian',
    'South Indian',
    'Chinese',
    'Thai',
    'Italian',
    'Mediterranean',
    'Mexican',
    'Japanese',
    'Korean'
];

const NON_VEG_PROTEINS = ['Chicken', 'Mutton', 'Fish', 'Prawns', 'Egg'];

const buildCategoryTag = (diet: string, cuisine: string, allergens: string[], protein?: string) => {
    return `${diet}|${cuisine}${allergens.length ? '|' + allergens.join('-') : ''}${protein ? '|' + protein : ''}`;
};

const buildExpectedTags = (): string[] => {
    const tags: string[] = [];

    for (const diet of ['Vegetarian', 'Vegan', 'Keto', 'High Protein', 'Gluten-Free', 'Paleo']) {
        for (const cuisine of CUISINES) {
            const sampledAllergens = ALLERGEN_COMBOS.slice(0, 4);
            for (const allergens of sampledAllergens) {
                if (diet === 'Gluten-Free' && allergens.includes('Gluten')) continue;
                if (diet === 'Vegan' && (allergens.includes('Dairy') || allergens.includes('Eggs'))) continue;
                tags.push(buildCategoryTag(diet, cuisine, allergens));
            }
        }
    }

    for (const cuisine of CUISINES) {
        for (const protein of NON_VEG_PROTEINS) {
            const allergenCombos = ALLERGEN_COMBOS.filter(a =>
                !(protein === 'Prawns' && a.includes('Shellfish')) &&
                !(protein === 'Egg' && a.includes('Eggs'))
            ).slice(0, 3);

            for (const allergens of allergenCombos) {
                tags.push(buildCategoryTag('Non-Vegetarian', cuisine, allergens, protein));
            }
        }
    }

    return tags;
};

const runValidation = async () => {
    const expectedTags = buildExpectedTags();
    const missing: string[] = [];

    console.log(`🔎 Validating ${expectedTags.length} category tags in Firestore...`);

    let checked = 0;
    for (const tag of expectedTags) {
        const snapshot = await adminDb
            .collection(GOLDEN_COLLECTION)
            .where('category', '==', tag)
            .limit(1)
            .get();

        if (snapshot.empty) {
            missing.push(tag);
        }

        checked += 1;
        if (checked % 25 === 0) {
            console.log(`   Checked ${checked}/${expectedTags.length}...`);
        }
    }

    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(OUTPUT_FILE, JSON.stringify({ missing, count: missing.length }, null, 2));

    console.log(`\n✅ Validation complete.`);
    console.log(`   Missing categories: ${missing.length}`);
    console.log(`   Output: ${OUTPUT_FILE}`);

    if (missing.length > 0) {
        console.log(`   First 10 missing: ${missing.slice(0, 10).join(', ')}`);
    }
};

runValidation().catch((e) => {
    console.error('❌ Validation failed:', e.message || e);
    process.exit(1);
});
