
export enum Allergen {
  Gluten = 'Gluten',
  Dairy = 'Dairy',
  Nuts = 'Nuts',
  Shellfish = 'Shellfish',
  Eggs = 'Eggs',
  Soy = 'Soy'
}

export enum HealthCondition {
  None = 'None',
  Diabetes = 'Diabetes',
  Hypertension = 'Hypertension',
  PCOS = 'PCOS'
}

export type Cuisine = string;

export type DietaryPreference = 'Vegetarian' | 'Non-Vegetarian' | 'Vegan' | 'Any' | 'Keto' | 'High Protein' | 'Gluten-Free' | 'Paleo';

export type SpicePreference = 'Any' | 'Mild' | 'Medium' | 'Hot';

export type DishTypeName = 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack';

export type GlycemicMode = 'Balanced' | 'Tighter Control';

export type ProteinPriority = 'Normal' | 'High';

export type SatietyPriority = 'Normal' | 'High';

export type SodiumSensitivity = 'Normal' | 'Low Sodium';

export type SweetBreakfastPreference = 'Allow' | 'Reduce';

export interface RecommendationSignals {
  positiveCuisines?: Record<string, number>;
  negativeCuisines?: Record<string, number>;
  positiveIngredients?: Record<string, number>;
  negativeIngredients?: Record<string, number>;
  positiveTags?: Record<string, number>;
  negativeTags?: Record<string, number>;
  positiveMealTypes?: Partial<Record<DishTypeName, number>>;
  negativeMealTypes?: Partial<Record<DishTypeName, number>>;
  recentDishKeys?: string[];
  lastUpdated?: number;
}

export interface MustHaveIngredient {
  name: string;
  frequencyPerWeek: number; // 1-7 days per week
}

export interface Macros {
  protein: number;
  carbs: number;
  fat: number;
  calories: number;
}

export interface Biometrics {
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  weight: number;
  height: number;
  activityLevel: 'Sedentary' | 'Light' | 'Moderate' | 'Active';
  goal: 'Lose' | 'Maintain' | 'Gain';
}

export interface UserProfile {
  uid?: string; // Firebase UID
  name: string;
  allergens: Allergen[];
  allergenNotes: string;
  conditions: HealthCondition[];
  conditionNotes: string;
  healthReportSummary?: string;
  cuisines: Cuisine[];
  cuisineNotes: string;
  dietaryPreference: DietaryPreference;
  customNotes: string;
  spicePreference?: SpicePreference;
  mustHaveIngredients?: MustHaveIngredient[];
  adaptiveMacros?: boolean;
  strictMedical?: boolean;
  glycemicMode?: GlycemicMode;
  proteinPriority?: ProteinPriority;
  satietyPriority?: SatietyPriority;
  sodiumSensitivity?: SodiumSensitivity;
  sweetBreakfastPreference?: SweetBreakfastPreference;
  additionalNotes?: string;
  biometrics?: Biometrics;
  mealsPerDay?: number; // 1, 2, or 3
  dailyTargets: Macros;
  isOnboarded: boolean;
  likedDishes?: string[]; // For seeding generation
  dislikedDishes?: string[]; // Track negative feedback // For seeding generation
  credits?: number;
  recommendationSignals?: RecommendationSignals;
}

export interface LegalAcceptance {
  acceptedLegalVersion: string;
  termsAcceptedAt: number;
  privacyAcceptedAt: number;
  acceptedAt: number;
}

export interface AppConsent extends Partial<LegalAcceptance> {
  aiProcessing: boolean;
  cloudSync: boolean;
  source?: 'web' | 'android';
}

export type SavedRecipeSourceType = 'manual' | 'url';

export type SavedRecipeParseStatus = 'draft' | 'parsed' | 'failed';

export interface CapturedRecipe {
  id: string;
  title: string;
  sourceType: SavedRecipeSourceType;
  sourceUrl?: string;
  notes?: string;
  createdAt: number;
  updatedAt: number;
  parseStatus: SavedRecipeParseStatus;
  parsedDish?: Dish;
  parseError?: string;
}

export interface Ingredient {
  name: string;
  quantity: string;
  category: 'Produce' | 'Protein' | 'Dairy' | 'Pantry' | 'Spices';
}

export interface Dish {
  id: string;
  name: string;
  localName: string;
  description: string;
  primaryIngredient?: string; // Made optional for starter recipes
  cuisine: string;
  type: DishTypeName;
  image: string;
  macros: Macros;
  sides?: Dish[]; // Auto-suggested sides for macro balancing
  ingredients: Ingredient[];
  instructions: string[];
  tags: string[];
  healthTags?: string[]; // New: For Diabetes, PCOS, etc.
  chefAdvice?: string;
  allergens: Allergen[];
  lastEaten?: number;
  isStaple?: boolean;
  userNotes?: string;
  servings?: number;
  prepTime?: number; // Minutes
  matchScore?: number; // 0-100 likelihood of user liking it
  generatedAt?: number; // Timestamp
  // New Sensory & Health Attributes
  flavorProfile?: 'Sweet' | 'Sour' | 'Salty' | 'Bitter' | 'Umami' | 'Spicy' | 'Savory' | 'Balanced';
  textureProfile?: 'Crunchy' | 'Soft' | 'Creamy' | 'Chewy' | 'Soup/Liquid' | 'Dry';
  glycemicIndex?: 'Low' | 'Medium' | 'High';
  lastCooked?: number; // BOUNTY FIX: Economy exploit prevention
}

export enum SwipeDirection {
  Left = 'Left',
  Right = 'Right',
  Up = 'Up'
}

export interface DayPlan {
  day: string;
  breakfast: Dish | null;
  lunch: Dish | null;
  dinner: Dish | null;
  isLocked?: boolean;
}

export enum AppView {
  Intro = 'Intro',
  Onboarding = 'Onboarding',
  Curating = 'Curating', // NEW: Shows loading progress after onboarding
  Swipe = 'Swipe',
  Planner = 'Planner',
  Shopping = 'Shopping',
  Pantry = 'Pantry',
  Journal = 'Journal',
  Profile = 'Profile'
}

export type VibeMode = 'Strict' | 'Comfort' | 'Explorer' | 'Surprise';

export type ImageSize = '1K' | '2K' | '4K';

export interface AppState {
  profile: UserProfile | null;
  approvedDishes: Dish[];
  weeklyPlan: DayPlan[];
  pantryStock: PantryItem[];
}


export interface PantryItem {
  id: string;
  name: string;
  quantityType: 'discrete' | 'loose' | 'binary'; // 'discrete' = 3 units, 'loose' = levels, 'binary' = has/hasn't
  quantityLevel: number; // For loose: 1=Low, 2=Med, 3=High. For discrete: Integer count. For binary: 1=Has.
  unit?: string;
  addedAt: number;
  expiryDate?: number;
  category: string;
}

