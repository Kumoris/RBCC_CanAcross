import type { Dish } from '../../matching/types'

// Discover previews only. Keep these out of the shared menu and ranking data.
const prices: Record<string, [yuan: number, unitEn: string, unitZh: string]> = {
  'jade/rolls': [18, '1 plate', '1 份'],
  'jade/sesame-balls': [12, '3 pcs', '3 个'],
  'jade/pork-buns': [16, '3 pcs', '3 个'],
  'palm/chicken': [48, 'Half chicken', '半只'],
  'palm/douhua': [10, '1 bowl', '1 碗'],
  'willow/pudding': [15, '1 bowl', '1 碗'],
  'willow/tarts': [12, '3 pcs', '3 个'],
  'lotus/har-gow': [28, '4 pcs', '4 个'],
  'lotus/fish': [88, 'Whole fish', '1 条'],
  'lotus/fried-rice': [38, '1 plate', '1 份'],
  'hearth/edamame-chicken': [52, '1 pot', '1 煲'],
  'hearth/chow-fun': [32.5, '1 plate', '1 份'],
  'oak/gai-lan': [22, '1 plate', '1 份'],
  'oak/turnip-cake': [16, '3 pcs', '3 件'],
  'lantern/congee': [15, '1 bowl', '1 碗'],
  'lantern/wonton': [20, '1 bowl', '1 碗'],
  'diner/bok-choy': [24, '1 plate', '1 份'],
  'diner/mango': [18, '1 bowl', '1 碗'],
  'saffron/saffron-greens': [26, '1 plate', '1 份'],
  'saffron/saffron-sago': [18, '1 bowl', '1 碗'],
  'marigold/marigold-pudding': [16, '1 bowl', '1 碗'],
  'pepper/pepper-chicken': [46, '1 plate', '1 份'],
  'pepper/pepper-greens': [22, '1 plate', '1 份'],
  'pearl/pearl-noodles': [14, '1 bowl', '1 碗'],
  'tide/tide-fish': [108, 'Whole fish', '1 条'],
  'tide/tide-rice': [48, '1 plate', '1 份'],
}

export function previewPrice(dish: Dish, zh: boolean) {
  if (!dish.mock || dish.price != null) return
  const entry = prices[`${dish.restaurantId}/${dish.id}`]
  if (!entry) return
  const [price, en, cn] = entry
  return { price, servingUnit: zh ? cn : en }
}
