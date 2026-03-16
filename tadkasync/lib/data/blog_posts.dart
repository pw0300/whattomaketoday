import '../models/models.dart';

const authorChef = BlogAuthor(
  name: "Chef Diya",
  avatar:
      "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=100&h=100&fit=crop",
);

const List<BlogPost> sampleBlogPosts = [
  BlogPost(
    id: '1',
    slug: 'high-protein-vegetarian-indian-diet',
    title: "The Protein Myth: How to Hit 30g Per Meal as an Indian Vegetarian",
    excerpt:
        "Tired of hearing 'Indian food is just carbs'? Here is the science-backed guide to building muscle without eating chicken.",
    coverImage:
        "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=800&auto=format&fit=crop&q=60",
    author: authorChef,
    date: "2024-03-20",
    readTime: "7 min read",
    tags: ["Health", "Protein", "Vegetarian"],
    views: 34200,
    content: """
# High Protein Vegetarian Nutrition

A standard Indian thali is delicious, but often unbalanced: Rice (Carbs), Roti (Carbs), Aloo Gobi (Carbs + Fat), and a watery Dal (mostly water + negligible protein). If you are trying to build muscle or manage insulin, this ratio works against you.

## The Solution: The 'Protein First' Plate

You don't need to eat boiled tofu. You need to prioritize these three ingredients:

### 1. Soya Chunks (The Vegetarian Meat)
**52g Protein per 100g.** This is the king. It has more protein than chicken breast. The secret? Boil them with salt, squeeze ALL the water out, then roast them until crispy before adding to your gravy. It changes the texture from 'sponge' to 'meat'.

### 2. Paneer (Casein Power)
**18g Protein per 100g.** Paneer is slow-digesting casein protein, perfect for keeping you full. Stop frying it deep-brown; lightly pan-sear it to keep the protein structure intact. *Swap: Use Low-fat milk to make paneer if calories are a concern.*

### 3. Greek Yogurt / Hung Curd
**10g Protein per 100g.** Dahi keeps your gut healthy, but Hung Curd packs a protein punch. Use it as a marinade for 'Tandoori Gobi' or mix it into your dal to make it creamy without cream.

## Action Step: The Breakfast Swap
Tomorrow morning, do not eat Poha or Upma (mostly carbs). Eat **Paneer Bhurji** or a **Besan Chilla (Chickpea Flour Pancake)** with added grated tofu. You will start your day with 20g of protein instead of 5g.
""",
  ),
  BlogPost(
    id: '2',
    slug: 'why-your-curry-tastes-bland',
    title: "5 Reasons Your Homemade Curry Tastes 'Flat' (And How to Fix It)",
    excerpt:
        "You used all the spices, but it still tastes like spiced water. Here is the restaurant chemistry you are missing.",
    coverImage:
        "https://images.unsplash.com/photo-1565557623262-b51c2513a641?w=800&auto=format&fit=crop&q=60",
    author: authorChef,
    date: "2024-03-18",
    readTime: "6 min read",
    tags: ["Cooking Technique", "Flavor", "Troubleshooting"],
    views: 28900,
    content: """
# Flavor Development in Indian Curries

Nothing ruins a dish faster than the dusty, raw taste of coriander powder that hasn't been cooked out. If your curry tastes 'powdery' or 'flat', you likely skipped the most crucial step: **Bhunai** (Sautéing).

## The 3 Fixes

### 1. The Oil Separation Rule
When you cook your onion-tomato masala, you cannot stop when it 'looks cooked'. You must cook it until the oil visibly separates from the paste and oozes out the sides. This visual cue tells you the water is gone and the flavors have concentrated. If you don't see oil, keep cooking.

### 2. Salt Timing is Everything
Add salt **when you add the tomatoes**. Salt draws moisture out of the vegetable cells, helping them break down into a sauce rather than staying as chopped chunks. This creates that thick, luscious gravy texture.

### 3. The 'Tadka' Finish
Restaurants often do a 'double tadka'. They cook the dish, and then right before serving, they pour almost-smoking oil with chili and cumin over the top. This hits your nose before the food hits your tongue.

## Action Step: The 'Oil Test'
Next time you make a base gravy, do not add a drop of water until you see the oil separate from the masala. It might take 7-10 minutes longer than you think. Wait for it. The flavor difference is worth the wait.
""",
  ),
  BlogPost(
    id: '3',
    slug: 'indian-meal-prep-guide',
    title: "The 'Bhuna Masala' Hack: Cook 5 Dinners in 1 Hour",
    excerpt:
        "Restaurants don't cook everything from scratch when you order. They use a master gravy. Now, so can you.",
    coverImage:
        "https://images.unsplash.com/photo-1606491956689-2ea866880c84?w=800&auto=format&fit=crop&q=60",
    author: authorChef,
    date: "2024-03-15",
    readTime: "8 min read",
    tags: ["Meal Prep", "Time Saving", "Hacks"],
    views: 41000,
    content: """
# Efficient Indian Meal Prep

Peeling garlic, chopping onions, and reducing tomatoes takes 20 minutes for every single meal. If you cook 5 nights a week, that's 100 minutes just spent chopping onions.

## The Solution: One Gravy to Rule Them All

Restaurants make huge pots of 'Bhuna Masala' (Onion-Tomato Paste) in the morning. When you order Chana Masala, they take a scoop of paste, add chickpeas and water, and it's done in 5 minutes. When you order Paneer Butter Masala, they take the same paste, add cream and paneer.

### The Master Ratio
- 4 Cups Chopped Onions
- 2 Cups Chopped Tomatoes
- 1/2 Cup Ginger-Garlic Paste
- SPICES: Turmeric, Coriander, Chili Powder, Garam Masala.

Cook this down until it is a dark, thick paste (remember the oil separation rule!). Cool it. Store it in a jar.

## Action Step: Sunday 1-Hour Prep
This Sunday, make a triple batch of Bhuna Masala. Freeze it in an ice cube tray. On Tuesday night at 7 PM, pop 3 cubes into a pan, throw in a can of chickpeas and some water. You will have a slow-cooked tasting dinner in 8 minutes flat.
""",
  ),
  BlogPost(
    id: '4',
    slug: 'iron-deficiency-trap',
    title: 'The Silent Energy Killer: Iron Deficiency in Indian Women',
    excerpt: 'Why drinking Chai with your meal is stealing your energy.',
    date: 'Jan 14, 2026',
    readTime: '4 min read',
    coverImage:
        "https://images.unsplash.com/photo-1540348563548-edae0cc0662d?w=800&auto=format&fit=crop&q=60",
    author: authorChef,
    tags: ['Health', 'Women', 'Wellness'],
    views: 31200,
    content: """
# Feeling tired at 3 PM?

It might not be lack of sleep. It might be your lunch.
For Indian vegetarians, getting iron is hard (plant iron is harder to absorb). But we make it harder.

## The Enemy: Tannins
Do you have a cup of Chai or Coffee immediately after lunch?
**Stop.**
The tannins in tea block iron absorption by up to 60%.

## The Hero: Vitamin C
Squeeze a lemon on your Poha. Eat an orange with your lunch. Vitamin C *triples* iron absorption. This one habit can change your energy levels in a week.
""",
  ),
];
