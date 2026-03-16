type DishLike = {
    name?: string;
    description?: string;
    tags?: string[];
    healthTags?: string[];
    ingredients?: Array<{ name?: string } | string>;
    allergens?: string[];
};

const DIET_TAGS = [
    'non-veg',
    'non veg',
    'nonveg',
    'non-vegetarian',
    'vegetarian',
    'vegan'
];

const MEAT_KEYWORDS = [
    'chicken',
    'mutton',
    'goat',
    'beef',
    'pork',
    'lamb',
    'fish',
    'seafood',
    'prawn',
    'shrimp',
    'crab',
    'bacon',
    'ham',
    'turkey',
    'duck',
    'keema',
    'kebab',
    'salmon',
    'tuna'
];

const EGG_KEYWORDS = ['egg', 'eggs', 'anda', 'ande', 'omelette', 'omelet'];
const EGG_SAFE_KEYWORDS = ['eggplant', 'baingan', 'brinjal'];

const DAIRY_KEYWORDS = [
    'milk',
    'cheese',
    'paneer',
    'cream',
    'butter',
    'ghee',
    'yogurt',
    'curd',
    'dahi',
    'malai',
    'whey'
];

const normalize = (value: string) => value.toLowerCase();

const stringifyIngredients = (ingredients?: DishLike['ingredients']) => {
    if (!ingredients) return [];
    return ingredients
        .map(item => {
            if (!item) return '';
            if (typeof item === 'string') return item;
            if (typeof item.name === 'string') return item.name;
            return '';
        })
        .filter(Boolean);
};

const hasEgg = (text: string) => {
    if (EGG_SAFE_KEYWORDS.some(word => text.includes(word))) return false;
    return EGG_KEYWORDS.some(word => text.includes(word));
};

const hasDietTag = (tags: string[]) => {
    const normalized = tags.map(tag => normalize(tag));
    return DIET_TAGS.some(tag => normalized.includes(tag));
};

export const ensureDishTags = (dish: DishLike): string[] => {
    const existing = new Set((dish.tags || []).filter(Boolean));
    if (hasDietTag([...existing])) {
        return Array.from(existing);
    }

    const ingredients = stringifyIngredients(dish.ingredients);
    const healthTags = dish.healthTags || [];
    const allergens = dish.allergens || [];

    const text = normalize([
        dish.name || '',
        dish.description || '',
        ingredients.join(' '),
        healthTags.join(' '),
        allergens.join(' ')
    ].join(' '));

    const containsMeat = MEAT_KEYWORDS.some(word => text.includes(word));
    const containsEgg = hasEgg(text);
    const containsDairy = DAIRY_KEYWORDS.some(word => text.includes(word)) ||
        allergens.some(allergen => normalize(allergen) === 'dairy');

    if (containsMeat || containsEgg) {
        existing.add('Non-Veg');
        existing.add('Non-Vegetarian');
    } else {
        existing.add('Vegetarian');
        if (!containsDairy && !containsEgg) {
            existing.add('Vegan');
        }
    }

    return Array.from(existing);
};
