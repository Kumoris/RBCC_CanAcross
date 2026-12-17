import type { Catalog, CrossContact, Restaurant } from '../../matching/types'

export const clearContact: CrossContact = { preparation: 'clear', utensils: 'clear', fryer: 'clear' }
export const notCertified: Restaurant['certifications'] = {
  halal: { status: 'not_certified', source: '[Mock] Venue response on halal certification' },
  kosher: { status: 'not_certified', source: '[Mock] Venue response on kosher certification' },
}

// Fictional branches. Images are illustrative assets from the original prototype.
export const additions: Catalog = {
  restaurants: [
    {
      id: 'saffron', mock: true, nameEn: '[Mock] Saffron Leaf', nameZh: '藏红花素坊',
      cuisineTags: ['indian'], cuisineCountries: ['IN'], cuisine: 'Indian', venueDietType: 'vegan',
      district: 'Tianhe', priceLevel: '¥¥', image: '/images/lotus.webp',
      certifications: {
        halal: { status: 'verified', restaurantId: 'saffron', source: '[Mock] SF-H' },
        kosher: { status: 'verified', restaurantId: 'saffron', source: '[Mock] SF-K' },
      },
      kitchenPractices: { checks: { meat_dairy_separation: 'verified' }, crossContact: clearContact },
      evidence: '[Mock] Saffron kitchen checklist',
    },
    {
      id: 'marigold', mock: true, nameEn: '[Mock] Marigold Kitchen', nameZh: '金盏花素厨',
      cuisineTags: ['indian'], cuisineCountries: ['IN'], cuisine: 'Indian', venueDietType: 'vegetarian',
      district: 'Liwan', priceLevel: '¥¥', image: '/images/willow.webp',
      certifications: notCertified, evidence: '[Mock] Lacto-ovo vegetarian venue',
    },
    {
      id: 'pepper', mock: true, nameEn: '[Mock] Pepper Courtyard', nameZh: '胡椒小院',
      cuisineTags: ['indian'], cuisineCountries: ['IN'], cuisine: 'Indian', venueDietType: 'regular',
      district: 'Yuexiu', priceLevel: '¥¥', image: '/images/hearth.webp',
      certifications: notCertified, kitchenPractices: { checks: { meat_dairy_separation: 'not_met' } },
      evidence: '[Mock] Pepper kitchen checklist',
    },
    {
      id: 'pearl', mock: true, nameEn: '[Mock] Pearl Arcade', nameZh: '珠廊小馆',
      cuisineTags: ['cantonese'], cuisineCountries: ['CN'], cuisine: 'Cantonese', venueDietType: 'regular',
      district: 'Liwan', priceLevel: '¥', image: '/images/jade.webp',
      certifications: { halal: { status: 'unknown' }, kosher: { status: 'unknown' } },
      evidence: '[Mock] Partial menu only',
    },
    {
      id: 'tide', mock: true, nameEn: '[Mock] Tide & Steam', nameZh: '潮汐蒸鲜',
      cuisineTags: ['cantonese', 'seafood'], cuisineCountries: ['CN'], cuisine: 'Seafood', venueDietType: 'regular',
      district: 'Haizhu', priceLevel: '¥¥¥', image: '/images/lantern.webp',
      certifications: notCertified, evidence: '[Mock] Seafood menu and shared fryer',
    },
    {
      id: 'mist', mock: true, nameEn: '[Mock] Mist Pavilion', nameZh: '云雾阁',
      cuisineTags: ['cantonese'], cuisineCountries: ['CN'], cuisine: 'Cantonese', venueDietType: 'unknown',
      district: 'Liwan', priceLevel: '¥¥', image: '/images/palm.webp', evidence: '[Mock] Listing only, no menu',
    },
  ],
  dishes: [
    {
      id: 'saffron-greens', mock: true, restaurantId: 'saffron', nameEn: 'Cumin Greens', nameZh: '孜然香菇小白菜',
      image: '/images/bok-choy.webp', ingredients: ['bok_choy', 'mushroom', 'cumin', 'salt'],
      cookingOil: ['rapeseed_oil'], cookingMethods: ['stir_fry'],
      ingredientStatus: 'complete', ingredientEvidence: '[Mock] SF recipe 1',
    },
    {
      id: 'saffron-sago', mock: true, restaurantId: 'saffron', nameEn: 'Mango Coconut Sago', nameZh: '芒果椰汁西米露',
      image: '/images/mango.webp', ingredients: ['mango', 'sago', 'coconut_milk', 'sugar'],
      ingredientStatus: 'complete', ingredientEvidence: '[Mock] SF recipe 2',
    },
    {
      id: 'marigold-pudding', mock: true, restaurantId: 'marigold', nameEn: 'Milk & Almond Custard', nameZh: '杏仁牛奶蛋羹',
      image: '/images/pudding.webp', ingredients: ['milk', 'almond', 'egg', 'sugar', 'red_bean'],
      allergens: ['milk', 'almond', 'egg'], crossContact: clearContact,
      ingredientStatus: 'complete', ingredientEvidence: '[Mock] MG recipe 1',
    },
    {
      id: 'pepper-chicken', mock: true, restaurantId: 'pepper', nameEn: 'Chilli Chicken', nameZh: '香辣鸡',
      image: '/images/chicken.webp', ingredients: ['chicken', 'chopped_chili', 'ginger', 'garlic', 'salt'],
      cookingOil: ['peanut_oil'], ingredientStatus: 'complete', ingredientEvidence: '[Mock] PC recipe 1',
    },
    {
      id: 'pepper-greens', mock: true, restaurantId: 'pepper', nameEn: 'Garlic Greens', nameZh: '蒜香芥兰',
      image: '/images/gai-lan.webp', ingredients: ['gai_lan', 'garlic', 'salt'], cookingOil: ['rapeseed_oil'],
      ingredientStatus: 'complete', ingredientEvidence: '[Mock] PC recipe 2',
    },
    {
      id: 'pearl-noodles', mock: true, restaurantId: 'pearl', nameEn: 'Wonton Soup', nameZh: '鲜汤云吞',
      image: '/images/wonton.webp', ingredients: ['wheat_flour', 'egg', 'shrimp'],
      ingredientStatus: 'incomplete', ingredientEvidence: '[Mock] Broth recipe missing',
    },
    {
      id: 'tide-fish', mock: true, restaurantId: 'tide', nameEn: 'Steamed Fish with House XO', nameZh: '秘制 XO 酱蒸鱼',
      image: '/images/fish.webp', ingredients: ['fish', 'ginger', 'scallion'], sauces: ['house_xo'],
      cookingMethods: ['steam'], crossContact: clearContact,
      ingredientStatus: 'complete', ingredientEvidence: '[Mock] TS recipe 1',
    },
    {
      id: 'tide-rice', mock: true, restaurantId: 'tide', nameEn: 'Crab & Shrimp Fried Rice', nameZh: '蟹肉虾仁炒饭',
      image: '/images/fried-rice.webp', ingredients: ['rice', 'egg', 'crab', 'shrimp', 'scallion'],
      cookingOil: ['rapeseed_oil'], mayContain: [{ ingredientId: 'peanut', reason: '[Mock] Optional garnish' }],
      crossContact: { ...clearContact, fryer: 'risk' },
      ingredientStatus: 'complete', ingredientEvidence: '[Mock] TS recipe 2',
    },
  ],
  ingredients: [
    { id: 'cumin', mock: true, nameEn: 'cumin', nameZh: '孜然', tags: ['cumin'], aliases: ['jeera'] },
    { id: 'almond', mock: true, nameEn: 'almond', nameZh: '杏仁', tags: ['almond', 'tree_nut'], aliases: ['扁桃仁'] },
    { id: 'crab', mock: true, nameEn: 'crab', nameZh: '蟹', tags: ['crab', 'crustacean', 'shellfish', 'seafood'] },
    { id: 'pork_gelatin', mock: true, nameEn: 'pork gelatin', nameZh: '猪源明胶', tags: ['pork_gelatin', 'pork_origin', 'animal_derivative'] },
    { id: 'house_xo', mock: true, nameEn: 'house XO', nameZh: '秘制 XO 酱', tags: ['seafood_sauce'], components: ['xo_sauce', 'ginger'] },
  ],
}
