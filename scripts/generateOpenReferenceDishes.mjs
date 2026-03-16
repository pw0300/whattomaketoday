import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { Pinecone } from '@pinecone-database/pinecone';
import spec from '../data/openReferenceDishSpec.mjs';
import curatedDishes from '../data/curatedReferenceDishes.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const sourceDir = path.resolve(rootDir, '.tmp_open_recipes', 'index');
const outputPath = path.resolve(rootDir, 'data', 'openReferenceDishes.generated.mjs');
const recommendationProfilePath = path.resolve(
  rootDir,
  'tadkasync',
  'assets',
  'recommendation',
  'recommendation_profile.json',
);

dotenv.config({ path: path.resolve(rootDir, '.env') });

const TARGET_RECORD_COUNT = Number.parseInt(process.env.OPEN_REFERENCE_TARGET_COUNT || '220', 10);
const pineconeApiKey = process.env.PINECONE_API_KEY || process.env.VITE_PINECONE_API_KEY || '';
const pineconeIndexName = process.env.PINECONE_INDEX_NAME || process.env.VITE_PINECONE_INDEX_NAME || 'tadkasync-main';

const FRACTION_CHARS = '¼½¾⅓⅔⅛⅜⅝⅞';
const UNIT_TOKENS = new Set([
  'cup', 'cups', 'tablespoon', 'tablespoons', 'tbsp', 'teaspoon', 'teaspoons', 'tsp',
  'ounce', 'ounces', 'oz', 'pound', 'pounds', 'lb', 'lbs', 'gram', 'grams', 'g', 'kg',
  'kilogram', 'kilograms', 'ml', 'l', 'liter', 'liters', 'pinch', 'pinches', 'clove',
  'cloves', 'can', 'cans', 'package', 'packages', 'slice', 'slices', 'sprig', 'sprigs',
  'piece', 'pieces', 'bunch', 'bunches', 'head', 'heads', 'inch', 'inches',
]);
const NUMBER_WORDS = new Set(['a', 'an', 'one', 'two', 'three', 'four', 'five', 'six', 'seven']);
const NON_FOOD_INGREDIENTS = ['cheesecloth', 'toothpick', 'toothpicks', 'string', 'skewer', 'skewers'];
const TITLE_NOISE_PREFIXES = [
  /^(\d+\s*[-/]\s*)+\d*\s*/i,
  /^(?:easy|quick|simple|authentic|classic|best|ultimate|homemade|traditional|favorite|favourite|perfect|delicious|healthy|weeknight|hearty)\s+/i,
  /^chef\s+[a-z]+['’]s\s+/i,
  /^(?:grandma|grandma's|grandmas|mom|mom's|moms|mama|mama's|aunt|uncle|nana|nonna|bubba|cindy|colleen|steve|dads?|dad's|papa|papa's)\s+/i,
];
const TITLE_NOISE_SUFFIXES = [
  /\s+\b(?:i|ii|iii|iv|v|vi|vii|viii|ix|x)\b$/i,
  /\s+\b(?:recipe|recipes|style|edition)\b$/i,
];
const TITLE_NORMALIZATION_PATTERNS = [
  { pattern: /\s*\((moussaka|paella|jambalaya|gumbo|shakshuka|ratatouille)\)\s*$/i, replace: ' $1' },
  { pattern: /\bfiesta-?ready\b/gi, replace: '' },
  { pattern: /\bfeed your krewe\b/gi, replace: '' },
  { pattern: /\bpre-?game\b/gi, replace: '' },
  { pattern: /\bmardi gras\b/gi, replace: '' },
  { pattern: /\bone dish\b/gi, replace: '' },
  { pattern: /\b(?:back-burner|birthday party|slightly healthier|college|at home|day after thanksgiving|colossal american|bountiful garden|basic|brunch|good new orleans|good|wonder)\b/gi, replace: '' },
  { pattern: /\ba la [a-z]+\b/gi, replace: '' },
  { pattern: /\b(?:weeknight|game day|copycat|dump and bake)\b/gi, replace: '' },
  { pattern: /^[^a-z0-9]+/i, replace: '' },
  { pattern: /^(?:and|or)\s+/i, replace: '' },
];
const TITLE_HARD_REJECT_PATTERNS = [
  /\bbuff-a\b/i,
  /\bfeed your\b/i,
  /\bpre-?game\b/i,
  /\bfiesta-?ready\b/i,
  /\benchanted\b/i,
  /[®™]/,
  /\b(?:crystal symphony|land o'?lakes|mission|saute express|top ramen|meatatarian|eastern market)\b/i,
  /\//,
  /["“”]/,
  /\bhash browns?\b/i,
  /\bscrambled eggs?\b/i,
  /\bwedge\b/i,
  /\bfrittata\b/i,
];
const GENERIC_TITLE_PATTERNS = [
  /\b(recipe|recipes|ideas|collection|series|variety|flavors?|explosion)\b/i,
  /\b(sauce|marinade|seasoning|rub|broth|stock|dressing|syrup|glaze|frosting|icing|jam|jelly|preserve|pickle)\b/i,
];
const EXCLUDED_TITLE_PATTERNS = [
  /\b(cake|cookie|brownie|cupcake|muffin|pie|tart|fudge|pudding|custard|cheesecake|cobbler|sorbet|ice cream|gelato|trifle)\b/i,
  /\b(smoothie|shake|latte|coffee|tea|chai|lemonade|juice|cocktail|mocktail|sangria|margarita|martini)\b/i,
  /\b(frosting|icing|glaze|syrup|jam|jelly|sauce|marinade|rub|seasoning|chutney|pickles?|dip|spread)\b/i,
  /\b(salad|sandwich|slaw|coleslaw|burgers?|pizza|wrap|bread|rolls?|buns?|toast)\b/i,
  /\b(blend|garnish|plate|dessert|microwave|mock)\b/i,
];
const MAIN_DISH_KEYWORDS = [
  'curry', 'biryani', 'masala', 'korma', 'vindaloo', 'paneer', 'bharta', 'rajma', 'chole',
  'saag', 'upma', 'poha', 'dosa', 'pulao', 'khichdi', 'ramen', 'pho', 'paella',
  'stir fry', 'bibimbap', 'falafel', 'ratatouille', 'gazpacho', 'jambalaya',
  'shakshuka', 'moussaka', 'stew', 'lasagna', 'enchilada', 'taco', 'casserole',
  'risotto', 'pilaf', 'fried rice', 'dumpling', 'gumbo', 'adobo',
];
const BREAKFAST_KEYWORDS = ['breakfast', 'poha', 'upma', 'dosa', 'idli', 'pongal', 'omelet', 'omelette', 'shakshuka', 'hash', 'porridge', 'oats', 'toast'];
const SNACK_KEYWORDS = ['snack', 'falafel', 'pakora', 'dhokla', 'fritter', 'cutlet', 'samosa', 'fries', 'chaat', 'appetizer'];
const LUNCH_KEYWORDS = ['salad', 'soup', 'bowl', 'gazpacho', 'pho'];
const DINNER_KEYWORDS = ['curry', 'biryani', 'korma', 'vindaloo', 'paella', 'jambalaya', 'moussaka', 'lasagna', 'pasta', 'stew', 'bibimbap'];
const SPICE_KEYWORDS = [
  'cumin', 'coriander', 'turmeric', 'garam masala', 'paprika', 'cayenne', 'pepper',
  'mustard seeds', 'fenugreek', 'asafoetida', 'curry powder', 'curry leaves', 'cloves',
  'cardamom', 'cinnamon', 'bay leaf', 'star anise', 'chili', 'chilli', 'saffron',
];
const PROTEIN_KEYWORDS = [
  'chicken', 'beef', 'lamb', 'mutton', 'pork', 'fish', 'shrimp', 'prawn', 'egg',
  'paneer', 'tofu', 'chickpea', 'garbanzo', 'lentil', 'dal', 'kidney bean',
  'kidney beans', 'black bean', 'black beans', 'seafood', 'rabbit', 'turkey',
];
const PRIMARY_INGREDIENT_HINTS = [
  'paneer', 'chicken', 'beef', 'lamb', 'mutton', 'pork', 'fish', 'shrimp', 'prawn',
  'seafood', 'tofu', 'chickpeas', 'chickpea', 'kidney beans', 'kidney bean', 'lentils',
  'lentil', 'eggplant', 'okra', 'spinach', 'potato', 'cauliflower', 'rice', 'rice noodles', 'noodles',
  'pasta', 'egg', 'tomato', 'mixed vegetables', 'mushroom',
];
const FAMILY_PRIMARY_OVERRIDES = [
  { pattern: /\brisotto\b/i, primary: 'Rice' },
  { pattern: /\bjambalaya\b/i, primary: 'Rice' },
  { pattern: /\bpaella\b/i, primary: 'Rice' },
  { pattern: /\bbibimbap\b/i, primary: 'Rice' },
  { pattern: /\bpho\b/i, primary: 'Rice Noodles' },
  { pattern: /\bramen\b/i, primary: 'Noodles' },
  { pattern: /\bfalafel\b/i, primary: 'Chickpeas' },
  { pattern: /\bratatouille\b/i, primary: 'Eggplant' },
  { pattern: /\bgazpacho\b/i, primary: 'Tomato' },
  { pattern: /\bshakshuka\b/i, primary: 'Eggs' },
  { pattern: /\benchilad/i, primary: 'Mixed Filling' },
];
const DAIRY_KEYWORDS = ['milk', 'cream', 'butter', 'ghee', 'paneer', 'yogurt', 'curd', 'cheese', 'feta'];
const GLUTEN_KEYWORDS = ['flour', 'bread', 'pita', 'wheat', 'semolina', 'sooji', 'rava', 'breadcrumbs', 'pasta'];
const NUT_KEYWORDS = ['peanut', 'peanuts', 'cashew', 'cashews', 'almond', 'almonds', 'pistachio', 'pistachios'];
const SHELLFISH_KEYWORDS = ['shrimp', 'prawn', 'prawns', 'crab', 'lobster'];
const SOY_KEYWORDS = ['soy', 'tofu', 'soy sauce', 'edamame'];
const TRUSTED_SOURCES = ['allrecipes.com', 'www.epicurious.com', 'foodandwine.com', 'bonappetit.com', 'simplyrecipes.com'];
const GENERIC_DESCRIPTOR_TOKENS = new Set([
  'all', 'natural', 'basic', 'easy', 'quick', 'simple', 'authentic', 'classic', 'best', 'ultimate',
  'favorite', 'favourite', 'homemade', 'traditional', 'healthy', 'weeknight', 'creamy', 'cheesy',
  'spicy', 'hot', 'cold', 'ready', 'different', 'mock', 'microwave', 'garnish', 'plate', 'style',
]);
const FAMILY_TITLE_TOKENS = new Set([
  'ramen', 'noodle', 'noodles', 'risotto', 'enchilada', 'enchiladas', 'jambalaya', 'paella', 'pho',
  'falafel', 'gumbo', 'biryani', 'curry', 'masala', 'korma', 'vindaloo', 'shakshuka', 'ratatouille',
  'moussaka', 'bibimbap', 'fried', 'rice', 'stir', 'fry', 'stew', 'casserole', 'soup', 'bowl',
]);
const DISH_FAMILY_RULES = [
  { family: 'paneer', pattern: /\bpaneer\b/i, maxCount: 10 },
  { family: 'masala', pattern: /\bmasala\b/i, maxCount: 18 },
  { family: 'curry', pattern: /\bcurry\b/i, maxCount: 22 },
  { family: 'korma', pattern: /\bkorma\b/i, maxCount: 8 },
  { family: 'vindaloo', pattern: /\bvindaloo\b/i, maxCount: 5 },
  { family: 'biryani', pattern: /\bbiryani\b/i, maxCount: 6 },
  { family: 'risotto', pattern: /\brisotto\b/i, maxCount: 8 },
  { family: 'enchilada', pattern: /\benchilad/i, maxCount: 8 },
  { family: 'ramen', pattern: /\bramen\b/i, maxCount: 5 },
  { family: 'pho', pattern: /\bpho\b/i, maxCount: 4 },
  { family: 'paella', pattern: /\bpaella\b/i, maxCount: 6 },
  { family: 'jambalaya', pattern: /\bjambalaya\b/i, maxCount: 5 },
  { family: 'gumbo', pattern: /\bgumbo\b/i, maxCount: 5 },
  { family: 'falafel', pattern: /\bfalafel\b/i, maxCount: 5 },
  { family: 'shakshuka', pattern: /\bshakshuka\b/i, maxCount: 4 },
  { family: 'ratatouille', pattern: /\bratatouille\b/i, maxCount: 4 },
  { family: 'moussaka', pattern: /\bmoussaka\b/i, maxCount: 4 },
  { family: 'bibimbap', pattern: /\bbibimbap\b/i, maxCount: 4 },
  { family: 'fried-rice', pattern: /\bfried rice\b/i, maxCount: 8 },
  { family: 'dosa', pattern: /\bdosa\b/i, maxCount: 4 },
  { family: 'upma', pattern: /\bupma\b/i, maxCount: 4 },
  { family: 'rasam', pattern: /\brasam\b/i, maxCount: 4 },
  { family: 'stew', pattern: /\bstew\b/i, maxCount: 10 },
];
const PRIMARY_INGREDIENT_SKIP_PATTERNS = [
  /\bbroth\b/, /\bstock\b/, /\bbutter\b/, /\bsugar\b/, /\bvinegar\b/, /\bmayonnaise\b/, /\bmayo\b/,
  /\boil\b/, /\bsauce\b/, /\bdressing\b/, /\bmix\b/, /\bpaste\b/, /\bbread\b/, /\bpickles?\b/,
  /\bloaf\b/, /\bwater\b/, /\bsalt\b/, /\bpie filling\b/, /\bcream of\b/, /\bflour\b/, /\bwine\b/, /\bmilk\b/, /\bbouillon\b/, /\bpowder\b/,
  /\bonions?\b/, /\bgreen onions?\b/, /\bginger\b/, /\bcoconut cream\b/,
];
const PRIMARY_INGREDIENT_CLEANUP_PATTERNS = [
  /\b(?:boneless|skinless|skin-on|peeled|fresh|dried|minced|chopped|sliced|cubed|grated|ground|drained|rinsed|cooked|uncooked|frozen|thawed|seeded|deveined|large|medium|small|lean|low-sodium|low sodium|extra-virgin|plain|whole|whole-milk|kosher|piece|pieces)\b/gi,
  /\b(?:breast halves|breast half|breasts)\b/gi,
  /\b(?:clove|cloves)\b/gi,
  /\b(?:to taste)\b/gi,
  /\s{2,}/g,
];
const PRIMARY_INGREDIENT_NORMALIZATION_RULES = [
  { pattern: /\bchicken\b/i, value: 'Chicken' },
  { pattern: /\bbeef\b/i, value: 'Beef' },
  { pattern: /\blamb\b|\bmutton\b/i, value: 'Lamb' },
  { pattern: /\bpork\b/i, value: 'Pork' },
  { pattern: /\bfish\b/i, value: 'Fish' },
  { pattern: /\bshrimp\b|\bprawn\b/i, value: 'Shrimp' },
  { pattern: /\bseafood\b/i, value: 'Seafood' },
  { pattern: /\bthighs?\b/i, value: 'Chicken' },
  { pattern: /\bchickpeas?\b|\bgarbanzo\b/i, value: 'Chickpeas' },
  { pattern: /\bkidney beans?\b/i, value: 'Kidney Beans' },
  { pattern: /\blentils?\b|\bdal\b/i, value: 'Lentils' },
  { pattern: /\beggs?\b/i, value: 'Eggs' },
  { pattern: /\bpaneer\b/i, value: 'Paneer' },
  { pattern: /\btofu\b/i, value: 'Tofu' },
  { pattern: /\bspinach\b|\bsaag\b/i, value: 'Spinach' },
  { pattern: /\bokra\b/i, value: 'Okra' },
  { pattern: /\beggplant\b|\baubergine\b/i, value: 'Eggplant' },
  { pattern: /\bcauliflower\b/i, value: 'Cauliflower' },
  { pattern: /\bpotatoes?\b/i, value: 'Potato' },
  { pattern: /\bmushrooms?\b/i, value: 'Mushroom' },
  { pattern: /\bavocados?\b/i, value: 'Avocado' },
  { pattern: /\bnapa cabbage kim chee\b|\bkimchi\b/i, value: 'Kimchi' },
  { pattern: /\brice noodles?\b/i, value: 'Rice Noodles' },
  { pattern: /\bnoodles?\b|\bramen\b/i, value: 'Noodles' },
  { pattern: /\brice\b/i, value: 'Rice' },
  { pattern: /\bpasta\b/i, value: 'Pasta' },
  { pattern: /\btomatoes?\b/i, value: 'Tomato' },
  { pattern: /\bmixed vegetables?\b/i, value: 'Mixed Vegetables' },
];
const CUISINE_RULES = [
  { cuisine: 'North Indian', keywords: ['paneer', 'rajma', 'chole', 'saag', 'bharta', 'masala', 'korma'] },
  { cuisine: 'South Indian', keywords: ['dosa', 'upma', 'idli', 'sambar', 'rasam', 'pongal'] },
  { cuisine: 'Goan', keywords: ['goan', 'vindaloo'] },
  { cuisine: 'Hyderabadi', keywords: ['hyderabadi', 'biryani'] },
  { cuisine: 'Gujarati', keywords: ['gujarati', 'dhokla', 'undhiyu', 'thepla'] },
  { cuisine: 'Punjabi', keywords: ['punjabi', 'sarson', 'chole', 'rajma'] },
  { cuisine: 'Andhra', keywords: ['andhra', 'pesarattu', 'aaku pappu'] },
  { cuisine: 'Thai', keywords: ['pad thai', 'thai curry', 'satay'] },
  { cuisine: 'Vietnamese', keywords: ['pho', 'banh mi'] },
  { cuisine: 'Korean', keywords: ['bibimbap', 'kimchi', 'bulgogi'] },
  { cuisine: 'Japanese', keywords: ['ramen', 'udon', 'teriyaki'] },
  { cuisine: 'Chinese', keywords: ['fried rice', 'hakka', 'manchurian', 'schezwan'] },
  { cuisine: 'Italian', keywords: ['pasta', 'risotto', 'lasagna', 'arrabbiata'] },
  { cuisine: 'Spanish', keywords: ['paella', 'gazpacho'] },
  { cuisine: 'French', keywords: ['ratatouille'] },
  { cuisine: 'Greek', keywords: ['moussaka'] },
  { cuisine: 'Middle Eastern', keywords: ['falafel', 'shakshuka', 'hummus'] },
  { cuisine: 'Cajun', keywords: ['jambalaya', 'cajun', 'creole'] },
  { cuisine: 'South African', keywords: ['bobotie'] },
  { cuisine: 'Mexican', keywords: ['taco', 'enchilada', 'quesadilla', 'fajita'] },
];
const MEAL_BASELINE = {
  Breakfast: { calories: 240, protein: 8, carbs: 28, fat: 8 },
  Lunch: { calories: 320, protein: 12, carbs: 34, fat: 11 },
  Dinner: { calories: 360, protein: 14, carbs: 32, fat: 13 },
  Snack: { calories: 180, protein: 6, carbs: 18, fat: 7 },
};

const cleanText = (value) =>
  String(value || '')
    .replace(/Ã©/g, 'e')
    .replace(/Ã/g, 'a')
    .replace(/â€™/g, "'")
    .replace(/Â/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const normalize = (value) => cleanText(value).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const slugify = (value) => normalize(value).replace(/\s+/g, '-');
const titleCase = (value) =>
  cleanText(value)
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');

const readRecommendationProfile = () => {
  try {
    return JSON.parse(fs.readFileSync(recommendationProfilePath, 'utf8'));
  } catch {
    return {};
  }
};

const legacyNamespaces = (() => {
  const fromEnv = (process.env.PINECONE_LEGACY_NAMESPACES || process.env.VITE_PINECONE_LEGACY_NAMESPACES || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  const fromProfile = Array.isArray(readRecommendationProfile().retrieval?.legacyNamespaces)
    ? readRecommendationProfile().retrieval.legacyNamespaces
    : [];
  return [...new Set([...fromEnv, ...fromProfile])];
})();

const isQuantityToken = (token) => {
  const cleaned = token.toLowerCase().replace(/[(),]/g, '');
  return (
    /^\d+([./-]\d+)?$/.test(cleaned) ||
    [...cleaned].some((char) => FRACTION_CHARS.includes(char)) ||
    NUMBER_WORDS.has(cleaned)
  );
};

const listJsonFiles = (dir) => {
  const files = [];
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile() && entry.name.endsWith('.json')) {
        files.push(fullPath);
      }
    }
  };
  walk(dir);
  return files;
};

const splitIngredient = (rawIngredient) => {
  const compact = cleanText(rawIngredient).replace(/\([^)]*\)/g, '').trim();
  const tokens = compact.split(' ');
  let index = 0;

  while (index < tokens.length) {
    const cleaned = tokens[index].toLowerCase().replace(/[.,]/g, '');
    if (isQuantityToken(cleaned) || UNIT_TOKENS.has(cleaned) || cleaned === 'of') {
      index += 1;
      continue;
    }
    break;
  }

  const quantity = tokens.slice(0, index).join(' ').trim() || 'to taste';
  const name = tokens.slice(index).join(' ').split(',')[0].trim() || compact;
  const sanitizedName = cleanText(name)
    .replace(/^\d+\s+(?:or\s+\d+\s+)?/i, '')
    .replace(/^\d+\s*-\s*\d+\s+/i, '')
    .replace(/^\d+\//i, '')
    .replace(/^(?:or|and)\s+/i, '')
    .replace(/^(to\s+)+/i, '')
    .replace(/^(?:small|medium|large|fresh|whole|boneless|skinless|lean|extra-virgin|low-sodium|dry|ground|grated|minced|chopped|sliced|diced|cubed|peeled|seeded|deveined)\s+/i, '')
    .replace(/^(?:\d+\s*-\s*)?\d+(?:-\d+)?(?:\s+|-)?.*?(?:ounce|ounces|inch|inches|pound|pounds|lb|lbs|gallon|gallons|can|cans|package|packages)\s+/i, '')
    .replace(/^(?:gallon|gallons|can|cans|cup|cups|tablespoons?|teaspoons?|package|packages)\s+/i, '')
    .replace(/\b(?:small|medium|large|fresh|whole|boneless|skinless|lean|extra-virgin|low-sodium|dry|minced|chopped|sliced|diced|cubed|peeled|seeded|deveined|packed)\b/gi, ' ')
    .replace(/\s*&\s*/g, ' and ')
    .replace(/^or\s+/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return {
    quantity,
    name: titleCase(sanitizedName || name),
  };
};

const inferCategory = (ingredientName) => {
  const value = normalize(ingredientName);
  if (SPICE_KEYWORDS.some((keyword) => value.includes(normalize(keyword)))) return 'Spices';
  if (DAIRY_KEYWORDS.some((keyword) => value.includes(normalize(keyword)))) return 'Dairy';
  if (PROTEIN_KEYWORDS.some((keyword) => value.includes(normalize(keyword)))) return 'Protein';
  if (/(rice|flour|lentil|bean|beans|noodle|pasta|bread|semolina|sooji|rava|oil|sauce|vinegar|tamarind)/.test(value)) {
    return 'Pantry';
  }
  return 'Produce';
};

const buildIngredients = (recipeIngredients) =>
  (recipeIngredients || [])
    .slice(0, 10)
    .map((raw) => {
      const { quantity, name } = splitIngredient(raw);
      return {
        name,
        quantity,
        category: inferCategory(name),
      };
    })
    .filter((ingredient) => ingredient.name.length >= 2)
    .filter((ingredient) => !NON_FOOD_INGREDIENTS.includes(normalize(ingredient.name)));

const inferAllergens = (ingredients) => {
  const joined = normalize(ingredients.map((ingredient) => ingredient.name).join(' '));
  const allergens = [];
  if (DAIRY_KEYWORDS.some((keyword) => joined.includes(normalize(keyword)))) allergens.push('Dairy');
  if (GLUTEN_KEYWORDS.some((keyword) => joined.includes(normalize(keyword)))) allergens.push('Gluten');
  if (NUT_KEYWORDS.some((keyword) => joined.includes(normalize(keyword)))) allergens.push('Nuts');
  if (joined.includes('egg')) allergens.push('Eggs');
  if (SHELLFISH_KEYWORDS.some((keyword) => joined.includes(normalize(keyword)))) allergens.push('Shellfish');
  if (SOY_KEYWORDS.some((keyword) => joined.includes(normalize(keyword)))) allergens.push('Soy');
  return [...new Set(allergens)];
};

const expandInstructions = (directions) => {
  const expanded = [];
  for (const direction of directions || []) {
    const normalized = cleanText(direction);
    if (!normalized) continue;
    const parts = normalized
      .split(/(?<=\.)\s+(?=[A-Z])/)
      .map((part) => part.trim())
      .filter((part) => part && !/^\d+\.$/.test(part));
    expanded.push(...(parts.length > 1 ? parts : [normalized]));
  }
  return expanded.slice(0, 6);
};

const readRecipeIndex = () => {
  const files = listJsonFiles(sourceDir);
  const byTitle = new Map();
  const all = [];
  for (const filePath of files) {
    try {
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      const record = { ...raw, filePath };
      const key = normalize(raw.title);
      if (!byTitle.has(key)) {
        byTitle.set(key, []);
      }
      byTitle.get(key).push(record);
      all.push(record);
    } catch {
      // Ignore malformed rows.
    }
  }
  return { byTitle, all };
};

const sanitizeTitle = (rawTitle) => {
  let value = cleanText(rawTitle);
  for (const pattern of TITLE_NOISE_PREFIXES) {
    value = value.replace(pattern, '');
  }
  for (const pattern of TITLE_NOISE_SUFFIXES) {
    value = value.replace(pattern, '');
  }
  for (const rule of TITLE_NORMALIZATION_PATTERNS) {
    value = value.replace(rule.pattern, rule.replace);
  }
  value = value
    .replace(/\s*&\s*/g, ' and ')
    .replace(/\s+-\s+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  value = value.replace(/\b([A-Z][a-z]+)\s+\1\b/g, '$1');
  value = value.replace(/\s{2,}/g, ' ').trim();
  return titleCase(value);
};

const inferDishFamily = (title) => {
  for (const rule of DISH_FAMILY_RULES) {
    if (rule.pattern.test(title)) {
      return rule.family;
    }
  }
  return 'other';
};

const normalizePrimaryIngredient = (value) => {
  let normalized = cleanText(value);
  for (const pattern of PRIMARY_INGREDIENT_CLEANUP_PATTERNS) {
    normalized = normalized.replace(pattern, ' ');
  }
  normalized = normalized.replace(/^[^a-zA-Z]+/, '').replace(/[-–]+\s*$/g, '').replace(/\s{2,}/g, ' ').trim();
  const normalizedKey = normalize(normalized);
  if (!normalizedKey) return '';
  for (const rule of PRIMARY_INGREDIENT_NORMALIZATION_RULES) {
    if (rule.pattern.test(normalizedKey)) {
      return rule.value;
    }
  }
  return titleCase(normalized);
};

const isDishFamilyRejected = (family, normalizedTitle, source) => {
  if (TITLE_HARD_REJECT_PATTERNS.some((pattern) => pattern.test(normalizedTitle))) {
    return true;
  }

  if (family === 'enchilada') {
    return /\b(?:breakfast|brunch|casserole|skillet|meatballs|spaghetti squash|stacked|bake|ranch|pasta)\b/i.test(normalizedTitle);
  }

  if (family === 'risotto') {
    return /\b(?:orzo|quinoa|barley|spaghetti|pasta shell|pasta-shell|poached pears|champagne)\b/i.test(normalizedTitle);
  }

  if (family === 'ramen') {
    return /\b(?:skillet|scrambled eggs?|frittata|wedge|instant)\b/i.test(normalizedTitle);
  }

  if (family === 'falafel') {
    return /\bburgers?\b/i.test(normalizedTitle);
  }

  if (family === 'paella') {
    return /\b(?:cauliflower|pre game|pasta)\b/i.test(normalizedTitle);
  }

  if (family === 'jambalaya') {
    return /\b(?:feed your|mardi gras)\b/i.test(normalizedTitle);
  }

  if (family === 'stew') {
    return /\b(?:gizzard|hamburger|luncheon|hot dog)\b/i.test(normalizedTitle);
  }

  if (family === 'other') {
    return !TRUSTED_SOURCES.includes(source || '');
  }

  return false;
};

const isStrongMainDishCandidate = (title, cuisine, family, mealType) => {
  const normalizedTitle = normalize(title);
  if (family !== 'other') return true;
  if (mealType === 'Snack') return false;
  if ((cuisine === 'Global' || cuisine === 'International') && !MAIN_DISH_KEYWORDS.some((keyword) => normalizedTitle.includes(normalize(keyword)))) {
    return false;
  }
  return MAIN_DISH_KEYWORDS.some((keyword) => normalizedTitle.includes(normalize(keyword)));
};

const inferCuisine = (title, ingredients) => {
  const titleHaystack = normalize(title);
  const ingredientHaystack = normalize((ingredients || []).map((ingredient) => ingredient.name).join(' '));
  const haystack = `${titleHaystack} ${ingredientHaystack}`.trim();
  for (const rule of CUISINE_RULES) {
    if (rule.keywords.some((keyword) => titleHaystack.includes(normalize(keyword)))) {
      return rule.cuisine;
    }
  }
  for (const rule of CUISINE_RULES) {
    if (rule.keywords.some((keyword) => haystack.includes(normalize(keyword)))) {
      return rule.cuisine;
    }
  }
  if (haystack.includes('curry') || haystack.includes('masala')) return 'Global';
  if (haystack.includes('salad') || haystack.includes('soup')) return 'International';
  return 'Global';
};

const inferMealType = (title, ingredients) => {
  const haystack = normalize(`${title} ${(ingredients || []).map((ingredient) => ingredient.name).join(' ')}`);
  if (BREAKFAST_KEYWORDS.some((keyword) => haystack.includes(normalize(keyword)))) return 'Breakfast';
  if (SNACK_KEYWORDS.some((keyword) => haystack.includes(normalize(keyword)))) return 'Snack';
  if (LUNCH_KEYWORDS.some((keyword) => haystack.includes(normalize(keyword)))) return 'Lunch';
  if (DINNER_KEYWORDS.some((keyword) => haystack.includes(normalize(keyword)))) return 'Dinner';
  if (haystack.includes('salad') || haystack.includes('soup')) return 'Lunch';
  return 'Dinner';
};

const inferPrimaryIngredient = (title, ingredients) => {
  const titleText = normalize(title);
  for (const hint of PRIMARY_INGREDIENT_HINTS) {
    if (titleText.includes(normalize(hint))) {
      return normalizePrimaryIngredient(hint) || titleCase(hint);
    }
  }
  for (const rule of FAMILY_PRIMARY_OVERRIDES) {
    if (rule.pattern.test(title)) {
      return rule.primary;
    }
  }
  for (const ingredient of ingredients) {
    const value = normalize(ingredient.name);
    if (!value || /^(salt|water|oil|olive oil|vegetable oil|garlic|onion)$/.test(value)) {
      continue;
    }
    if (PRIMARY_INGREDIENT_SKIP_PATTERNS.some((pattern) => pattern.test(value))) {
      continue;
    }
    if (SPICE_KEYWORDS.some((keyword) => value.includes(normalize(keyword)))) {
      continue;
    }
    const normalizedPrimary = normalizePrimaryIngredient(ingredient.name);
    if (normalizedPrimary && !PRIMARY_INGREDIENT_SKIP_PATTERNS.some((pattern) => pattern.test(normalize(normalizedPrimary)))) {
      return normalizedPrimary;
    }
  }
  return 'Mixed Vegetables';
};

const inferTags = (title, ingredients) => {
  const haystack = normalize(`${title} ${(ingredients || []).map((ingredient) => ingredient.name).join(' ')}`);
  const hasMeat = /(chicken|beef|lamb|mutton|pork|fish|seafood|shrimp|prawn|rabbit|turkey)/.test(haystack);
  const hasEgg = /\begg\b/.test(haystack);
  const hasDairy = DAIRY_KEYWORDS.some((keyword) => haystack.includes(normalize(keyword)));
  const hasGluten = GLUTEN_KEYWORDS.some((keyword) => haystack.includes(normalize(keyword)));
  const hasLegumes = /(chickpea|garbanzo|lentil|dal|bean|beans|tofu|paneer)/.test(haystack);

  const tags = [];
  if (hasMeat) {
    tags.push('Non-Veg');
  } else {
    tags.push('Vegetarian');
    if (!hasEgg && !hasDairy) {
      tags.push('Vegan');
    }
  }
  if (!hasGluten) tags.push('Gluten-Free');
  if (hasLegumes || hasMeat || hasEgg) tags.push('High-Protein');
  return [...new Set(tags)];
};

const inferHealthTags = (title, ingredients, tags, mealType) => {
  const haystack = normalize(`${title} ${(ingredients || []).map((ingredient) => ingredient.name).join(' ')}`);
  const healthTags = [];
  if (tags.includes('High-Protein')) healthTags.push('High-Protein');
  if (/(chickpea|lentil|bean|beans|spinach|okra|eggplant|greens|vegetable)/.test(haystack)) healthTags.push('High-Fiber');
  if (/(spinach|greens|saag|beef|lamb)/.test(haystack)) healthTags.push('Iron Rich');
  if (mealType === 'Lunch' || mealType === 'Dinner') healthTags.push('Balanced Meal');
  if (/(soup|salad|gazpacho|pho)/.test(haystack)) healthTags.push('Light');
  if (/(chickpea|lentil|bean|beans|greens|tofu)/.test(haystack) && !/(white rice|potato|sugar)/.test(haystack)) healthTags.push('Low GI');
  return [...new Set(healthTags)].slice(0, 3);
};

const inferFlavorProfile = (title, ingredients) => {
  const haystack = normalize(`${title} ${(ingredients || []).map((ingredient) => ingredient.name).join(' ')}`);
  if (/(vindaloo|masala|chili|spicy|cajun|creole|pepper)/.test(haystack)) return 'Spicy';
  if (/(lemon|lime|tamarind|vinegar|gazpacho)/.test(haystack)) return 'Tangy';
  if (/(korma|cream|yogurt|curd)/.test(haystack)) return 'Mild';
  return 'Savory';
};

const inferTextureProfile = (title, ingredients) => {
  const haystack = normalize(`${title} ${(ingredients || []).map((ingredient) => ingredient.name).join(' ')}`);
  if (/(soup|stew|pho|gazpacho)/.test(haystack)) return 'Soup/Liquid';
  if (/(ramen|noodle|pasta)/.test(haystack)) return 'Chewy';
  if (/(korma|moussaka|paneer)/.test(haystack)) return 'Creamy';
  if (/(falafel|dosa|fritter)/.test(haystack)) return 'Crunchy';
  if (/(masala|aloo|bhindi)/.test(haystack)) return 'Dry';
  return 'Soft';
};

const inferGlycemicIndex = (ingredients, healthTags) => {
  const haystack = normalize((ingredients || []).map((ingredient) => ingredient.name).join(' '));
  if (healthTags.includes('Low GI')) return 'Low';
  if (/(rice noodles|rice|potato|bread|poori|sugar|semolina|sooji|rava)/.test(haystack) && !/(lentil|bean|beans|greens|chickpea)/.test(haystack)) {
    return 'High';
  }
  return 'Medium';
};

const estimateMacros = (dishType, primaryIngredient, ingredients) => {
  const baseline = { ...MEAL_BASELINE[dishType] };
  const haystack = normalize(`${primaryIngredient} ${(ingredients || []).map((ingredient) => ingredient.name).join(' ')}`);

  if (/(chicken|beef|lamb|mutton|pork|fish|shrimp|prawn|seafood|rabbit|turkey)/.test(haystack)) {
    baseline.protein += 12;
    baseline.calories += 60;
  } else if (/(paneer|tofu|chickpea|lentil|dal|bean|beans|egg)/.test(haystack)) {
    baseline.protein += 8;
    baseline.calories += 35;
  }

  if (/(rice|potato|noodle|pasta|bread|flour|semolina|sooji|rava)/.test(haystack)) {
    baseline.carbs += 12;
    baseline.calories += 40;
  }

  if (/(cream|butter|ghee|coconut milk|peanut|cashew|almond|feta|cheese)/.test(haystack)) {
    baseline.fat += 5;
    baseline.calories += 35;
  }

  return {
    calories: Math.round(baseline.calories),
    protein: Math.round(baseline.protein),
    carbs: Math.round(baseline.carbs),
    fat: Math.round(baseline.fat),
  };
};

const buildDescription = (cuisine, dishType, primaryIngredient) =>
  `${cuisine} ${dishType.toLowerCase()} dish centered on ${primaryIngredient} with classic pantry aromatics.`;

const scoreRecipeCandidate = ({ title, sanitizedTitle, ingredients, instructions, cuisine, mealType, primaryIngredient, source, family }) => {
  const normalizedTitle = normalize(sanitizedTitle);
  const rawTitle = normalize(title);
  let score = 0;

  if (EXCLUDED_TITLE_PATTERNS.some((pattern) => pattern.test(title))) return -1;
  if (ingredients.length < 4 || instructions.length < 3) return -1;
  if (PRIMARY_INGREDIENT_SKIP_PATTERNS.some((pattern) => pattern.test(normalize(primaryIngredient)))) return -1;
  if (isDishFamilyRejected(family, normalizedTitle, source)) return -1;
  if (!isStrongMainDishCandidate(sanitizedTitle, cuisine, family, mealType)) return -1;

  const wordCount = normalizedTitle.split(' ').filter(Boolean).length;
  if (wordCount >= 2 && wordCount <= 5) score += 0.18;
  else if (wordCount <= 7) score += 0.08;
  else score -= 0.12;

  if (MAIN_DISH_KEYWORDS.some((keyword) => normalizedTitle.includes(normalize(keyword)))) score += 0.24;
  if (family !== 'other') score += 0.12;
  if (cuisine && cuisine !== 'Global' && cuisine !== 'International') score += 0.1;
  if (mealType === 'Dinner' || mealType === 'Lunch') score += 0.08;
  if (primaryIngredient && primaryIngredient !== 'Mixed Vegetables') score += 0.08;
  if (ingredients.length >= 5 && ingredients.length <= 10) score += 0.12;
  else if (ingredients.length <= 12) score += 0.05;
  if (instructions.length >= 3 && instructions.length <= 6) score += 0.1;
  else if (instructions.length <= 8) score += 0.04;
  if (TRUSTED_SOURCES.includes(source || '')) score += 0.06;
  if (GENERIC_TITLE_PATTERNS.some((pattern) => pattern.test(title))) score -= 0.28;
  if (/\b(global|international)\b/i.test(cuisine)) score -= 0.08;
  if (/['’]s/.test(title) && !/(shepherd['’]s|fisherman['’]s)/i.test(title)) score -= 0.08;
  if (/^\d/.test(rawTitle)) score -= 0.06;
  if (/\b(?:casserole|skillet|bake|meatballs|frittata|hash browns?|scrambled eggs?|wedge)\b/i.test(normalizedTitle)) score -= 0.18;
  if (/(stew|curry|masala|biryani|pho|ramen|paella|jambalaya|bibimbap|shakshuka|falafel|ratatouille|moussaka|gumbo|enchilada|risotto)/.test(normalizedTitle)) score += 0.12;
  if (/\b(?:pear|apple|cherry|cranberry|pumpkin spice)\b/i.test(normalizedTitle)) score -= 0.18;
  return Number(score.toFixed(3));
};

const renderFile = (records) => {
  const body = JSON.stringify(records, null, 2);
  return `export const OPEN_REFERENCE_DISHES = ${body};\n\nexport default OPEN_REFERENCE_DISHES;\n`;
};

const hasMeaningfulTitleToken = (title) =>
  normalize(title)
    .split(' ')
    .filter(Boolean)
    .some((token) => token.length > 2 && !GENERIC_DESCRIPTOR_TOKENS.has(token) && !FAMILY_TITLE_TOKENS.has(token));

const listAllIds = async (index, namespace) => {
  const ids = [];
  let paginationToken;
  do {
    const response = await index.namespace(namespace).listPaginated({
      limit: 100,
      paginationToken,
    });
    ids.push(...(response.vectors || []).map((vector) => vector.id).filter(Boolean));
    paginationToken = response.pagination?.next || undefined;
  } while (paginationToken);
  return ids;
};

const fetchLegacyDishNames = async () => {
  if (!pineconeApiKey || legacyNamespaces.length === 0) {
    return new Set();
  }

  try {
    const pinecone = new Pinecone({ apiKey: pineconeApiKey });
    const index = pinecone.index(pineconeIndexName);
    const names = new Set();

    for (const namespace of legacyNamespaces) {
      const ids = await listAllIds(index, namespace);
      for (let offset = 0; offset < ids.length; offset += 100) {
        const batch = ids.slice(offset, offset + 100);
        const response = await index.namespace(namespace).fetch(batch);
        Object.values(response.records || {}).forEach((record) => {
          const name = record?.metadata?.name || record?.metadata?.localName;
          if (name) {
            names.add(normalize(name));
          }
        });
      }
    }

    return names;
  } catch (error) {
    console.warn('[OpenReference] Legacy name fetch failed, continuing without live legacy dedupe:', error instanceof Error ? error.message : String(error));
    return new Set();
  }
};

const recipeIndex = readRecipeIndex();
const existingDishNames = new Set(
  curatedDishes
    .filter((dish) => dish.seededBy !== 'open_reference_catalog' && !String(dish.id || '').startsWith('ref-open-'))
    .map((dish) => normalize(dish.name))
);
const generatedIds = new Set();

const createManualDishRecord = (dishSpec) => {
  const matches = recipeIndex.byTitle.get(normalize(dishSpec.sourceTitle)) || [];
  if (matches.length === 0) {
    throw new Error(`Open recipe source not found for "${dishSpec.sourceTitle}"`);
  }

  const recipe = matches[0];
  const ingredients = buildIngredients(recipe.ingredients || []);
  const instructions = expandInstructions(recipe.directions || []);
  const id = `ref-open-${slugify(dishSpec.name)}`;
  const nameKey = normalize(dishSpec.name);

  if (existingDishNames.has(nameKey)) {
    throw new Error(`Open reference dish duplicates an existing name: ${dishSpec.name}`);
  }
  if (generatedIds.has(id)) {
    throw new Error(`Duplicate generated id: ${id}`);
  }
  if (ingredients.length < 4) {
    throw new Error(`Dish ${dishSpec.name} resolved to fewer than 4 ingredients`);
  }
  if (instructions.length < 3) {
    throw new Error(`Dish ${dishSpec.name} resolved to fewer than 3 instructions`);
  }

  generatedIds.add(id);
  existingDishNames.add(nameKey);

  return {
    id,
    name: dishSpec.name,
    localName: dishSpec.localName || dishSpec.name,
    description: buildDescription(dishSpec.cuisine, dishSpec.type, dishSpec.primaryIngredient),
    primaryIngredient: dishSpec.primaryIngredient,
    cuisine: dishSpec.cuisine,
    type: dishSpec.type,
    image: `https://picsum.photos/seed/${id}/400/400`,
    macros: estimateMacros(dishSpec.type, dishSpec.primaryIngredient, ingredients),
    ingredients,
    instructions,
    tags: dishSpec.tags,
    healthTags: dishSpec.healthTags,
    allergens: inferAllergens(ingredients),
    flavorProfile: dishSpec.flavorProfile,
    textureProfile: dishSpec.textureProfile,
    glycemicIndex: dishSpec.glycemicIndex,
    importConfidence: 0.99,
    referenceSource: {
      provider: 'dpapathanasiou/recipes',
      license: 'MIT',
      source: recipe.source || null,
      sourceTitle: recipe.title,
      sourceUrl: recipe.url || null,
      sourcePath: path.relative(rootDir, recipe.filePath).replace(/\\/g, '/'),
    },
    seededBy: 'open_reference_catalog',
  };
};

const buildAutomaticCandidate = (recipe) => {
  const sanitizedTitle = sanitizeTitle(recipe.title || '');
  if (!sanitizedTitle) return null;
  if (EXCLUDED_TITLE_PATTERNS.some((pattern) => pattern.test(sanitizedTitle))) return null;
  if (TITLE_HARD_REJECT_PATTERNS.some((pattern) => pattern.test(sanitizedTitle))) return null;
  if (!hasMeaningfulTitleToken(sanitizedTitle)) return null;
  const normalizedTitle = normalize(sanitizedTitle);
  if (/\b(?:apple|cherry)\s+enchiladas?\b/i.test(normalizedTitle)) return null;
  if (/\bgaram masala\b/i.test(normalizedTitle) && !/\b(chicken|paneer|bhindi|aloo|chana|rajma|curry|vindaloo|korma)\b/i.test(normalizedTitle)) {
    return null;
  }

  const ingredients = buildIngredients(recipe.ingredients || []);
  const instructions = expandInstructions(recipe.directions || []);
  if (ingredients.length < 4 || instructions.length < 3) return null;
  if (ingredients.some((ingredient) => ingredient.name.includes(':'))) return null;
  if (ingredients.some((ingredient) => /[®™]|\b(?:land o'?lakes|mission|saute express)\b/i.test(ingredient.name))) return null;

  const cuisine = inferCuisine(sanitizedTitle, ingredients);
  const mealType = inferMealType(sanitizedTitle, ingredients);
  const family = inferDishFamily(sanitizedTitle);
  const primaryIngredient = inferPrimaryIngredient(sanitizedTitle, ingredients);
  const tags = inferTags(sanitizedTitle, ingredients);
  const healthTags = inferHealthTags(sanitizedTitle, ingredients, tags, mealType);
  const importConfidence = scoreRecipeCandidate({
    title: recipe.title || '',
    sanitizedTitle,
    ingredients,
    instructions,
    cuisine,
    mealType,
    primaryIngredient,
    source: recipe.source || '',
    family,
  });

  if (importConfidence < 0.5) return null;

  const name = sanitizedTitle;
  const nameKey = normalize(name);
  if (existingDishNames.has(nameKey)) return null;

  return {
    id: `ref-open-${slugify(name)}`,
    dishKey: nameKey,
    dishFamily: family,
    name,
    localName: name,
    description: buildDescription(cuisine, mealType, primaryIngredient),
    primaryIngredient,
    cuisine,
    type: mealType,
    image: `https://picsum.photos/seed/ref-open-${slugify(name)}/400/400`,
    macros: estimateMacros(mealType, primaryIngredient, ingredients),
    ingredients,
    instructions,
    tags,
    healthTags,
    allergens: inferAllergens(ingredients),
    flavorProfile: inferFlavorProfile(name, ingredients),
    textureProfile: inferTextureProfile(name, ingredients),
    glycemicIndex: inferGlycemicIndex(ingredients, healthTags),
    importConfidence,
    referenceSource: {
      provider: 'dpapathanasiou/recipes',
      license: 'MIT',
      source: recipe.source || null,
      sourceTitle: recipe.title,
      sourceUrl: recipe.url || null,
      sourcePath: path.relative(rootDir, recipe.filePath).replace(/\\/g, '/'),
    },
    seededBy: 'open_reference_catalog',
  };
};

const selectAutomaticDishes = (candidates, exclusionNames) => {
  const byDishKey = new Map();
  for (const candidate of candidates) {
    if (!candidate) continue;
    if (exclusionNames.has(candidate.dishKey)) continue;
    const existing = byDishKey.get(candidate.dishKey);
    if (!existing || candidate.importConfidence > existing.importConfidence) {
      byDishKey.set(candidate.dishKey, candidate);
    }
  }

  const familyCaps = new Map(DISH_FAMILY_RULES.map((rule) => [rule.family, rule.maxCount]));
  const sorted = [...byDishKey.values()].sort((left, right) => {
    if (right.importConfidence !== left.importConfidence) {
      return right.importConfidence - left.importConfidence;
    }
    return left.name.localeCompare(right.name);
  });
  const selected = [];
  const cuisineCounts = new Map();
  const primaryCounts = new Map();
  const mealTypeCounts = new Map();
  const familyCounts = new Map();
  const maxPerCuisine = Math.max(18, Math.floor(TARGET_RECORD_COUNT * 0.12));
  const maxPerPrimary = Math.max(10, Math.floor(TARGET_RECORD_COUNT * 0.08));
  const maxPerMealType = Math.max(28, Math.floor(TARGET_RECORD_COUNT * 0.45));

  for (const candidate of sorted) {
    if (selected.length >= TARGET_RECORD_COUNT - spec.length) {
      break;
    }

    const cuisineCount = cuisineCounts.get(candidate.cuisine) || 0;
    const primaryCount = primaryCounts.get(candidate.primaryIngredient) || 0;
    const mealTypeCount = mealTypeCounts.get(candidate.type) || 0;
    const familyCount = familyCounts.get(candidate.dishFamily || 'other') || 0;
    const maxPerFamily = familyCaps.get(candidate.dishFamily || 'other') || 8;

    if (cuisineCount >= maxPerCuisine) continue;
    if (primaryCount >= maxPerPrimary) continue;
    if (mealTypeCount >= maxPerMealType && candidate.importConfidence < 0.82) continue;
    if (familyCount >= maxPerFamily) continue;
    if (candidate.type === 'Snack' && candidate.importConfidence < 0.8) continue;

    cuisineCounts.set(candidate.cuisine, cuisineCount + 1);
    primaryCounts.set(candidate.primaryIngredient, primaryCount + 1);
    mealTypeCounts.set(candidate.type, mealTypeCount + 1);
    familyCounts.set(candidate.dishFamily || 'other', familyCount + 1);
    selected.push(candidate);
    exclusionNames.add(candidate.dishKey);
    generatedIds.add(candidate.id);
  }

  return {
    selected: selected.map(({ dishKey, dishFamily, ...dish }) => dish),
    cuisineCounts: Object.fromEntries(cuisineCounts),
    familyCounts: Object.fromEntries(familyCounts),
    primaryCounts: Object.fromEntries(primaryCounts),
    mealTypeCounts: Object.fromEntries(mealTypeCounts),
  };
};

const main = async () => {
  if (!fs.existsSync(sourceDir)) {
    throw new Error(`Open recipe source directory not found: ${sourceDir}`);
  }

  const manualRecords = spec.map(createManualDishRecord);
  const legacyDishNames = await fetchLegacyDishNames();
  const exclusionNames = new Set([...existingDishNames, ...legacyDishNames]);
  manualRecords.forEach((dish) => exclusionNames.add(normalize(dish.name)));

  const autoCandidates = recipeIndex.all.map(buildAutomaticCandidate).filter(Boolean);
  const { selected, cuisineCounts, familyCounts, primaryCounts, mealTypeCounts } = selectAutomaticDishes(autoCandidates, exclusionNames);
  const records = [...manualRecords, ...selected];

  fs.writeFileSync(outputPath, renderFile(records), 'utf8');
  console.log(JSON.stringify({
    status: 'ok',
    outputPath: path.relative(rootDir, outputPath).replace(/\\/g, '/'),
    recordCount: records.length,
    manualSeedCount: manualRecords.length,
    automaticCount: selected.length,
    sourceCorpusCount: recipeIndex.all.length,
    legacyNamespaceCount: legacyNamespaces.length,
    legacyDedupeCount: legacyDishNames.size,
    cuisineCounts,
    familyCounts,
    primaryCounts,
    mealTypeCounts,
    sourceProvider: 'dpapathanasiou/recipes',
    sourceLicense: 'MIT',
  }, null, 2));
};

main().catch((error) => {
  console.error('[OpenReference] Generation failed:', error);
  process.exit(1);
});
