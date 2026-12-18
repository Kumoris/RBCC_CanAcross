import type { ScanData, ScannedDish } from './scanTypes'

const menu: [string, string, number][] = [
  ['虾饺', 'Har Gow', 28], ['叉烧包', 'BBQ Pork Buns', 18], ['艇仔粥', 'Sampan Congee', 22],
  ['豉油鸡', 'Soy Sauce Chicken', 38], ['干炒牛河', 'Stir-fried Beef Ho Fun', 32], ['双皮奶', 'Double Skin Milk Pudding', 16],
]
const dishes = menu.map(([nameZh, nameEn, price], i): ScannedDish => ({
  nameZh, nameEn, price, currency: 'CNY', needsReview: false,
  bbox: [165, 339 + i * 94, 825, 412 + i * 94],
}))
function food(index: number, info: Partial<ScannedDish>): ScanData {
  const { nameZh, nameEn } = dishes[index]
  return { imageType: 'food', sourceLanguage: null, dishes: [{
    nameZh, nameEn, cuisine: 'Cantonese | 粤菜', needsReview: false, ...info,
  }] }
}

export const samples: { title: string; image: string; data: ScanData }[] = [
  { title: 'Cantonese Restaurant Menu | 广式茶楼菜单', image: '/images/scan-menu.webp',
    data: { imageType: 'menu', sourceLanguage: 'zh', dishes } },
  { title: 'Cantonese Dim Sum | 广式点心', image: '/images/har-gow.webp',
    data: food(0, {
      description: 'A dim sum favorite with a delicate pleated wrapper around a shrimp filling. | 薄而透亮的褶皮包着鲜虾馅，是广式早茶的经典点心。',
      cookingMethods: ['Steaming | 清蒸'], flavor: 'Sweet shrimp, springy and silky | 鲜甜、弹嫩爽滑',
      visibleIngredients: ['Shrimp | 虾仁', 'Translucent wrapper | 半透明饺皮'],
      potentialHiddenIngredients: ['Pork fat | 猪油', 'Sesame oil | 芝麻油'],
    }) },
  { title: 'A Local Cantonese Dish | 经典粤菜', image: '/images/chow-fun.webp',
    data: food(4, {
      description: 'Wide rice noodles tossed with sliced beef over high heat. | 大火快炒的宽河粉配嫩牛肉片。',
      cookingMethods: ['Wok frying | 猛火快炒'], flavor: 'Savory, smoky and tender | 咸鲜嫩滑，带有镬气',
      visibleIngredients: ['Rice noodles | 河粉', 'Beef | 牛肉', 'Scallions | 葱'],
      potentialHiddenIngredients: ['Peanut oil | 花生油', 'Oyster sauce | 蚝油'],
    }) },
]
