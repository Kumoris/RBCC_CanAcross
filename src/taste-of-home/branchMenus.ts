import type { DiningSource, MenuEvidence } from './dining'
import type { references } from './referenceRecipes'

type Entry = { key: string; nameZh: string; nameEn: string } & (
  | { type: 'catalog'; expectedName: string }
  | { type: 'reference'; key: keyof typeof references }
  | { type: 'partial'; question: NonNullable<MenuEvidence['question']>; tags: string[] }
)
type PublicMenu = { branch: string; street: string; source: DiningSource; entries: Entry[] }

function gz(code: string, expectedName: string, nameEn: string, nameZh = expectedName): Entry {
  return { type: 'catalog', key: 'GZ_DISH_' + code, expectedName, nameZh, nameEn }
}
function ref(key: keyof typeof references, nameZh: string, nameEn: string): Entry {
  return { type: 'reference', key, nameZh, nameEn }
}
// A published dish can have an unknown filling, meat or broth. Known tags can
// rule it out, but these rows never qualify for standard recipe promotion.
function ask(key: string, nameZh: string, nameEn: string, zh: string, en: string, ...tags: string[]): Entry {
  return { type: 'partial', key, nameZh, nameEn, question: { zh, en }, tags }
}
const openRice = (url: string): DiningSource => ({ zh: '开饭喇 · 招牌菜', en: 'OpenRice · Signatures', url })
const trip = (url: string): DiningSource => ({ zh: '携程 · 菜品', en: 'Trip.com · Dishes', url })
const mixedGrill = (name = '烤肉拼盘') => ask('mixGrill', name, 'Mixed grill', '请确认肉类品种及腌料。', 'Which meats and marinades are used?')

// Publicly documented selections checked on 2026-12-18. A restaurant name,
// nearby venue or another outlet’s menu is never enough to add an item.
export const publicMenus: PublicMenu[] = [
  {
    branch: 'CHABAD', street: '华侨新村和平路31号',
    source: { zh: '广州 Chabad · 供餐', en: 'Chabad · Meals', url: 'https://chabadgz.com/the-restaurant/' },
    entries: [
      ask('sandwich', '三明治', 'Sandwich', '请确认当天的面包配料、馅料和酱汁。',
        'Please check today’s bread, filling and sauces.'),
    ],
  },
  {
    // The ISA newsletter describes this particular address, not the fair or
    // the Foshan restaurant. These are historical buffet items, not a live menu.
    branch: 'CHABAD', street: '华侨新村和平路31号',
    source: { zh: '爱莎校刊 · 2024 年自助餐', en: 'ISA · 2024 buffet', menuYear: 2024,
      url: 'https://it.isagzth.com/website/isaieg/pdf/weekly/35.pdf#page=6' },
    entries: [
      ref('matzoSoup', '无酵饼丸子汤', 'Matzo ball soup'),
      ref('challah', '哈拉面包', 'Challah'),
      ref('shakshuka', '番茄炖蛋', 'Shakshuka'),
      ref('latkes', '犹太土豆饼', 'Potato latkes'),
      ref('sufganiyot', '油炸甜甜圈', 'Sufganiyot'),
      ref('bazargan', '巴扎尔甘碎麦沙拉', 'Bazargan'),
      ref('jewishBrisket', '牛胸肉', 'Brisket'),
      ref('tahdig', '波斯锅巴饭', 'Tahdig'),
      ref('kibbeh', '炸肉馅麦球', 'Kibbeh'),
      ask('borekas', '布雷卡馅饼', 'Borekas', '请确认酥皮用油和馅料，包括是否含奶或肉。',
        'Please check the pastry fat and whether the filling contains dairy or meat.'),
      ask('kugel', '库格尔烤糕', 'Kugel', '请确认是面条、土豆还是其他做法，以及是否含蛋或奶。',
        'Is this made with noodles, potatoes or something else? Does it contain eggs or dairy?'),
      ask('rugelach', '犹太酥卷', 'Rugelach', '请确认面团和内馅是否含有坚果或奶类。',
        'Please check the dough and filling for nuts or dairy.', 'wheat', 'gluten'),
    ],
  },
  {
    branch: 'SALANDER_TERMINAL', street: '元岗横路16号',
    source: openRice(encodeURI('https://www.openrice.com/zh-cn/guangzhou/r-萨兰德新疆美食-五山-蒙古菜-清真食品-r10218500')),
    entries: [
      gz('2453', '碎肉抓饭', 'Minced meat pilaf'),
      gz('1995', '新疆烤包子', 'Xinjiang baked buns'),
      gz('1254', '精品手抓羊肉', 'Hand-served meat', '精品手抓肉'),
      gz('0155', '新疆炒米粉', 'Xinjiang stir-fried rice noodles'),
      ref('laghman', '过油肉拌面', 'Xinjiang noodles with stir-fried meat'),
      gz('1381', '椒麻鸡', 'Peppercorn chicken', '秘制椒麻鸡'),
    ],
  },
  {
    branch: 'HUYANG_DAGUAN', street: '大观中路385号',
    source: { zh: '大众点评 · 菜品图集', en: 'Dianping · Dish photos', url: 'https://www.dianping.com/shop/67703788/photos' },
    entries: [
      gz('0470', '烤羊肉串', 'Grilled lamb skewers'),
      gz('0218', '手抓羊肉', 'Hand-served lamb'),
      gz('0594', '烤包子', 'Baked buns'),
      gz('0200', '大盘鸡', 'Huyang big plate chicken', '胡杨大盘鸡'),
      ref('lambRack', '烤羊排', 'Roast lamb ribs'),
      gz('3246', '大拌菜', 'Mixed vegetable salad', '鲜蔬大拌菜'),
      gz('0518', '烤羊腿', 'Roast leg of lamb'),
      ref('offalSoup', '羊杂汤', 'Lamb offal soup'),
      gz('2164', '凉皮', 'Handmade cold noodles', '手工凉皮'),
      gz('1668', '新疆馕', 'Naan', '馕饼'),
      gz('3072', '自制酸奶', 'House plain yogurt', '自制原味酸奶'),
    ],
  },
  {
    branch: 'SILK_ROAD', street: '天河北路76号新疆大厦',
    source: { zh: '南方+ · 天河美食', en: 'Nanfang Daily · Tianhe', url: 'https://pc.nfnews.com/7587/12183689.html' },
    entries: [
      gz('0646', '新疆大盘鸡', 'Xinjiang big plate chicken'),
      ref('lambRack', '馕坑果木烤羊排', 'Wood-roasted lamb ribs'),
      gz('0155', '新疆炒米粉', 'Xinjiang stir-fried rice noodles'),
    ],
  },
  {
    branch: 'SILK_ROAD', street: '天河北路76号新疆大厦',
    source: { zh: '赛俩目 · 到店记录', en: 'Salaam AlyKum · Visit', url: 'https://salaamalykum.com/cn/article/4097' },
    entries: [
      gz('0037', '羊肉串', 'Maimaiti lamb skewers', '买买提羊肉串'),
      ask('chiliNoodles', '辣皮子肉拌面', 'Chili noodles with meat', '请确认用的肉和拌面酱料。',
        'Which meat and sauce are used?', 'wheat', 'gluten', 'chili_pepper'),
      ask('lambPot', '传统缸子肉', 'Lamb and radish pot', '请确认汤底和调味料。', 'Please check the broth and seasonings.',
        'lamb_mutton', 'bone_in', 'radish', 'animal_stock'),
      ask('honeyYogurt', '手工新疆酸奶', 'Xinjiang yogurt with raisins and honey', '请确认当天的配料及淋酱。',
        'Please check the toppings and syrup.', 'dairy', 'honey'),
    ],
  },
  {
    branch: 'ALMARAH', street: '广州大道中293号',
    source: openRice(encodeURI('https://www.openrice.com/zh/guangzhou/r-almarah阿爾馬拉阿拉伯餐廳-五羊新城-中東菜-r10544865')),
    entries: [
      ref('hummus', '鹰嘴豆泥', 'Hummus'),
      ref('creamSoup', '奶油鸡汤', 'Cream of chicken soup'),
      ask('chickenSkewer', '双味剑烤鸡', 'Two-flavor chicken skewers', '请确认两种腌料。', 'What is in each marinade?', 'chicken'),
      ref('chickenPide', '烤鸡皮德饼', 'Chicken pide'),
      mixedGrill(),
      ask('pide', '烤肉皮德饼', 'Meat pide', '请确认饼底和烤肉的成分。', 'Please check the dough and the meat filling.', 'wheat', 'gluten'),
    ],
  },
  {
    branch: 'SHAMO', street: '人民北路829-831号',
    source: openRice(encodeURI('https://www.openrice.com.cn/zh/guangzhou/r-新疆正宗沙漠玉石烤羊肉-北京路-燒烤-r8042786')),
    entries: [
      gz('0037', '羊肉串', 'Lamb skewers'),
      ref('kidney', '羊腰子', 'Grilled lamb kidney'),
      ref('mushrooms', '烤香菇', 'Grilled shiitake mushrooms'),
      gz('1668', '新疆馕', 'Grilled naan', '烤馕'),
      ask('onionLamb', '青椒洋葱羊肉串', 'Lamb skewers with green pepper and onion',
        '请确认调味料及用油。', 'Please check the seasoning and oil.', 'lamb_mutton', 'onion', 'chili_pepper'),
      gz('0278', '牛肉串', 'Beef skewers'),
    ],
  },
  {
    branch: 'MEILI', street: '东华西路141号',
    source: openRice(encodeURI('https://www.openrice.com/zh-cn/guangzhou/r-梅里马帮菜馆-农讲所-滇菜-云南-r10205810')),
    entries: [
      ask('duckEgg', '鸭蛋三剁', 'Minced stir-fry with duck egg', '请确认是否有肉末及其来源。',
        'Does this contain minced meat? If so, which meat?', 'egg'),
      ask('linCang', '临沧小炒鸡', 'Lincang stir-fried chicken', '请确认炒制用油和调味料。',
        'Please check the oil and seasonings.', 'chicken'),
      ref('coldChicken', '花椒凉拌鸡', 'Cold chicken with Sichuan pepper'),
      ask('hamVegetables', '铜锅火腿杂菜', 'Vegetables with ham', '请确认火腿的原料与汤底。',
        'Please check the meat used for the ham and the stock.', 'meat'),
      ask('pepperHam', '青椒火腿炒', 'Green pepper and ham stir-fry', '请确认火腿由哪种肉制成。',
        'What meat is the ham made from?', 'meat', 'chili_pepper'),
      ask('riceNoodles', '腾冲炒饵丝', 'Tengchong stir-fried rice noodles', '请确认配肉和炒制用油。',
        'Please check the meat and cooking oil.'),
    ],
  },
  {
    branch: 'BARAKAH', street: '三元里大道411号',
    source: { zh: '餐厅动态 · Restaurants10', en: 'Restaurant post · Restaurants10', url: 'https://www.restaurants10.com/CN/Guangzhou/810630158791443/AL-Barakah-Restaurant---HALAL-Foods-in-Guangzhou%2C-China' },
    entries: [ref('singara', '孟加拉炸角', 'Bengali singara')],
  },
  {
    branch: 'SALANDER_XIHUA', street: '西华路523号',
    source: openRice(encodeURI('https://www.openrice.com.cn/zh-cn/guangzhou/r-萨兰德新疆美食-陈家祠-蒙古菜-清真食品-r10193372')),
    entries: [
      ref('laghman', '过油肉拌面', 'Xinjiang noodles with stir-fried meat'),
      gz('2453', '碎肉抓饭', 'Minced meat pilaf'),
      gz('0155', '新疆炒米粉', 'Xinjiang stir-fried rice noodles'),
      gz('0037', '羊肉串', 'Lamb skewers'),
      gz('0331', '羊肉汤', 'Lamb soup'),
      gz('1254', '精品手抓羊肉', 'Hand-served meat', '精品手抓肉'),
    ],
  },
  {
    branch: 'HONGHUI', street: '环市中路301-303号',
    source: openRice(encodeURI('https://www.openrice.com.cn/zh-cn/guangzhou/r-清真弘汇西餐厅-小北-中东菜-r4874549')),
    entries: [
      ref('arabicRice', '阿拉伯米饭', 'Arabic rice'),
      ref('grilledTuna', '烤金枪鱼', 'Grilled tuna'),
      ask('lambHummus', '呼穆斯羊肉', 'Hummus with lamb', '请确认芝麻酱和羊肉的调味料。',
        'Please check the tahini and lamb seasoning.', 'lamb_mutton'),
      mixedGrill('混合烤肉'),
      gz('0057', '羊排', 'French-cut lamb chops', '法式羊排'),
    ],
  },
  {
    branch: 'BAGHDAD', street: '建设六马路29号',
    source: { zh: 'Guangzhou Insider · 探店', en: 'Guangzhou Insider · Visit', url: encodeURI('https://guangzhouinsider.info/food/baghdad-بغداد-巴格达餐厅/') },
    entries: [
      ref('flatbread', '阿拉伯大饼', 'Arabic flatbread'),
      ref('hummus', '鹰嘴豆泥', 'Hummus'),
      mixedGrill('烤肉'),
      ask('salad', '柑橘风味沙拉', 'Salad with citrus', '请确认沙拉酱和配料。', 'Please check the dressing and toppings.'),
    ],
  },
  {
    branch: 'SULTAN', street: '环市东路367号',
    source: trip('https://you.ctrip.com/food/152/5324559.html'),
    entries: [
      gz('0349', '烤鸡翅', 'Grilled chicken wings'),
      ask('meatRice', '什锦烤肉拌饭', 'Mixed grill with rice', '请确认肉类、腌料和米饭用的汤底。',
        'Please check the meats, marinades and rice stock.'),
      gz('3072', '自制酸奶', 'Turkish yogurt', '土耳其酸奶'),
      ask('pizza', '披萨', 'Pizza', '请确认饼底和所选配料。', 'Please check the crust and toppings.'),
      ask('cheesePie', '干酪馅饼', 'Cheese pie', '请确认饼皮和干酪的配料。', 'Please check the dough and cheese.', 'dairy'),
      ask('coffee', '咖啡', 'Coffee', '请确认是否加入奶类或其他配料。', 'Does this include milk or other additions?', 'caffeine'),
      ref('hummus', '鹰嘴豆泥', 'Hummus'),
      gz('0519', '烤牛肉', 'Herb-grilled beef', '香草烤牛肉'),
      mixedGrill(),
      ref('tea', '土耳其红茶', 'Turkish black tea'),
      ref('ricePudding', '米饭布丁', 'Turkish rice pudding'),
      ref('grilledChops', '烤羊排', 'Grilled lamb chops'),
      ref('lentilSoup', '扁豆汤', 'Turkish lentil soup'),
      ask('special', '苏坦特色烧烤', 'Sultan signature barbecue', '请确认所用肉类和腌料。', 'Which meats and marinades are used?'),
      ask('thinBread', '薄饼', 'Thin flatbread', '请确认饼皮成分和用油。', 'Please check the flour and oil used.'),
      ask('puff', '匍匐面包', 'Puff bread', '请确认面包中是否含蛋、奶或芝麻。',
        'Please check the bread for eggs, dairy or sesame.', 'wheat', 'gluten'),
      ask('bakedPie', '土耳其烤馅饼', 'Turkish baked pie', '请确认当天的馅料和饼皮用油。',
        'Please check today’s filling and the fat in the dough.', 'wheat', 'gluten'),
      ask('mevlana', '美拉娜馅饼', 'Mevlana pide', '请确认馅料中肉类和奶酪的使用情况。',
        'Does the filling include meat or cheese?', 'wheat', 'gluten'),
    ],
  },
  {
    branch: 'XIXINGJIA', street: '小北路260号',
    source: openRice(encodeURI('https://www.openrice.com/zh-cn/guangzhou/r-西行家新疆转转小火锅-小北-蒙古菜-火锅-r10456641')),
    entries: [
      ask('cumin', '新疆孜然牛油锅', 'Xinjiang cumin and beef tallow hotpot',
        '请确认锅底和复合调料。', 'Please check the stock and spice blend.', 'beef_fat', 'animal_fat'),
      ask('mushrooms', '祁连山野黄菇菌锅', 'Qilian mushroom hotpot',
        '请确认是否使用肉汤或海鲜调味料。', 'Does this use meat stock or seafood seasonings?', 'fungi'),
      ask('tomato', '天山大个番茄锅', 'Tianshan tomato hotpot', '请确认番茄锅的汤底和用油。', 'Please check the stock and oil.'),
      ask('yak', '高原牦牛油锅', 'Yak tallow hotpot', '请确认锅底和复合调料。', 'Please check the stock and spice blend.', 'animal_fat'),
      ask('lamb', '肥羊卷', 'Sliced lamb', '请确认是否为原切羊肉，并选择合适的锅底。',
        'Please check whether this is pure lamb and confirm the broth.', 'lamb_mutton'),
      ref('lambBall', '羊肉丸', 'Lamb meatballs'),
    ],
  },
  {
    branch: 'XIXINGJIA', street: '小北路260号',
    source: { zh: '清真网 · 团购菜品', en: 'Qingzhen · Meal deal', url: 'https://www.qingzhen.com/37817.html' },
    entries: [
      ask('freshBeef', '鲜切嫩牛肉', 'Fresh-cut beef', '请确认嫩肉处理及火锅汤底。',
        'Please check how the beef was tenderized and which broth is used.', 'beef'),
    ],
  },
  {
    branch: 'MAXIAOHUO_HUANSHI', street: '环市东路418号',
    source: openRice(encodeURI('https://tw.openrice.com/zh-cn/guangzhou/r-马小火清真原汤牛肉拉面-黄花岗-粉-面-米线-r7738265')),
    entries: [
      gz('0032', '牛肉面', 'Noodles with sliced beef', '大片牛肉拉面'),
      gz('2952', '二细手工牛肉拉面', 'Thin hand-pulled beef noodles'),
      gz('0037', '羊肉串', 'Lamb skewers'),
      ask('bun', '马小火烤包', 'Ma Xiaohuo baked bun', '请确认馅料和面团配方。', 'Please check the filling and dough.'),
      gz('1320', '新疆手抓饭', 'Xinjiang pilaf'),
      ask('skewers', '马小火红柳木烤串', 'Ma Xiaohuo tamarisk skewers', '请确认肉类品种与腌料。', 'Which meat and marinade are used?'),
    ],
  },
  {
    branch: 'YAOBAI', street: '宝汉直街89号',
    source: { zh: '清真网 · 团购菜品', en: 'Qingzhen · Meal deal', url: 'https://www.qingzhen.com/55796.html' },
    entries: [gz('0027', '烤鱼', 'Kiln-grilled fish', '窑炉烤鱼')],
  },
  {
    branch: 'YIBOER', street: '下塘西路38号',
    source: { zh: 'SMT · 门店特色', en: 'SMT · Specialty', url: 'https://smt.smtd.ai/china-guide/6787' },
    entries: [gz('0646', '新疆大盘鸡', 'Shawan big plate chicken', '新疆沙湾大盘鸡')],
  },
  {
    branch: 'YIBOER', street: '下塘西路38号',
    source: { zh: '清真网 · 食客记录', en: 'Qingzhen · Diner reports', url: 'https://www.qingzhen.com/55309.html' },
    entries: [
      ref('dryNoodles', '干煸面', 'Dry-fried noodles'),
      ref('friedMeat', '过油肉', 'Xinjiang stir-fried meat'),
      ask('mixedNoodles', '拌面', 'Mixed noodles', '请确认拌面的配菜、肉类及酱汁。',
        'Please check the noodle toppings, meat and sauce.', 'wheat', 'gluten'),
    ],
  },
  {
    branch: 'YIMAIER', street: '新港西路83号',
    source: { zh: '清真网 · 团购及食客记录', en: 'Qingzhen · Deal & reviews', url: 'https://www.qingzhen.com/51995.html' },
    entries: [
      gz('0130', '兰州牛肉面', 'Hand-pulled beef noodles', '牛肉拉面'),
      gz('0037', '羊肉串', 'Lamb skewers'),
      gz('0287', '刀削面', 'Knife-cut noodles'),
    ],
  },
  {
    branch: 'XIBEI_PAZHOU', street: '美居北街77号',
    source: openRice(encodeURI('https://www.openrice.com.cn/zh-cn/guangzhou/r-西北印象手工牛肉面-琶洲-清真食品-r10193654')),
    entries: [
      gz('3072', '自制酸奶', 'Lanzhou house yogurt', '兰州手工酸奶'),
      gz('0032', '牛肉面', 'Signature beef noodles', '招牌牛肉面'),
      gz('1910', '牛肉饺子', 'Beef dumplings', '牛肉饺子'),
      ref('beefChowMein', '牛肉炒面', 'Stir-fried beef noodles'),
      ask('coldNoodles', '牛肉凉面', 'Cold beef noodles', '请确认凉拌汁和面条配料。',
        'Please check the dressing and noodles.', 'beef'),
    ],
  },
  {
    branch: 'NANTIAN', street: '南田路796号',
    source: { zh: 'SMT · 门店特色', en: 'SMT · Specialty', url: 'https://smt.smtd.ai/china-guide/12936' },
    entries: [gz('0130', '兰州牛肉面', 'Lanzhou beef noodles')],
  },
  {
    branch: 'OTANTIK', street: '西湾路149号',
    source: { zh: 'HalaGZ · 荔湾店', en: 'HalaGZ · Liwan', url: 'https://halagz.com/en/otantik-restaurant-liwan-branch/' },
    entries: [
      ref('hummus', '鹰嘴豆泥', 'Hummus'),
      ref('tabbouleh', '欧芹小麦沙拉', 'Tabbouleh'),
      ask('kebab', '土耳其烤肉串', 'Kebab', '请确认肉类品种、腌料和配菜。', 'Which meat, marinade and sides are used?'),
      ask('doner', '土耳其旋转烤肉', 'Döner', '请确认肉类品种、酱料和搭配的面饼。', 'Please check the meat, sauces and bread.'),
    ],
  },
  {
    branch: 'SMOKEHOUSE', street: '西湾路152号',
    source: { zh: 'HalaGZ · 烟熏肉', en: 'HalaGZ · Smoke house', url: 'https://halagz.com/en/maidina-smoke-house/' },
    entries: [
      ref('brisket', '烟熏牛胸肉', 'Smoked beef brisket'),
      ref('beefRibs', '烟熏牛肋排', 'Smoked beef ribs'),
      ref('lambRibs', '烟熏羊肋排', 'Smoked lamb ribs'),
    ],
  },
  {
    branch: 'MASHAOHUO', street: '青蓝街28号创智园',
    source: { zh: '清真网 · 团购菜品', en: 'Qingzhen · Meal deal', url: 'https://www.qingzhen.com/50079.html' },
    entries: [ref('dryNoodles', '干煸炒面', 'Dry-fried noodles')],
  },
  {
    branch: 'HUALONG', street: '工业四路52号',
    source: trip('https://you.ctrip.com/food/guangzhou152/16570930-dianping.html'),
    entries: [
      ref('lambBun', '羊肉夹馍', 'Lamb flatbread sandwich'),
      ref('beefBun', '牛肉夹馍', 'Beef flatbread sandwich'),
      ref('peppersEgg', '青椒炒蛋', 'Scrambled eggs with green pepper'),
      ref('friedEgg', '煎蛋', 'Fried egg'),
      gz('0032', '牛肉面', 'Hand-pulled beef noodles', '牛肉拉面'),
      gz('0785', '凉拌牛肉', 'Cold dressed beef'),
      gz('2828', '凉拌土豆丝', 'Shredded potato salad'),
      gz('3155', '炒生菜', 'Stir-fried lettuce'),
      ask('chicken', '红烧鸡块', 'Red-braised chicken', '请确认红烧汁和料酒。', 'Please check the braising sauce and cooking wine.', 'chicken'),
      ask('potatoRice', '土豆牛肉盖浇饭', 'Beef and potatoes over rice',
        '请确认调味料和汤汁。', 'Please check the seasonings and stock.', 'potato', 'beef'),
      ask('beefRice', '葱爆牛肉盖浇饭', 'Scallion beef over rice',
        '请确认调味料和用油。', 'Please check the seasonings and oil.', 'scallion', 'beef'),
      ask('lambRice', '葱爆羊肉盖浇饭', 'Scallion lamb over rice',
        '请确认调味料和用油。', 'Please check the seasonings and oil.', 'scallion', 'lamb_mutton'),
      ask('braisedBeef', '红烧牛肉盖浇饭', 'Braised beef over rice',
        '请确认红烧汁和料酒。', 'Please check the braising sauce and cooking wine.', 'beef'),
      ask('pepperEggRice', '青椒炒蛋盖浇饭', 'Egg and green pepper over rice',
        '请确认浇汁和炒制用油。', 'Please check the sauce and oil.', 'egg', 'chili_pepper'),
      ask('garlicScapes', '蒜苔炒肉', 'Stir-fried meat with garlic scapes',
        '请确认肉类品种和调味料。', 'Which meat and seasonings are used?', 'meat', 'five_pungent'),
      ask('mushroomMeat', '蘑菇炒肉', 'Stir-fried meat with mushrooms',
        '请确认肉类品种和调味料。', 'Which meat and seasonings are used?', 'meat', 'fungi'),
      ask('mushroomRice', '蘑菇炒肉盖浇饭', 'Meat and mushrooms over rice',
        '请确认肉类品种和浇汁。', 'Which meat and sauce are used?', 'meat', 'fungi'),
      ask('woodEar', '木耳炒肉', 'Stir-fried meat with wood ear mushrooms',
        '请确认肉类品种和调味料。', 'Which meat and seasonings are used?', 'meat', 'fungi'),
      ask('onionMeat', '洋葱炒肉', 'Stir-fried meat with onion',
        '请确认肉类品种和调味料。', 'Which meat and seasonings are used?', 'meat', 'onion'),
    ],
  },
  {
    branch: 'SHANGPIN', street: '敏捷尚品国际129号',
    source: trip('https://us.trip.com/restaurant/china/guangzhou/detail/restaurant-133568275/'),
    entries: [
      gz('0277', '牛肉汤', 'Beef soup'),
      ref('spicyTofu', '麻辣豆腐', 'Spicy Sichuan tofu'),
    ],
  },
  {
    branch: 'FENGSHEN', street: '风神大道10号104',
    source: { zh: '清真网 · 食客记录', en: 'Qingzhen · Diner reports', url: 'https://www.qingzhen.com/70727.html' },
    entries: [
      gz('0042', '拉面', 'Hand-pulled noodles'),
      gz('0459', '凉面', 'Cold noodles'),
    ],
  },
  {
    branch: 'XINTANG', street: '新塘大道中32号',
    source: { zh: '清真网 · 食客记录', en: 'Qingzhen · Diner reports', url: 'https://www.qingzhen.com/74622.html' },
    entries: [
      gz('0042', '拉面', 'Hand-pulled noodles'),
      gz('0200', '大盘鸡', 'Big plate chicken'),
    ],
  },
]
