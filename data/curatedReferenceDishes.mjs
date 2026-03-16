import EXTRA_REFERENCE_DISHES from './curatedReferenceDishes.extra.mjs';
import OPEN_REFERENCE_DISHES from './openReferenceDishes.generated.mjs';

export const CURATED_REFERENCE_DISHES = [
  {
    id: 'ref-matar-paneer',
    name: 'Matar Paneer',
    localName: 'Matar Paneer',
    description: 'North Indian curry of green peas and paneer simmered in an onion tomato masala.',
    primaryIngredient: 'Paneer',
    cuisine: 'North Indian',
    type: 'Lunch',
    image: 'https://picsum.photos/seed/ref-matar-paneer/400/400',
    macros: { protein: 17, carbs: 19, fat: 18, calories: 305 },
    ingredients: [
      { name: 'Paneer', quantity: '250 g', category: 'Dairy' },
      { name: 'Green Peas', quantity: '1.5 cups', category: 'Produce' },
      { name: 'Onion', quantity: '2 medium', category: 'Produce' },
      { name: 'Tomato', quantity: '3 medium', category: 'Produce' },
      { name: 'Garam Masala', quantity: '1 tsp', category: 'Spices' }
    ],
    instructions: [
      'Saute onions until golden and cook tomatoes with ginger garlic into a thick masala.',
      'Add turmeric, chili powder, coriander powder, and a splash of water.',
      'Fold in peas and simmer until tender.',
      'Add paneer cubes, finish with garam masala, and simmer briefly before serving.'
    ],
    tags: ['Vegetarian', 'High-Protein'],
    healthTags: ['High-Protein'],
    allergens: ['Dairy'],
    flavorProfile: 'Savory',
    textureProfile: 'Soft',
    glycemicIndex: 'Medium',
    isStaple: true
  },
  {
    id: 'ref-baingan-bharta',
    name: 'Baingan Bharta',
    localName: 'Baingan Bharta',
    description: 'Smoky roasted eggplant mash cooked with onions, tomatoes, and spices.',
    primaryIngredient: 'Eggplant',
    cuisine: 'North Indian',
    type: 'Dinner',
    image: 'https://picsum.photos/seed/ref-baingan-bharta/400/400',
    macros: { protein: 4, carbs: 16, fat: 8, calories: 145 },
    ingredients: [
      { name: 'Eggplant', quantity: '1 large', category: 'Produce' },
      { name: 'Onion', quantity: '1 large', category: 'Produce' },
      { name: 'Tomato', quantity: '2 medium', category: 'Produce' },
      { name: 'Green Chili', quantity: '1', category: 'Produce' },
      { name: 'Cumin Seeds', quantity: '1 tsp', category: 'Spices' }
    ],
    instructions: [
      'Roast the eggplant until the flesh is smoky and soft, then peel and mash it.',
      'Saute cumin, onion, tomato, and green chili into a thick base.',
      'Mix in the mashed eggplant with turmeric, chili powder, and salt.',
      'Cook until the bharta is glossy and finish with chopped coriander.'
    ],
    tags: ['Vegetarian', 'Vegan'],
    healthTags: ['Low-Calorie', 'High-Fiber'],
    allergens: [],
    flavorProfile: 'Smoky',
    textureProfile: 'Soft',
    glycemicIndex: 'Low'
  },
  {
    id: 'ref-pindi-chole',
    name: 'Pindi Chole',
    localName: 'Pindi Chole',
    description: 'Dry-style Punjabi chickpeas seasoned with whole spices and tea-darkened masala.',
    primaryIngredient: 'Chickpeas',
    cuisine: 'Punjabi',
    type: 'Lunch',
    image: 'https://picsum.photos/seed/ref-pindi-chole/400/400',
    macros: { protein: 12, carbs: 31, fat: 7, calories: 232 },
    ingredients: [
      { name: 'Chickpeas', quantity: '2 cups cooked', category: 'Pantry' },
      { name: 'Onion', quantity: '1 medium', category: 'Produce' },
      { name: 'Tomato', quantity: '2 medium', category: 'Produce' },
      { name: 'Black Tea', quantity: '1 tea bag', category: 'Pantry' },
      { name: 'Anardana Powder', quantity: '1 tsp', category: 'Spices' }
    ],
    instructions: [
      'Cook chickpeas until tender, optionally with a tea bag for deeper color.',
      'Saute onion and tomato with cumin, coriander, and chili powder.',
      'Add the chickpeas and toss them in the reduced masala.',
      'Finish with anardana and garam masala for the classic tangy flavor.'
    ],
    tags: ['Vegetarian', 'Vegan'],
    healthTags: ['High-Fiber', 'Heart-Healthy'],
    allergens: [],
    flavorProfile: 'Tangy',
    textureProfile: 'Dry',
    glycemicIndex: 'Low',
    isStaple: true
  },
  {
    id: 'ref-undhiyu',
    name: 'Undhiyu',
    localName: 'Undhiyu',
    description: 'Gujarati winter medley of vegetables and fenugreek dumplings cooked with masala.',
    primaryIngredient: 'Mixed Vegetables',
    cuisine: 'Gujarati',
    type: 'Lunch',
    image: 'https://picsum.photos/seed/ref-undhiyu/400/400',
    macros: { protein: 8, carbs: 28, fat: 11, calories: 248 },
    ingredients: [
      { name: 'Purple Yam', quantity: '1 cup', category: 'Produce' },
      { name: 'Small Eggplant', quantity: '4', category: 'Produce' },
      { name: 'Potato', quantity: '2 medium', category: 'Produce' },
      { name: 'Fresh Fenugreek', quantity: '1 bunch', category: 'Produce' },
      { name: 'Peanuts', quantity: '2 tbsp', category: 'Pantry' }
    ],
    instructions: [
      'Prepare the vegetables and stuff some with coconut peanut spice masala.',
      'Make small methi dumplings and lightly fry or steam them.',
      'Layer the vegetables in a heavy pot with masala and a little water.',
      'Cook covered on low heat until the vegetables are tender and the flavors meld.'
    ],
    tags: ['Vegetarian', 'Vegan'],
    healthTags: ['High-Fiber'],
    allergens: ['Nuts'],
    flavorProfile: 'Savory',
    textureProfile: 'Soft',
    glycemicIndex: 'Medium'
  },
  {
    id: 'ref-khaman-dhokla',
    name: 'Khaman Dhokla',
    localName: 'Khaman',
    description: 'Steamed savory gram flour cakes tempered with mustard seeds, curry leaves, and chilies.',
    primaryIngredient: 'Gram Flour',
    cuisine: 'Gujarati',
    type: 'Snack',
    image: 'https://picsum.photos/seed/ref-khaman-dhokla/400/400',
    macros: { protein: 8, carbs: 22, fat: 5, calories: 168 },
    ingredients: [
      { name: 'Gram Flour', quantity: '1.5 cups', category: 'Pantry' },
      { name: 'Lemon Juice', quantity: '1 tbsp', category: 'Produce' },
      { name: 'Green Chili', quantity: '2', category: 'Produce' },
      { name: 'Mustard Seeds', quantity: '1 tsp', category: 'Spices' },
      { name: 'Curry Leaves', quantity: '8 leaves', category: 'Produce' }
    ],
    instructions: [
      'Whisk gram flour with water, turmeric, lemon juice, and salt into a smooth batter.',
      'Add fruit salt just before steaming.',
      'Steam until springy and fully cooked, then cut into squares.',
      'Pour a mustard seed and curry leaf tempering over the dhokla before serving.'
    ],
    tags: ['Vegetarian', 'Gluten-Free'],
    healthTags: ['High-Protein'],
    allergens: [],
    flavorProfile: 'Tangy',
    textureProfile: 'Soft',
    glycemicIndex: 'Medium'
  },
  {
    id: 'ref-misal-pav',
    name: 'Misal Pav',
    localName: 'Misal Pav',
    description: 'Maharashtrian sprouted bean curry topped with farsan and served with pav.',
    primaryIngredient: 'Sprouted Moth Beans',
    cuisine: 'Maharashtrian',
    type: 'Breakfast',
    image: 'https://picsum.photos/seed/ref-misal-pav/400/400',
    macros: { protein: 11, carbs: 39, fat: 9, calories: 285 },
    ingredients: [
      { name: 'Sprouted Moth Beans', quantity: '2 cups', category: 'Produce' },
      { name: 'Onion', quantity: '1 large', category: 'Produce' },
      { name: 'Tomato', quantity: '2 medium', category: 'Produce' },
      { name: 'Farsan', quantity: '0.5 cup', category: 'Pantry' },
      { name: 'Pav', quantity: '2 buns', category: 'Pantry' }
    ],
    instructions: [
      'Cook the sprouts until tender but not mushy.',
      'Make a spicy onion tomato usal base with goda masala or garam masala.',
      'Simmer the sprouts in the curry until the flavors meld.',
      'Top with farsan, onion, and coriander and serve with toasted pav.'
    ],
    tags: ['Vegetarian'],
    healthTags: ['High-Fiber'],
    allergens: ['Gluten'],
    flavorProfile: 'Spicy',
    textureProfile: 'Crunchy',
    glycemicIndex: 'Medium'
  },
  {
    id: 'ref-appam-stew',
    name: 'Appam with Vegetable Stew',
    localName: 'Appam and Ishtu',
    description: 'Kerala fermented rice pancakes served with gently spiced coconut milk vegetable stew.',
    primaryIngredient: 'Rice Batter',
    cuisine: 'Kerala',
    type: 'Breakfast',
    image: 'https://picsum.photos/seed/ref-appam-stew/400/400',
    macros: { protein: 6, carbs: 34, fat: 11, calories: 262 },
    ingredients: [
      { name: 'Appam Batter', quantity: '3 cups', category: 'Pantry' },
      { name: 'Potato', quantity: '2 medium', category: 'Produce' },
      { name: 'Carrot', quantity: '1 large', category: 'Produce' },
      { name: 'Coconut Milk', quantity: '2 cups', category: 'Pantry' },
      { name: 'Black Pepper', quantity: '0.5 tsp', category: 'Spices' }
    ],
    instructions: [
      'Cook appams until lacy at the edges and soft at the center.',
      'Simmer potato, carrot, and onion with ginger until just tender.',
      'Add coconut milk, black pepper, and curry leaves to make the stew.',
      'Serve the appams hot with the mild vegetable stew.'
    ],
    tags: ['Vegetarian', 'Vegan'],
    healthTags: ['Gluten-Free'],
    allergens: [],
    flavorProfile: 'Savory',
    textureProfile: 'Soft',
    glycemicIndex: 'Medium'
  },
  {
    id: 'ref-avial',
    name: 'Avial',
    localName: 'Avial',
    description: 'Kerala mixed vegetable preparation finished with coconut, cumin, and yogurt or coconut oil.',
    primaryIngredient: 'Mixed Vegetables',
    cuisine: 'Kerala',
    type: 'Lunch',
    image: 'https://picsum.photos/seed/ref-avial/400/400',
    macros: { protein: 5, carbs: 19, fat: 8, calories: 171 },
    ingredients: [
      { name: 'Drumstick', quantity: '2', category: 'Produce' },
      { name: 'Carrot', quantity: '1 large', category: 'Produce' },
      { name: 'Raw Banana', quantity: '1', category: 'Produce' },
      { name: 'Fresh Coconut', quantity: '0.75 cup', category: 'Produce' },
      { name: 'Yogurt', quantity: '0.5 cup', category: 'Dairy' }
    ],
    instructions: [
      'Cook the vegetables with turmeric and salt until just tender.',
      'Grind coconut, cumin, and green chilies to a coarse paste.',
      'Fold the coconut paste into the vegetables and warm through.',
      'Finish with yogurt or coconut oil and curry leaves.'
    ],
    tags: ['Vegetarian'],
    healthTags: ['High-Fiber'],
    allergens: ['Dairy'],
    flavorProfile: 'Savory',
    textureProfile: 'Soft',
    glycemicIndex: 'Low'
  },
  {
    id: 'ref-lemon-rice',
    name: 'Lemon Rice',
    localName: 'Elumichai Sadam',
    description: 'South Indian tempered rice flavored with lemon juice, curry leaves, and turmeric.',
    primaryIngredient: 'Rice',
    cuisine: 'South Indian',
    type: 'Lunch',
    image: 'https://picsum.photos/seed/ref-lemon-rice/400/400',
    macros: { protein: 4, carbs: 42, fat: 9, calories: 256 },
    ingredients: [
      { name: 'Cooked Rice', quantity: '3 cups', category: 'Pantry' },
      { name: 'Lemon Juice', quantity: '2 tbsp', category: 'Produce' },
      { name: 'Peanuts', quantity: '2 tbsp', category: 'Pantry' },
      { name: 'Curry Leaves', quantity: '10 leaves', category: 'Produce' },
      { name: 'Mustard Seeds', quantity: '1 tsp', category: 'Spices' }
    ],
    instructions: [
      'Temper mustard seeds, curry leaves, chilies, and peanuts in oil.',
      'Add turmeric and toss in the cooked rice gently.',
      'Turn off the heat and mix in the lemon juice.',
      'Rest briefly so the rice absorbs the seasoning before serving.'
    ],
    tags: ['Vegetarian', 'Vegan'],
    healthTags: ['Gluten-Free'],
    allergens: ['Nuts'],
    flavorProfile: 'Sour',
    textureProfile: 'Soft',
    glycemicIndex: 'Medium',
    isStaple: true
  },
  {
    id: 'ref-ven-pongal',
    name: 'Ven Pongal',
    localName: 'Khara Pongal',
    description: 'Tamil comfort dish of rice and moong dal seasoned with pepper, cumin, and ghee.',
    primaryIngredient: 'Rice',
    cuisine: 'Tamil',
    type: 'Breakfast',
    image: 'https://picsum.photos/seed/ref-ven-pongal/400/400',
    macros: { protein: 8, carbs: 35, fat: 10, calories: 252 },
    ingredients: [
      { name: 'Rice', quantity: '1 cup', category: 'Pantry' },
      { name: 'Moong Dal', quantity: '0.5 cup', category: 'Pantry' },
      { name: 'Black Pepper', quantity: '1 tsp', category: 'Spices' },
      { name: 'Cumin Seeds', quantity: '1 tsp', category: 'Spices' },
      { name: 'Ghee', quantity: '2 tbsp', category: 'Dairy' }
    ],
    instructions: [
      'Cook rice and moong dal together until very soft and porridge-like.',
      'Temper cumin, pepper, ginger, and cashews in ghee.',
      'Fold the tempering into the pongal and adjust salt.',
      'Serve hot, traditionally with coconut chutney or sambar.'
    ],
    tags: ['Vegetarian', 'Comfort-Food'],
    healthTags: ['High-Protein'],
    allergens: ['Dairy', 'Nuts'],
    flavorProfile: 'Savory',
    textureProfile: 'Soft',
    glycemicIndex: 'Medium'
  },
  {
    id: 'ref-hyderabadi-veg-biryani',
    name: 'Hyderabadi Vegetable Biryani',
    localName: 'Hyderabadi Veg Biryani',
    description: 'Layered dum biryani with vegetables, mint, fried onions, and basmati rice.',
    primaryIngredient: 'Basmati Rice',
    cuisine: 'Hyderabadi',
    type: 'Dinner',
    image: 'https://picsum.photos/seed/ref-hyderabadi-veg-biryani/400/400',
    macros: { protein: 8, carbs: 55, fat: 11, calories: 348 },
    ingredients: [
      { name: 'Basmati Rice', quantity: '2 cups', category: 'Pantry' },
      { name: 'Mixed Vegetables', quantity: '3 cups', category: 'Produce' },
      { name: 'Yogurt', quantity: '0.75 cup', category: 'Dairy' },
      { name: 'Mint Leaves', quantity: '0.5 cup', category: 'Produce' },
      { name: 'Fried Onion', quantity: '1 cup', category: 'Produce' }
    ],
    instructions: [
      'Parboil the basmati rice with whole spices.',
      'Cook the vegetables in a yogurt masala until partially done.',
      'Layer rice, vegetable masala, mint, and fried onions in a heavy pot.',
      'Seal and cook on dum until the rice is fully fragrant and tender.'
    ],
    tags: ['Vegetarian', 'Festive'],
    healthTags: [],
    allergens: ['Dairy'],
    flavorProfile: 'Spicy',
    textureProfile: 'Soft',
    glycemicIndex: 'Medium'
  },
  {
    id: 'ref-chicken-chettinad',
    name: 'Chicken Chettinad',
    localName: 'Chicken Chettinad',
    description: 'Tamil Nadu chicken curry with roasted spices, black pepper, and curry leaves.',
    primaryIngredient: 'Chicken',
    cuisine: 'Chettinad',
    type: 'Dinner',
    image: 'https://picsum.photos/seed/ref-chicken-chettinad/400/400',
    macros: { protein: 31, carbs: 8, fat: 17, calories: 305 },
    ingredients: [
      { name: 'Chicken', quantity: '750 g', category: 'Protein' },
      { name: 'Onion', quantity: '2 large', category: 'Produce' },
      { name: 'Tomato', quantity: '2 medium', category: 'Produce' },
      { name: 'Black Pepper', quantity: '1 tsp', category: 'Spices' },
      { name: 'Fennel Seeds', quantity: '1 tsp', category: 'Spices' }
    ],
    instructions: [
      'Roast pepper, fennel, chilies, and coconut and grind them into a spice mix.',
      'Cook onion and tomato into a rich masala base.',
      'Add chicken pieces and the ground Chettinad spice mixture.',
      'Simmer until the chicken is tender and the gravy is thick.'
    ],
    tags: ['Non-Veg', 'High-Protein'],
    healthTags: ['High-Protein'],
    allergens: [],
    flavorProfile: 'Spicy',
    textureProfile: 'Soft',
    glycemicIndex: 'Low'
  },
  {
    id: 'ref-rogan-josh',
    name: 'Rogan Josh',
    localName: 'Rogan Josh',
    description: 'Kashmiri slow-cooked mutton curry known for its deep red color and aromatic gravy.',
    primaryIngredient: 'Mutton',
    cuisine: 'Kashmiri',
    type: 'Dinner',
    image: 'https://picsum.photos/seed/ref-rogan-josh/400/400',
    macros: { protein: 29, carbs: 7, fat: 22, calories: 340 },
    ingredients: [
      { name: 'Mutton', quantity: '750 g', category: 'Protein' },
      { name: 'Yogurt', quantity: '1 cup', category: 'Dairy' },
      { name: 'Kashmiri Chili Powder', quantity: '2 tsp', category: 'Spices' },
      { name: 'Fennel Powder', quantity: '1 tsp', category: 'Spices' },
      { name: 'Ginger Powder', quantity: '1 tsp', category: 'Spices' }
    ],
    instructions: [
      'Brown the mutton pieces well in oil or ghee.',
      'Whisk yogurt with Kashmiri chili and spice powders.',
      'Add the yogurt mixture to the meat and cook slowly.',
      'Simmer until the mutton is tender and the gravy is rich.'
    ],
    tags: ['Non-Veg', 'Festive'],
    healthTags: ['High-Protein'],
    allergens: ['Dairy'],
    flavorProfile: 'Savory',
    textureProfile: 'Soft',
    glycemicIndex: 'Low'
  },
  {
    id: 'ref-goan-fish-curry',
    name: 'Goan Fish Curry',
    localName: 'Goan Fish Curry',
    description: 'Tangy coastal fish curry with coconut and tamarind or kokum.',
    primaryIngredient: 'Fish',
    cuisine: 'Goan',
    type: 'Lunch',
    image: 'https://picsum.photos/seed/ref-goan-fish-curry/400/400',
    macros: { protein: 27, carbs: 8, fat: 13, calories: 255 },
    ingredients: [
      { name: 'Firm Fish Fillets', quantity: '500 g', category: 'Protein' },
      { name: 'Coconut Milk', quantity: '1.5 cups', category: 'Pantry' },
      { name: 'Tamarind', quantity: '1 tbsp', category: 'Pantry' },
      { name: 'Onion', quantity: '1 medium', category: 'Produce' },
      { name: 'Dry Red Chilies', quantity: '4', category: 'Spices' }
    ],
    instructions: [
      'Blend the chilies, aromatics, and tamarind into a smooth curry paste.',
      'Cook the paste briefly and add coconut milk.',
      'Slide in the fish pieces and simmer gently until just cooked.',
      'Adjust sourness and serve hot with rice.'
    ],
    tags: ['Non-Veg', 'Seafood'],
    healthTags: ['High-Protein', 'Heart-Healthy'],
    allergens: [],
    flavorProfile: 'Sour',
    textureProfile: 'Soft',
    glycemicIndex: 'Low'
  },
  {
    id: 'ref-pasta-arrabbiata',
    name: 'Pasta Arrabbiata',
    localName: "Penne all'Arrabbiata",
    description: 'Roman pasta in a garlic tomato sauce with chili heat and olive oil.',
    primaryIngredient: 'Penne Pasta',
    cuisine: 'Italian',
    type: 'Dinner',
    image: 'https://picsum.photos/seed/ref-pasta-arrabbiata/400/400',
    macros: { protein: 11, carbs: 57, fat: 8, calories: 336 },
    ingredients: [
      { name: 'Penne Pasta', quantity: '250 g', category: 'Pantry' },
      { name: 'Tomato', quantity: '4 medium', category: 'Produce' },
      { name: 'Garlic', quantity: '4 cloves', category: 'Produce' },
      { name: 'Olive Oil', quantity: '2 tbsp', category: 'Pantry' },
      { name: 'Red Chili Flakes', quantity: '1 tsp', category: 'Spices' }
    ],
    instructions: [
      'Cook the penne until al dente.',
      'Saute garlic and chili flakes gently in olive oil.',
      'Add tomatoes or passata and cook to a concentrated sauce.',
      'Toss the pasta in the sauce and finish with parsley if desired.'
    ],
    tags: ['Vegetarian', 'Vegan'],
    healthTags: [],
    allergens: ['Gluten'],
    flavorProfile: 'Spicy',
    textureProfile: 'Soft',
    glycemicIndex: 'Medium'
  },
  {
    id: 'ref-shakshuka',
    name: 'Shakshuka',
    localName: 'Shakshuka',
    description: 'Eggs poached in a skillet of tomatoes, peppers, onions, and warm spices.',
    primaryIngredient: 'Eggs',
    cuisine: 'Middle Eastern',
    type: 'Breakfast',
    image: 'https://picsum.photos/seed/ref-shakshuka/400/400',
    macros: { protein: 14, carbs: 13, fat: 12, calories: 212 },
    ingredients: [
      { name: 'Eggs', quantity: '4', category: 'Protein' },
      { name: 'Tomato', quantity: '5 medium', category: 'Produce' },
      { name: 'Bell Pepper', quantity: '1', category: 'Produce' },
      { name: 'Onion', quantity: '1 medium', category: 'Produce' },
      { name: 'Paprika', quantity: '1 tsp', category: 'Spices' }
    ],
    instructions: [
      'Cook onion and pepper until soft, then add tomato and paprika.',
      'Reduce the sauce until thick and spoonable.',
      'Make wells in the sauce and crack in the eggs.',
      'Cover and cook until the eggs are set to your liking.'
    ],
    tags: ['Vegetarian', 'High-Protein'],
    healthTags: ['High-Protein', 'Low-Carb'],
    allergens: ['Eggs'],
    flavorProfile: 'Savory',
    textureProfile: 'Soft',
    glycemicIndex: 'Low'
  },
  ...EXTRA_REFERENCE_DISHES,
  ...OPEN_REFERENCE_DISHES,
];

export default CURATED_REFERENCE_DISHES;

