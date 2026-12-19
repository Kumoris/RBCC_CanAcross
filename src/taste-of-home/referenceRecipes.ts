// Independent reference recipes for dishes with no equivalent in the Guangzhou
// snapshot. Keep only tags in the existing ingredient vocabulary. These are
// screening inputs, never a claim about a branch's recipe or supplier.
function reference(url: string, ingredients: string, possible = '', note?: { zh: string; en: string }) {
  return { url, ingredients: ingredients.split(' '), mayContain: possible ? possible.split(' ') : [], note }
}

export const references = {
  matzoSoup: reference('https://www.jewishfoodsociety.org/recipes/matzo-ball-soup-1',
    'wheat gluten egg chicken poultry_stock animal_stock onion leek carrot celery garlic cooking_oil root_vegetable'),
  challah: reference('https://www.chabad.org/recipes/recipe_cdo/aid/416607/jewish/Challah-I.htm',
    'wheat gluten yeast egg cooking_oil', 'sesame'),
  latkes: reference('https://www.chabad.org/recipes/recipe_cdo/aid/103032/jewish/Basic-Potato-Latke-Recipe.htm',
    'potato onion egg wheat gluten cooking_oil'),
  shakshuka: reference('https://www.chabad.org/recipes/recipe_cdo/aid/3510811/jewish/Classic-Israeli-Shakshuka.htm',
    'egg onion chili_pepper garlic cooking_oil', '', {
      zh: '参考做法是用番茄、甜椒和香料炖蛋。', en: 'The recipe poaches eggs in tomatoes, peppers and spices.' }),
  sufganiyot: reference('https://www.chabad.org/recipes/recipe_cdo/aid/776909/jewish/Sufganiyot.htm',
    'wheat gluten egg yeast cooking_oil', '', {
      zh: '参考做法使用果酱，其他馅料请另行确认。', en: 'The recipe uses jam. Check for other fillings.' }),
  bazargan: reference('https://www.jewishfoodsociety.org/recipes/bazergan-bulgur-and-tamarind-salad',
    'wheat gluten onion chili_pepper tree_nut almond_walnut_cashew cooking_oil', '', {
      zh: '参考做法使用碎小麦、罗望子和核桃。', en: 'The recipe uses bulgur, tamarind and walnuts.' }),
  jewishBrisket: reference('https://www.chabad.org/recipes/recipe_cdo/aid/658927/jewish/Brisket.htm',
    'beef onion garlic alcohol', '', {
      zh: '参考做法使用红酒，请向门店确认。', en: 'This recipe uses red wine. Check with the restaurant.' }),
  tahdig: reference('https://www.kosher.com/recipe/classic-tahdig-8201/',
    'egg cooking_oil', 'potato', {
      zh: '参考做法使用长粒米、鸡蛋和藏红花。', en: 'The recipe uses basmati rice, eggs and saffron.' }),
  kibbeh: reference('https://www.themediterraneandish.com/kibbeh-recipe/',
    'wheat gluten meat onion tree_nut cooking_oil', 'beef lamb_mutton', {
      zh: '参考做法使用碎小麦、松子和牛肉或羊肉。', en: 'The recipe uses bulgur, pine nuts and beef or lamb.' }),
  hummus: reference('https://www.bbcgoodfood.com/glossary/hummus-glossary', 'sesame cooking_oil', '', {
    zh: '参考做法使用鹰嘴豆、芝麻酱、柠檬和橄榄油。', en: 'The recipe uses chickpeas, tahini, lemon and olive oil.' }),
  flatbread: reference('https://shop.kingarthurbaking.com/content/class-pdfs/Bread-Baking-Basics-Workbook-King-Arthur-Baking.pdf#page=5', 'wheat gluten yeast cooking_oil'),
  tabbouleh: reference('https://www.bbcgoodfood.com/recipes/tabbouleh', 'wheat gluten scallion cooking_oil', '', {
    zh: '参考做法将碎小麦与欧芹、薄荷和番茄拌匀。', en: 'The recipe combines bulgur, parsley, mint and tomatoes.' }),
  singara: reference('https://www.vegrecipesofindia.com/singara-recipe/',
    'wheat gluten potato onion ginger chili_pepper cooking_oil', 'peanut'),
  tea: reference('https://www.giverecipe.com/turkish-tea/', 'caffeine'),
  ricePudding: reference('https://ozlemsturkishtable.com/2020/11/turkish-baked-rice-pudding-ozlem-turkish-table-apron-and-online-classes/', 'dairy'),
  brisket: reference('https://www.traeger.com/recipes/chef-brisket', 'beef garlic onion'),
  beefRibs: reference('https://www.traeger.com/cuts/beef/plate-short-ribs', 'beef bone_in'),
  lambRibs: reference('https://bbqhero.com/recipe/smoked-lamb-ribs/', 'lamb_mutton bone_in cooking_oil onion garlic chili_pepper'),
  grilledTuna: reference('https://www.bbcgoodfood.com/recipes/grilled-tuna-parsley-salad', 'fish cooking_oil', 'mustard onion'),
  grilledChops: reference('https://favorflav.com/en/new/kuzu-pirzola-seasoned-lamb-chops/',
    'lamb_mutton bone_in cooking_oil garlic'),
  lentilSoup: reference('https://www.themediterraneandish.com/turkish-lentil-soup/',
    'onion garlic carrot potato chili_pepper cooking_oil', '', {
      zh: '参考做法使用红扁豆和蔬菜汤，门店的汤底请另行确认。',
      en: 'The recipe uses red lentils and vegetable broth. Check the stock with staff.' }),
  mushrooms: reference('https://home.meishichina.com/recipe-246199.html', 'fungi chili_pepper'),
  coldChicken: reference('https://m.xiachufang.com/recipe/107492408/',
    'chicken scallion garlic ginger sichuan_peppercorn chili_pepper sesame_oil sesame soy_sauce soy fermented_vinegar doubanjiang chicken_powder', 'gluten wheat'),
  dryNoodles: reference('https://www.aksxw.com/sy/ly/202504/t20250429_28245324.html',
    'wheat gluten lamb_mutton onion chili_pepper chive garlic sesame cooking_oil', '', {
      zh: '采用新疆干煸炒面的参考做法，请确认用肉和芝麻。', en: 'Xinjiang-style recipe. Check the meat and sesame with staff.' }),
  friedMeat: reference('https://m.xiachufang.com/recipe/102887537/',
    'beef onion fungi egg chili_pepper scallion ginger garlic cooking_oil soy_sauce soy', 'wheat gluten'),
  // The published Xinjiang standard allows either beef or lamb.
  laghman: reference('https://www.aksxw.com/sy/rdxw/xj/202408/t20240830_23475392.html',
    'wheat gluten meat onion garlic chili_pepper sichuan_peppercorn fungi soy_sauce soy fermented_vinegar egg cooking_oil',
    'beef lamb_mutton'),
  kidney: reference('https://m.xiachufang.com/recipe/12972/', 'lamb_mutton offal kidney_heart_lung onion chili_pepper spirits_baijiu alcohol'),
  spicyTofu: reference('https://home.meishichina.com/recipe-532803.html',
    'soy soy_sauce doubanjiang oyster_sauce mollusc chicken_powder chili_pepper sichuan_peppercorn ginger garlic scallion',
    'gluten wheat'),
  creamSoup: reference('https://www.recipetineats.com/uploads/2014/08/Homemade-Condensed-Cream-of-Chicken-Soup-RecipeTin-Eats-1.pdf#page=1', 'poultry_stock animal_stock wheat gluten dairy onion garlic'),
  lambBall: reference('https://www.xiachufang.com/recipe/102200587/',
    'lamb_mutton egg scallion ginger soy soy_sauce sichuan_peppercorn cooking_oil', 'cooking_wine alcohol wheat gluten'),
  peppersEgg: reference('https://home.meishichina.com/recipe-498848.html', 'egg chili_pepper scallion ginger cooking_oil fermented_vinegar'),
  lambRack: reference('https://m.xiachufang.com/recipe/104635718/', 'lamb_mutton bone_in onion egg wheat gluten chili_pepper sichuan_peppercorn'),
  beefChowMein: reference('https://home.meishichina.com/recipe-656227.html', 'wheat gluten beef soy soy_sauce cooking_oil'),
  friedEgg: reference('https://m.xiachufang.com/recipe/106626101/', 'egg cooking_oil sichuan_peppercorn'),
  chickenPide: reference('https://petukbong.wordpress.com/2020/10/13/chicken-pide/',
    'wheat gluten yeast chicken dairy onion garlic fermented_vinegar', 'fish sesame'),
  offalSoup: reference('https://home.meishichina.com/recipe-427811.html',
    'lamb_mutton offal tripe_stomach liver blood scallion chicken_powder sichuan_peppercorn cilantro_coriander'),
  lambBun: reference('https://home.meishichina.com/recipe-260638.html', 'wheat gluten yeast lamb_mutton chili_pepper'),
  beefBun: reference('https://home.meishichina.com/recipe-270320.html', 'wheat gluten beef chili_pepper cilantro_coriander'),
  arabicRice: reference('https://feelgoodfoodie.net/recipe/lebanese-rice/', 'wheat gluten cooking_oil', 'dairy', {
    zh: '参考做法在米饭中加入小麦细面。', en: 'The recipe combines rice and wheat vermicelli.' }),
}
