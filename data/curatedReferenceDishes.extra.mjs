const EXTRA_REFERENCE_DISHES = [
  {
    id: 'ref-aloo-gobi',
    name: 'Aloo Gobi',
    localName: 'Aloo Gobi',
    description: 'North Indian dry curry of potatoes and cauliflower tempered with turmeric, cumin, and ginger.',
    primaryIngredient: 'Cauliflower',
    cuisine: 'North Indian',
    type: 'Dinner',
    image: 'https://picsum.photos/seed/ref-aloo-gobi/400/400',
    macros: { protein: 6, carbs: 25, fat: 8, calories: 198 },
    ingredients: [
      { name: 'Cauliflower', quantity: '1 medium head', category: 'Produce' },
      { name: 'Potato', quantity: '2 medium', category: 'Produce' },
      { name: 'Onion', quantity: '1 medium', category: 'Produce' },
      { name: 'Tomato', quantity: '2 medium', category: 'Produce' },
      { name: 'Cumin Seeds', quantity: '1 tsp', category: 'Spices' }
    ],
    instructions: [
      'Temper cumin in oil and saute onion, ginger, and tomato into a light masala.',
      'Add potato and cauliflower with turmeric, coriander powder, and salt.',
      'Cover and cook on low heat until the vegetables are tender and lightly caramelized.'
    ],
    tags: ['Vegetarian', 'Vegan'],
    healthTags: ['High-Fiber'],
    allergens: [],
    flavorProfile: 'Savory',
    textureProfile: 'Dry',
    glycemicIndex: 'Medium'
  },
  {
    id: 'ref-sarson-ka-saag',
    name: 'Sarson ka Saag',
    localName: 'Sarson da Saag',
    description: 'Punjabi mustard greens simmered slowly with spinach, ginger, and cornmeal for body.',
    primaryIngredient: 'Mustard Greens',
    cuisine: 'Punjabi',
    type: 'Dinner',
    image: 'https://picsum.photos/seed/ref-sarson-ka-saag/400/400',
    macros: { protein: 7, carbs: 14, fat: 9, calories: 168 },
    ingredients: [
      { name: 'Mustard Greens', quantity: '3 cups', category: 'Produce' },
      { name: 'Spinach', quantity: '2 cups', category: 'Produce' },
      { name: 'Ginger', quantity: '1 inch', category: 'Produce' },
      { name: 'Green Chili', quantity: '2', category: 'Produce' },
      { name: 'Cornmeal', quantity: '2 tbsp', category: 'Pantry' }
    ],
    instructions: [
      'Boil mustard greens, spinach, ginger, and chili until fully wilted and soft.',
      'Blend or mash the greens and return them to the pot with cornmeal.',
      'Simmer slowly until thick and finish with a light tempering of ghee, garlic, or onion.'
    ],
    tags: ['Vegetarian', 'Gluten-Free'],
    healthTags: ['Iron Rich', 'High-Fiber'],
    allergens: [],
    flavorProfile: 'Earthy',
    textureProfile: 'Soft',
    glycemicIndex: 'Low'
  },
  {
    id: 'ref-kadhi-pakora',
    name: 'Kadhi Pakora',
    localName: 'Punjabi Kadhi',
    description: 'Tangy yogurt and gram flour curry simmered with onion pakoras and whole spices.',
    primaryIngredient: 'Yogurt',
    cuisine: 'Punjabi',
    type: 'Lunch',
    image: 'https://picsum.photos/seed/ref-kadhi-pakora/400/400',
    macros: { protein: 10, carbs: 20, fat: 11, calories: 224 },
    ingredients: [
      { name: 'Yogurt', quantity: '2 cups', category: 'Dairy' },
      { name: 'Gram Flour', quantity: '1 cup', category: 'Pantry' },
      { name: 'Onion', quantity: '2 medium', category: 'Produce' },
      { name: 'Fenugreek Seeds', quantity: '0.5 tsp', category: 'Spices' },
      { name: 'Turmeric', quantity: '0.5 tsp', category: 'Spices' }
    ],
    instructions: [
      'Whisk yogurt and gram flour with water, turmeric, and salt until smooth.',
      'Fry spoonfuls of onion pakora batter until lightly golden.',
      'Temper fenugreek and cumin, simmer the kadhi until thick, and fold in the pakoras.'
    ],
    tags: ['Vegetarian'],
    healthTags: ['High-Protein'],
    allergens: ['Dairy'],
    flavorProfile: 'Tangy',
    textureProfile: 'Soft',
    glycemicIndex: 'Medium'
  },
  {
    id: 'ref-masala-poha',
    name: 'Masala Poha',
    localName: 'Kanda Poha',
    description: 'Flattened rice breakfast tossed with onions, peanuts, turmeric, and lemon juice.',
    primaryIngredient: 'Flattened Rice',
    cuisine: 'Maharashtrian',
    type: 'Breakfast',
    image: 'https://picsum.photos/seed/ref-masala-poha/400/400',
    macros: { protein: 6, carbs: 34, fat: 8, calories: 214 },
    ingredients: [
      { name: 'Flattened Rice', quantity: '2 cups', category: 'Pantry' },
      { name: 'Onion', quantity: '1 medium', category: 'Produce' },
      { name: 'Peanuts', quantity: '2 tbsp', category: 'Pantry' },
      { name: 'Curry Leaves', quantity: '8 leaves', category: 'Produce' },
      { name: 'Lemon Juice', quantity: '1 tbsp', category: 'Produce' }
    ],
    instructions: [
      'Rinse the poha lightly and let it soften without turning mushy.',
      'Temper mustard seeds, curry leaves, peanuts, and onion in oil.',
      'Add turmeric and poha, toss gently, and finish with lemon and coriander.'
    ],
    tags: ['Vegetarian', 'Gluten-Free'],
    healthTags: ['Light'],
    allergens: ['Nuts'],
    flavorProfile: 'Tangy',
    textureProfile: 'Soft',
    glycemicIndex: 'Medium'
  },
  {
    id: 'ref-sabudana-khichdi',
    name: 'Sabudana Khichdi',
    localName: 'Sabudana Khichdi',
    description: 'Tapioca pearls sauteed with peanuts, cumin, green chili, and potato for a fasting breakfast.',
    primaryIngredient: 'Sabudana',
    cuisine: 'Maharashtrian',
    type: 'Breakfast',
    image: 'https://picsum.photos/seed/ref-sabudana-khichdi/400/400',
    macros: { protein: 5, carbs: 42, fat: 10, calories: 278 },
    ingredients: [
      { name: 'Sabudana', quantity: '2 cups soaked', category: 'Pantry' },
      { name: 'Potato', quantity: '1 medium', category: 'Produce' },
      { name: 'Peanuts', quantity: '0.25 cup', category: 'Pantry' },
      { name: 'Green Chili', quantity: '2', category: 'Produce' },
      { name: 'Cumin Seeds', quantity: '1 tsp', category: 'Spices' }
    ],
    instructions: [
      'Soak the sabudana until the pearls turn soft and separate easily.',
      'Cook potato cubes with cumin, chili, and peanuts in ghee or oil.',
      'Add the sabudana and toss gently until glossy, then finish with lemon and coriander.'
    ],
    tags: ['Vegetarian', 'Gluten-Free'],
    healthTags: ['Energy Dense'],
    allergens: ['Nuts'],
    flavorProfile: 'Savory',
    textureProfile: 'Soft',
    glycemicIndex: 'High'
  },
  {
    id: 'ref-medu-vada-sambar',
    name: 'Medu Vada with Sambar',
    localName: 'Medu Vada Sambar',
    description: 'South Indian urad dal fritters served with lentil vegetable sambar.',
    primaryIngredient: 'Urad Dal',
    cuisine: 'South Indian',
    type: 'Breakfast',
    image: 'https://picsum.photos/seed/ref-medu-vada-sambar/400/400',
    macros: { protein: 9, carbs: 29, fat: 11, calories: 248 },
    ingredients: [
      { name: 'Urad Dal', quantity: '1 cup', category: 'Pantry' },
      { name: 'Onion', quantity: '1 small', category: 'Produce' },
      { name: 'Curry Leaves', quantity: '10 leaves', category: 'Produce' },
      { name: 'Toor Dal', quantity: '0.5 cup', category: 'Pantry' },
      { name: 'Tamarind', quantity: '1 tbsp', category: 'Pantry' }
    ],
    instructions: [
      'Grind soaked urad dal to a fluffy batter and shape it into vadas.',
      'Fry the vadas until crisp outside and airy inside.',
      'Serve them hot with a simmered sambar made from toor dal, vegetables, and tamarind.'
    ],
    tags: ['Vegetarian'],
    healthTags: ['High-Protein'],
    allergens: [],
    flavorProfile: 'Savory',
    textureProfile: 'Crisp',
    glycemicIndex: 'Medium'
  },
  {
    id: 'ref-pesarattu',
    name: 'Pesarattu',
    localName: 'Pesarattu',
    description: 'Andhra crepe made from soaked green moong dal, ginger, and green chilies.',
    primaryIngredient: 'Green Moong Dal',
    cuisine: 'Andhra',
    type: 'Breakfast',
    image: 'https://picsum.photos/seed/ref-pesarattu/400/400',
    macros: { protein: 12, carbs: 24, fat: 5, calories: 196 },
    ingredients: [
      { name: 'Green Moong Dal', quantity: '1.5 cups', category: 'Pantry' },
      { name: 'Ginger', quantity: '1 inch', category: 'Produce' },
      { name: 'Green Chili', quantity: '2', category: 'Produce' },
      { name: 'Onion', quantity: '1 medium', category: 'Produce' },
      { name: 'Cumin Seeds', quantity: '1 tsp', category: 'Spices' }
    ],
    instructions: [
      'Blend soaked moong dal with ginger, chili, cumin, and salt into a smooth batter.',
      'Spread the batter thinly on a hot pan and top with chopped onion if desired.',
      'Cook until crisp on both sides and serve with chutney or upma.'
    ],
    tags: ['Vegetarian', 'Vegan', 'Gluten-Free'],
    healthTags: ['High-Protein', 'Low GI'],
    allergens: [],
    flavorProfile: 'Savory',
    textureProfile: 'Crisp',
    glycemicIndex: 'Low'
  },
  {
    id: 'ref-bisibele-bath',
    name: 'Bisi Bele Bath',
    localName: 'Bisi Bele Bath',
    description: 'Karnataka rice, lentil, and vegetable one-pot meal finished with aromatic bisi bele spice.',
    primaryIngredient: 'Rice',
    cuisine: 'Karnataka',
    type: 'Lunch',
    image: 'https://picsum.photos/seed/ref-bisibele-bath/400/400',
    macros: { protein: 10, carbs: 46, fat: 9, calories: 292 },
    ingredients: [
      { name: 'Rice', quantity: '1 cup', category: 'Pantry' },
      { name: 'Toor Dal', quantity: '0.5 cup', category: 'Pantry' },
      { name: 'Carrot', quantity: '1 large', category: 'Produce' },
      { name: 'Beans', quantity: '1 cup', category: 'Produce' },
      { name: 'Tamarind', quantity: '1 tbsp', category: 'Pantry' }
    ],
    instructions: [
      'Cook rice and toor dal until soft and mashable.',
      'Simmer mixed vegetables with tamarind and bisi bele bath spice.',
      'Combine everything and finish with a ghee tempering of mustard, curry leaves, and cashews.'
    ],
    tags: ['Vegetarian'],
    healthTags: ['Balanced Meal'],
    allergens: ['Nuts'],
    flavorProfile: 'Tangy',
    textureProfile: 'Soft',
    glycemicIndex: 'Medium'
  },
  {
    id: 'ref-curd-rice',
    name: 'Curd Rice',
    localName: 'Thayir Sadam',
    description: 'South Indian comfort rice mixed with yogurt, milk, ginger, and a simple tempering.',
    primaryIngredient: 'Rice',
    cuisine: 'South Indian',
    type: 'Lunch',
    image: 'https://picsum.photos/seed/ref-curd-rice/400/400',
    macros: { protein: 7, carbs: 31, fat: 7, calories: 214 },
    ingredients: [
      { name: 'Cooked Rice', quantity: '3 cups', category: 'Pantry' },
      { name: 'Yogurt', quantity: '1.5 cups', category: 'Dairy' },
      { name: 'Milk', quantity: '0.25 cup', category: 'Dairy' },
      { name: 'Ginger', quantity: '1 tsp chopped', category: 'Produce' },
      { name: 'Mustard Seeds', quantity: '1 tsp', category: 'Spices' }
    ],
    instructions: [
      'Mash the cooked rice lightly while it is still warm.',
      'Mix in yogurt, milk, ginger, and salt until creamy.',
      'Finish with a mustard, curry leaf, and chili tempering and chill slightly before serving.'
    ],
    tags: ['Vegetarian', 'Gluten-Free'],
    healthTags: ['Cooling'],
    allergens: ['Dairy'],
    flavorProfile: 'Mild',
    textureProfile: 'Soft',
    glycemicIndex: 'Medium'
  },
  {
    id: 'ref-kadala-curry',
    name: 'Kadala Curry',
    localName: 'Kadala Curry',
    description: 'Kerala black chickpea curry cooked in a roasted coconut and spice gravy.',
    primaryIngredient: 'Black Chickpeas',
    cuisine: 'Kerala',
    type: 'Lunch',
    image: 'https://picsum.photos/seed/ref-kadala-curry/400/400',
    macros: { protein: 11, carbs: 28, fat: 10, calories: 246 },
    ingredients: [
      { name: 'Black Chickpeas', quantity: '2 cups cooked', category: 'Pantry' },
      { name: 'Fresh Coconut', quantity: '0.5 cup', category: 'Produce' },
      { name: 'Onion', quantity: '1 large', category: 'Produce' },
      { name: 'Tomato', quantity: '2 medium', category: 'Produce' },
      { name: 'Fennel Seeds', quantity: '0.5 tsp', category: 'Spices' }
    ],
    instructions: [
      'Roast coconut, fennel, and spices until deep brown and grind them to a paste.',
      'Cook onion and tomato into a masala base and stir in the coconut paste.',
      'Simmer the chickpeas in the gravy until thick and aromatic.'
    ],
    tags: ['Vegetarian', 'Vegan'],
    healthTags: ['High-Fiber'],
    allergens: [],
    flavorProfile: 'Savory',
    textureProfile: 'Soft',
    glycemicIndex: 'Low'
  },
  {
    id: 'ref-puttu-kadala',
    name: 'Puttu with Kadala Curry',
    localName: 'Puttu Kadala',
    description: 'Steamed cylinders of rice flour and coconut served with Kerala black chickpea curry.',
    primaryIngredient: 'Rice Flour',
    cuisine: 'Kerala',
    type: 'Breakfast',
    image: 'https://picsum.photos/seed/ref-puttu-kadala/400/400',
    macros: { protein: 10, carbs: 44, fat: 9, calories: 286 },
    ingredients: [
      { name: 'Rice Flour', quantity: '2 cups', category: 'Pantry' },
      { name: 'Fresh Coconut', quantity: '1 cup', category: 'Produce' },
      { name: 'Black Chickpeas', quantity: '2 cups cooked', category: 'Pantry' },
      { name: 'Onion', quantity: '1 medium', category: 'Produce' },
      { name: 'Curry Leaves', quantity: '10 leaves', category: 'Produce' }
    ],
    instructions: [
      'Moisten rice flour with salted water until it forms soft crumbs.',
      'Layer the flour and coconut in a puttu maker and steam until fluffy.',
      'Serve the puttu hot with a side of kadala curry or banana.'
    ],
    tags: ['Vegetarian', 'Vegan'],
    healthTags: ['High-Fiber'],
    allergens: [],
    flavorProfile: 'Mild',
    textureProfile: 'Soft',
    glycemicIndex: 'Medium'
  },
  {
    id: 'ref-idiyappam-kurma',
    name: 'Idiyappam with Vegetable Kurma',
    localName: 'Idiyappam Kurma',
    description: 'Steamed rice string hoppers paired with a lightly spiced coconut vegetable kurma.',
    primaryIngredient: 'Rice Flour',
    cuisine: 'Tamil',
    type: 'Breakfast',
    image: 'https://picsum.photos/seed/ref-idiyappam-kurma/400/400',
    macros: { protein: 7, carbs: 37, fat: 9, calories: 248 },
    ingredients: [
      { name: 'Rice Flour', quantity: '2 cups', category: 'Pantry' },
      { name: 'Carrot', quantity: '1 large', category: 'Produce' },
      { name: 'Beans', quantity: '1 cup', category: 'Produce' },
      { name: 'Coconut Milk', quantity: '1 cup', category: 'Pantry' },
      { name: 'Fennel Seeds', quantity: '0.5 tsp', category: 'Spices' }
    ],
    instructions: [
      'Steam pressed strands of rice dough until the idiyappam is soft and set.',
      'Cook mixed vegetables with onion, ginger, and fennel in a mild masala.',
      'Finish the kurma with coconut milk and serve it hot alongside the idiyappam.'
    ],
    tags: ['Vegetarian', 'Vegan'],
    healthTags: ['Light'],
    allergens: [],
    flavorProfile: 'Mild',
    textureProfile: 'Soft',
    glycemicIndex: 'Medium'
  },
  {
    id: 'ref-litti-chokha',
    name: 'Litti Chokha',
    localName: 'Litti Chokha',
    description: 'Bihari roasted wheat balls stuffed with sattu served with smoked eggplant and potato mash.',
    primaryIngredient: 'Sattu',
    cuisine: 'Bihari',
    type: 'Dinner',
    image: 'https://picsum.photos/seed/ref-litti-chokha/400/400',
    macros: { protein: 11, carbs: 39, fat: 10, calories: 298 },
    ingredients: [
      { name: 'Whole Wheat Flour', quantity: '2 cups', category: 'Pantry' },
      { name: 'Sattu', quantity: '1 cup', category: 'Pantry' },
      { name: 'Eggplant', quantity: '1 large', category: 'Produce' },
      { name: 'Potato', quantity: '2 medium', category: 'Produce' },
      { name: 'Mustard Oil', quantity: '2 tbsp', category: 'Pantry' }
    ],
    instructions: [
      'Prepare a firm wheat dough and fill it with a seasoned sattu stuffing.',
      'Bake or roast the litti until browned and cooked through.',
      'Serve with chokha made from roasted eggplant, potato, tomato, and mustard oil.'
    ],
    tags: ['Vegetarian'],
    healthTags: ['High-Fiber'],
    allergens: ['Gluten'],
    flavorProfile: 'Smoky',
    textureProfile: 'Dry',
    glycemicIndex: 'Medium'
  },
  {
    id: 'ref-dal-baati',
    name: 'Dal Baati',
    localName: 'Dal Baati',
    description: 'Rajasthani baked wheat rounds served with mixed lentil dal and ghee.',
    primaryIngredient: 'Whole Wheat Flour',
    cuisine: 'Rajasthani',
    type: 'Dinner',
    image: 'https://picsum.photos/seed/ref-dal-baati/400/400',
    macros: { protein: 13, carbs: 45, fat: 12, calories: 336 },
    ingredients: [
      { name: 'Whole Wheat Flour', quantity: '2 cups', category: 'Pantry' },
      { name: 'Toor Dal', quantity: '0.25 cup', category: 'Pantry' },
      { name: 'Moong Dal', quantity: '0.25 cup', category: 'Pantry' },
      { name: 'Chana Dal', quantity: '0.25 cup', category: 'Pantry' },
      { name: 'Ghee', quantity: '3 tbsp', category: 'Dairy' }
    ],
    instructions: [
      'Knead a stiff dough, shape into baati, and bake until crisp outside and cooked within.',
      'Pressure cook the mixed dals and simmer them with onion, tomato, and spices.',
      'Crack the baati open, add ghee, and serve with hot dal.'
    ],
    tags: ['Vegetarian'],
    healthTags: ['High-Protein'],
    allergens: ['Dairy', 'Gluten'],
    flavorProfile: 'Savory',
    textureProfile: 'Crisp',
    glycemicIndex: 'Medium'
  },
  {
    id: 'ref-dal-dhokli',
    name: 'Dal Dhokli',
    localName: 'Dal Dhokli',
    description: 'Gujarati comfort dish of spiced wheat dumplings simmered in sweet-sour toor dal.',
    primaryIngredient: 'Toor Dal',
    cuisine: 'Gujarati',
    type: 'Lunch',
    image: 'https://picsum.photos/seed/ref-dal-dhokli/400/400',
    macros: { protein: 12, carbs: 40, fat: 7, calories: 276 },
    ingredients: [
      { name: 'Toor Dal', quantity: '1 cup', category: 'Pantry' },
      { name: 'Whole Wheat Flour', quantity: '1 cup', category: 'Pantry' },
      { name: 'Tomato', quantity: '2 medium', category: 'Produce' },
      { name: 'Jaggery', quantity: '1 tsp', category: 'Pantry' },
      { name: 'Lemon Juice', quantity: '1 tbsp', category: 'Produce' }
    ],
    instructions: [
      'Cook the toor dal until soft and season it with turmeric, chili, jaggery, and lemon.',
      'Roll the wheat dough thin and cut it into diamond-shaped dhokli pieces.',
      'Simmer the dhokli in the dal until tender and finish with coriander.'
    ],
    tags: ['Vegetarian'],
    healthTags: ['Comfort Food'],
    allergens: ['Gluten'],
    flavorProfile: 'Tangy',
    textureProfile: 'Soft',
    glycemicIndex: 'Medium'
  },
  {
    id: 'ref-thepla',
    name: 'Methi Thepla',
    localName: 'Methi Thepla',
    description: 'Gujarati flatbread made with whole wheat flour, fenugreek leaves, yogurt, and spices.',
    primaryIngredient: 'Fenugreek Leaves',
    cuisine: 'Gujarati',
    type: 'Breakfast',
    image: 'https://picsum.photos/seed/ref-thepla/400/400',
    macros: { protein: 7, carbs: 28, fat: 7, calories: 214 },
    ingredients: [
      { name: 'Whole Wheat Flour', quantity: '2 cups', category: 'Pantry' },
      { name: 'Fenugreek Leaves', quantity: '1 cup', category: 'Produce' },
      { name: 'Yogurt', quantity: '2 tbsp', category: 'Dairy' },
      { name: 'Turmeric', quantity: '0.5 tsp', category: 'Spices' },
      { name: 'Cumin Powder', quantity: '1 tsp', category: 'Spices' }
    ],
    instructions: [
      'Knead the flour with chopped methi, yogurt, spices, and water into a soft dough.',
      'Roll small portions into thin discs.',
      'Cook the thepla on a hot tawa with a little oil until lightly speckled.'
    ],
    tags: ['Vegetarian'],
    healthTags: ['High-Fiber'],
    allergens: ['Dairy', 'Gluten'],
    flavorProfile: 'Savory',
    textureProfile: 'Soft',
    glycemicIndex: 'Medium'
  },
  {
    id: 'ref-kosha-mangsho',
    name: 'Kosha Mangsho',
    localName: 'Kosha Mangsho',
    description: 'Bengali slow-cooked mutton curry reduced to a dark, clinging masala.',
    primaryIngredient: 'Mutton',
    cuisine: 'Bengali',
    type: 'Dinner',
    image: 'https://picsum.photos/seed/ref-kosha-mangsho/400/400',
    macros: { protein: 29, carbs: 9, fat: 23, calories: 352 },
    ingredients: [
      { name: 'Mutton', quantity: '750 g', category: 'Protein' },
      { name: 'Onion', quantity: '3 large', category: 'Produce' },
      { name: 'Yogurt', quantity: '0.5 cup', category: 'Dairy' },
      { name: 'Garam Masala', quantity: '1 tsp', category: 'Spices' },
      { name: 'Mustard Oil', quantity: '3 tbsp', category: 'Pantry' }
    ],
    instructions: [
      'Marinate the mutton with yogurt, ginger-garlic, and spices.',
      'Brown onions deeply and cook the meat in mustard oil over medium heat.',
      'Slow-cook until the gravy turns dark, thick, and clingy.'
    ],
    tags: ['Non-Veg', 'High-Protein'],
    healthTags: ['High-Protein'],
    allergens: ['Dairy'],
    flavorProfile: 'Rich',
    textureProfile: 'Soft',
    glycemicIndex: 'Low'
  },
  {
    id: 'ref-bhapa-ilish',
    name: 'Bhapa Ilish',
    localName: 'Bhapa Ilish',
    description: 'Bengali hilsa fish steamed in a mustard, green chili, and yogurt paste.',
    primaryIngredient: 'Hilsa Fish',
    cuisine: 'Bengali',
    type: 'Lunch',
    image: 'https://picsum.photos/seed/ref-bhapa-ilish/400/400',
    macros: { protein: 24, carbs: 5, fat: 15, calories: 248 },
    ingredients: [
      { name: 'Hilsa Fish', quantity: '6 pieces', category: 'Protein' },
      { name: 'Mustard Seeds', quantity: '2 tbsp', category: 'Spices' },
      { name: 'Yogurt', quantity: '0.25 cup', category: 'Dairy' },
      { name: 'Green Chili', quantity: '4', category: 'Produce' },
      { name: 'Mustard Oil', quantity: '2 tbsp', category: 'Pantry' }
    ],
    instructions: [
      'Grind mustard seeds and chili with a little water into a smooth paste.',
      'Coat the fish in mustard paste, yogurt, salt, and mustard oil.',
      'Steam until the fish is just cooked and the sauce is fragrant.'
    ],
    tags: ['Non-Veg', 'Seafood'],
    healthTags: ['High-Protein'],
    allergens: ['Dairy'],
    flavorProfile: 'Pungent',
    textureProfile: 'Soft',
    glycemicIndex: 'Low'
  },
  {
    id: 'ref-prawn-sukka',
    name: 'Prawn Sukka',
    localName: 'Prawn Sukka',
    description: 'Coastal dry prawn masala tossed with roasted coconut, curry leaves, and spices.',
    primaryIngredient: 'Prawns',
    cuisine: 'Mangalorean',
    type: 'Dinner',
    image: 'https://picsum.photos/seed/ref-prawn-sukka/400/400',
    macros: { protein: 25, carbs: 7, fat: 12, calories: 238 },
    ingredients: [
      { name: 'Prawns', quantity: '500 g', category: 'Protein' },
      { name: 'Fresh Coconut', quantity: '0.5 cup', category: 'Produce' },
      { name: 'Onion', quantity: '1 medium', category: 'Produce' },
      { name: 'Curry Leaves', quantity: '10 leaves', category: 'Produce' },
      { name: 'Dry Red Chilies', quantity: '4', category: 'Spices' }
    ],
    instructions: [
      'Roast coconut and chilies and grind them with tamarind and spices.',
      'Cook onion and curry leaves, then add the masala paste.',
      'Toss in prawns and cook just until coated and tender.'
    ],
    tags: ['Non-Veg', 'Seafood'],
    healthTags: ['High-Protein'],
    allergens: ['Shellfish'],
    flavorProfile: 'Spicy',
    textureProfile: 'Dry',
    glycemicIndex: 'Low'
  },
  {
    id: 'ref-yakhni-pulao',
    name: 'Yakhni Pulao',
    localName: 'Yakhni Pulao',
    description: 'Fragrant rice cooked in a whole-spice meat stock known as yakhni.',
    primaryIngredient: 'Basmati Rice',
    cuisine: 'Kashmiri',
    type: 'Dinner',
    image: 'https://picsum.photos/seed/ref-yakhni-pulao/400/400',
    macros: { protein: 24, carbs: 48, fat: 13, calories: 386 },
    ingredients: [
      { name: 'Basmati Rice', quantity: '2 cups', category: 'Pantry' },
      { name: 'Mutton', quantity: '500 g', category: 'Protein' },
      { name: 'Yogurt', quantity: '0.5 cup', category: 'Dairy' },
      { name: 'Fennel Seeds', quantity: '1 tsp', category: 'Spices' },
      { name: 'Whole Spices', quantity: '1 tbsp', category: 'Spices' }
    ],
    instructions: [
      'Simmer the mutton with whole spices to make a clear aromatic stock.',
      'Saute the rice lightly in ghee and add the measured yakhni.',
      'Finish on low heat until the rice is fluffy and the meat is tender.'
    ],
    tags: ['Non-Veg', 'Festive'],
    healthTags: ['High-Protein'],
    allergens: ['Dairy'],
    flavorProfile: 'Aromatic',
    textureProfile: 'Soft',
    glycemicIndex: 'Medium'
  }
];

export default EXTRA_REFERENCE_DISHES;
