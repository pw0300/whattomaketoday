import { test, expect, type Page } from '@playwright/test';

const getDockButton = (page: Page, title: string) =>
    page.locator(`button[title="${title}"]`);

test.describe('Critical Business Flows', () => {
    test.beforeEach(async ({ page }) => {
        page.on('console', (msg) => console.log(`[Browser Console] ${msg.type()}: ${msg.text()}`));
        page.on('pageerror', (err) => console.log(`[Browser PageError]: ${err.stack || err.message}`));

        await page.route('**/api/generate', async (route) => {
            const request = route.request();
            const postData = JSON.parse(request.postData() || '{}');
            console.log('[Mock Debug] postData keys:', Object.keys(postData));
            if (postData.schema) {
                console.log('[Mock Debug] schema props:', JSON.stringify(postData.schema.properties));
            }

            if (postData.schema && postData.schema.properties && postData.schema.properties.name) {
                console.log('[Mock] Serving Dish Generation');
                await route.fulfill({
                    status: 200,
                    contentType: 'application/json',
                    body: JSON.stringify({
                        name: `Mocked Butter Chicken ${Math.floor(Math.random() * 1000)}`,
                        localName: 'Makhani Chicken',
                        description: 'A rich and creamy tomato-based curry.',
                        cuisine: 'Indian',
                        type: 'Dinner',
                        tags: ['Curry', 'Rich'],
                        healthTags: ['High Protein'],
                        macros: { calories: 450, protein: 25, carbs: 15, fat: 30 },
                        flavorProfile: 'Savory',
                        textureProfile: 'Creamy',
                        glycemicIndex: 'Medium',
                    }),
                });
                return;
            }

            const schemaStr = JSON.stringify(postData.schema || {});
            if (schemaStr.includes('whatsapp_message')) {
                console.log('[Mock] Serving Cook Instructions');
                await route.fulfill({
                    status: 200,
                    contentType: 'application/json',
                    body: JSON.stringify({
                        reasoning: 'Mocked logic',
                        whatsapp_message:
                            "Mocked cook brief: Prepare today's meals, keep oil low, and follow household notes.",
                    }),
                });
                return;
            }

            if (!postData.schema) {
                console.log('[Mock] Serving Generic Text Generation');
                await route.fulfill({
                    status: 200,
                    contentType: 'application/json',
                    body: JSON.stringify('Generic Mock Response'),
                });
                return;
            }

            console.log('[Mock] No match found, continuing...');
            await route.continue();
        });

        await page.route('**/vectorSearch', async (route) => {
            console.log('[Mock] Serving RAG Vector Search Hit');
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    matches: [
                        {
                            score: 0.95,
                            metadata: {
                                name: 'RAG Butter Chicken',
                                description: 'Cached dish',
                                cuisine: 'Indian',
                                type: 'Dinner',
                                tags: ['Curry'],
                                healthTags: [],
                                macros: { calories: 500 },
                            },
                        },
                    ],
                }),
            });
        });

        await page.goto('/app');
        await page.evaluate(() => {
            localStorage.clear();

            const profile = {
                uid: 'test-flow-user',
                name: 'Flow Tester',
                allergens: [],
                conditions: [],
                cuisines: ['Indian'],
                dietaryPreference: 'Non-Vegetarian',
                mealsPerDay: 2,
                spicePreference: 'Medium',
                likedDishes: [],
                dislikedDishes: [],
                mustHaveIngredients: [],
                strictMedical: false,
                dailyTargets: { protein: 50, calories: 2000 },
                isOnboarded: true,
            };

            const consent = {
                aiProcessing: true,
                cloudSync: false,
                source: 'web',
                acceptedLegalVersion: '2026-02-04',
                termsAcceptedAt: Date.now(),
                privacyAcceptedAt: Date.now(),
            };

            const approvedDishes = [
                {
                    id: '1',
                    name: 'Paneer Bhurji',
                    localName: 'Paneer Bhurji',
                    description: 'Scrambled paneer with tomatoes, onion, and mild spices.',
                    cuisine: 'North Indian',
                    type: 'Lunch',
                    primaryIngredient: 'Paneer',
                    tags: ['Vegetarian', 'High Protein'],
                    healthTags: ['High Protein'],
                    macros: { calories: 320, protein: 19, carbs: 10, fat: 21 },
                    ingredients: [
                        { name: 'Paneer', quantity: '200g', category: 'Dairy' },
                        { name: 'Tomato', quantity: '2', category: 'Produce' },
                        { name: 'Onion', quantity: '1', category: 'Produce' },
                    ],
                },
                {
                    id: '2',
                    name: 'Chana Masala',
                    localName: 'Chole',
                    description: 'Chickpeas simmered in a spiced tomato gravy.',
                    cuisine: 'North Indian',
                    type: 'Lunch',
                    primaryIngredient: 'Chickpeas',
                    tags: ['Vegetarian', 'Fiber Rich'],
                    healthTags: ['Low GI'],
                    macros: { calories: 340, protein: 15, carbs: 42, fat: 10 },
                    ingredients: [
                        { name: 'Chickpeas', quantity: '2 cups', category: 'Protein' },
                        { name: 'Tomato', quantity: '2', category: 'Produce' },
                    ],
                },
                {
                    id: '3',
                    name: 'Dal Tadka',
                    localName: 'Tadka Dal',
                    description: 'Yellow lentils finished with cumin, garlic, and chilli tempering.',
                    cuisine: 'Indian',
                    type: 'Dinner',
                    primaryIngredient: 'Lentils',
                    tags: ['Vegetarian', 'Comfort'],
                    healthTags: ['Fiber Rich'],
                    macros: { calories: 280, protein: 14, carbs: 30, fat: 10 },
                    ingredients: [
                        { name: 'Toor Dal', quantity: '1 cup', category: 'Pantry' },
                        { name: 'Garlic', quantity: '4 cloves', category: 'Produce' },
                    ],
                },
                {
                    id: '4',
                    name: 'Jeera Rice',
                    localName: 'Jeera Chawal',
                    description: 'Steamed basmati rice tempered with cumin.',
                    cuisine: 'Indian',
                    type: 'Dinner',
                    primaryIngredient: 'Rice',
                    tags: ['Vegetarian', 'Comfort'],
                    healthTags: [],
                    macros: { calories: 260, protein: 5, carbs: 48, fat: 4 },
                    ingredients: [
                        { name: 'Rice', quantity: '1 cup', category: 'Pantry' },
                        { name: 'Cumin', quantity: '1 tsp', category: 'Spices' },
                    ],
                },
                {
                    id: '5',
                    name: 'Vegetable Pulao',
                    localName: 'Veg Pulao',
                    description: 'One-pot basmati rice with vegetables and whole spices.',
                    cuisine: 'Indian',
                    type: 'Lunch',
                    primaryIngredient: 'Rice',
                    tags: ['Vegetarian'],
                    healthTags: [],
                    macros: { calories: 360, protein: 8, carbs: 52, fat: 11 },
                    ingredients: [
                        { name: 'Rice', quantity: '1 cup', category: 'Pantry' },
                        { name: 'Mixed Vegetables', quantity: '2 cups', category: 'Produce' },
                    ],
                },
                {
                    id: 'd1',
                    name: 'Paneer Tikka',
                    localName: 'Paneer Tikka',
                    description: 'Charred paneer cubes with peppers and yogurt marinade.',
                    type: 'Lunch',
                    cuisine: 'North Indian',
                    primaryIngredient: 'Paneer',
                    tags: ['Vegetarian', 'High Protein'],
                    healthTags: ['High Protein'],
                    macros: { calories: 300, protein: 15 },
                    ingredients: [{ name: 'Paneer', quantity: '200g', category: 'Dairy' }],
                },
                {
                    id: 'd2',
                    name: 'Chicken Curry',
                    localName: 'Chicken Curry',
                    description: 'Home-style chicken curry with onion tomato gravy.',
                    type: 'Dinner',
                    cuisine: 'North Indian',
                    primaryIngredient: 'Chicken',
                    tags: ['Non-Veg', 'High Protein'],
                    healthTags: ['High Protein'],
                    macros: { calories: 500, protein: 30 },
                    ingredients: [{ name: 'Chicken', quantity: '300g', category: 'Protein' }],
                },
            ];

            const state = {
                state: {
                    userProfile: profile,
                    approvedDishes,
                    availableDishes: [],
                    weeklyPlan: [],
                    pantryStock: [],
                    consent,
                },
                version: 0,
            };

            localStorage.setItem('tadkaSync_profile', JSON.stringify(state));
            localStorage.setItem('tadkaSync_consent', JSON.stringify(consent));
            localStorage.setItem('intro_seen', 'true');
            localStorage.setItem('hasSeenSwipeTutorial', 'true');
        });
        await page.reload();
        await page.waitForLoadState('domcontentloaded');
        await expect(page.getByRole('heading', { name: /Weekly Plan/i })).toBeVisible({ timeout: 10000 });
    });

    test('should generate and display new dishes', async ({ page }) => {
        await page.goto('/app');
        await getDockButton(page, 'Discover').click();

        const generateBtn = page.getByRole('button', { name: /Generate More/i });
        await expect(generateBtn).toBeVisible({ timeout: 10000 });

        const generationRequest = Promise.race([
            page.waitForRequest('**/vectorSearch', { timeout: 15000 }).then(() => 'vectorSearch'),
            page.waitForRequest('**/api/generate', { timeout: 15000 }).then(() => 'apiGenerate'),
        ]);

        await generateBtn.click();
        const endpointHit = await generationRequest;
        expect(['vectorSearch', 'apiGenerate']).toContain(endpointHit);
    });

    test('should generate a weekly plan (Magic Fill)', async ({ page }) => {
        await expect(page.getByRole('heading', { name: /Weekly Plan/i })).toBeVisible();

        const magicBtn = page.getByRole('button', { name: /Kitchen Autopilot/i });
        await expect(magicBtn).toBeVisible();
        await magicBtn.click();

        await expect(page.getByText(/Seeded Dish|Paneer Tikka|Chicken Curry/i).first()).toBeVisible({
            timeout: 10000,
        });
        await expect(page.getByText('Clear Plan')).toBeVisible();
    });

    test('should allow sharing plan via WhatsApp flow', async ({ page }) => {
        await page.evaluate(() => {
            const plan = [
                {
                    day: 'Monday',
                    breakfast: null,
                    lunch: { id: 'd1', name: 'Paneer Tikka', localName: 'Paneer Tikka', ingredients: [] },
                    dinner: { id: 'd2', name: 'Chicken Curry', localName: 'Chicken Curry', ingredients: [] },
                    isLocked: false,
                },
            ];
            // @ts-ignore
            const current = JSON.parse(localStorage.getItem('tadkaSync_profile'));
            current.state.weeklyPlan = plan;
            localStorage.setItem('tadkaSync_profile', JSON.stringify(current));
            localStorage.setItem('tadkaSync_weeklyPlan', JSON.stringify(plan));
        });
        await page.reload();

        await expect(page.getByRole('heading', { name: /Weekly Plan/i })).toBeVisible();
        await page.getByRole('button', { name: /Weekly Brief/i }).click();
        await expect(page.getByText('Weekly Cook Brief')).toBeVisible();

        await page.evaluate(() => {
            window.open = (url) => {
                // @ts-ignore
                window.lastOpenUrl = url;
                return null;
            };
        });

        await page.getByRole('button', { name: 'Send Weekly Brief' }).click();
        await page.waitForTimeout(1000);

        const lastUrl = await page.evaluate(() => {
            // @ts-ignore
            return window.lastOpenUrl;
        });
        console.log('Opened URL:', lastUrl);

        expect(lastUrl).toContain('wa.me');
        expect(lastUrl).toContain('Mocked%20cook%20brief');
    });

    test('should add items to grocery list', async ({ page }) => {
        await page.evaluate(() => {
            const plan = [
                {
                    day: 'Monday',
                    breakfast: null,
                    lunch: {
                        id: 'd1',
                        name: 'Paneer Tikka',
                        ingredients: [{ name: 'Paneer', quantity: '200g', category: 'Dairy' }],
                    },
                    dinner: null,
                    isLocked: false,
                },
            ];
            // @ts-ignore
            const current = JSON.parse(localStorage.getItem('tadkaSync_profile'));
            current.state.weeklyPlan = plan;
            localStorage.setItem('tadkaSync_profile', JSON.stringify(current));
            localStorage.setItem('tadkaSync_weeklyPlan', JSON.stringify(plan));
        });
        await page.reload();

        await getDockButton(page, 'Shop').click();
        await expect(page.getByText('Paneer', { exact: true })).toBeVisible();

        const customInput = page.getByPlaceholder(/Add household items/i);
        await customInput.fill('Dish Soap');
        await customInput.press('Enter');
        await expect(page.getByText('Dish Soap')).toBeVisible();
    });
});
