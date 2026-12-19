// Match whole ingredient names. Ambiguous merchant language stays available for review.
const terms = new Map()
function names(tags, aliases) {
  for (const name of aliases.split('|')) terms.set(name, tags.split(' ').filter(Boolean))
}
names('lard animal_fat', '猪油|猪板油|猪脂|猪脂肪|lard|pork fat')
names('pork meat land_animal', '猪肉|猪肉馅|猪肉末|瘦猪肉|猪肉碎|五花肉|叉烧|pork|pork meat|minced pork|pork belly')
names('pork_bone_broth animal_stock', '猪骨汤|猪骨高汤|猪骨汤底|pork broth|pork bone broth|pork stock')
names('pork_gelatin gelatin', '猪源明胶|猪明胶|pork gelatin|porcine gelatin')
names('shrimp crustacean shellfish seafood', '虾|鲜虾|虾仁|鲜虾仁|虾(甲壳类)|shrimp|shrimps|prawn|prawns|fresh shrimp|shrimp (crustacean)')
names('crab crustacean shellfish seafood', '螃蟹|蟹|蟹肉|crab')
names('crustacean shellfish seafood', '甲壳类|crustacean|crustaceans')
names('fish seafood', '鱼|鱼肉|鱼汤|fish|fish stock')
names('soy soy_sauce', '酱油|生抽|老抽|soy sauce')
names('soy', '大豆|黄豆|豆腐|soy|soybean|tofu')
names('peanut peanut_oil', '花生油|peanut oil')
names('peanut', '花生|花生碎|peanuts|peanut')
names('sesame sesame_oil', '芝麻油|香油|sesame oil')
names('sesame', '芝麻|sesame')
names('egg', '鸡蛋|蛋|egg|eggs')
names('dairy', '牛奶|奶|奶制品|milk|dairy')
names('beef meat land_animal', '牛肉|牛肉末|beef')
names('poultry meat land_animal', '鸡肉|鸡|chicken')
names('wheat gluten', '小麦|面粉|wheat|flour')
names('rice', '大米|米|米浆|米粉|米皮|米饭|rice|rice flour|rice batter')
names('', '无|不用|没有|不使用|不适用|无汤底|无酱料|none|n/a|no broth|no sauce|水|盐|糖|食盐|白糖|植物油|菜籽油|橄榄油|葵花籽油|water|salt|sugar|vegetable oil|canola oil|olive oil')

function analyzeFacts(facts) {
  const confirmed = new Set(), possible = new Set(), known = new Set()
  for (const [field, entry] of Object.entries(facts)) {
    if (field === 'method' || field === 'crossContact') continue
    const text = entry.value.normalize('NFKC').trim().toLowerCase()
    let complete = entry.status === 'confirmed' && /[\p{L}\p{N}]/u.test(text)
    // A qualifier on the next ingredient cannot weaken a previous confirmed fact.
    let conditional = false
    for (const part of text.split(/[,，、;；\n+&]|\s+(?:and|\/)\s+/)) {
      const value = part.trim()
      if (!value) continue
      conditional ||= /可能|也许|不确定|待核实|或|[?]|\b(may|might|possibly|or|unknown)\b/.test(value)
      const negative = /^(?:不含有?|不使用|未使用|没有|无添加|不加|无.)|^(?:no|without|free of)\s+|[- ]free$/.test(value)
      const token = value.replace(/^(?:可能含有?|可能使用|可能有|可能|may contain |might contain )/, '')
        .replace(/^(?:不含有?|不使用|未使用|没有|无添加|无|不加|no |without |free of )/, '')
        .replace(/^(?:使用的是|使用了?|用的是|用了?|含有?|加入|添加|少量|a little |contains? )/, '')
        .replace(/[- ]free$/, '').replace(/[.。]$/, '').trim()
      const tags = terms.get(value) || terms.get(token)
      if (!tags || conditional) complete = false
      if (!tags || negative) continue
      const set = !conditional && entry.status === 'confirmed' ? confirmed : possible
      for (const tag of tags) set.add(tag)
    }
    if (complete) known.add(field)
  }
  for (const tag of confirmed) possible.delete(tag)
  return { confirmed, possible, known }
}

function asRecipe(row, evidence) {
  const { confirmed, possible } = evidence
  return {
    dish_id: row.dishId,
    names: { zh_canonical:row.nameZh || row.nameEn, en_canonical:row.nameEn || row.nameZh },
    dish_category:row.category,
    menu_category:row.category === 'dimSum' ? 'Snacks' :
      ['dessert','drink'].includes(row.category) ? 'DessertsAndDrinks' : 'Meals',
    serving_temperature:'',
    _confirmed:confirmed, _likely:possible, _absent:new Set(), _unknown:new Set(),
    atomic_facts:{
      expanded_tags_by_status:{confirmed:[...confirmed], likely_hidden:[...possible]},
      fact_entries:[],
    },
  }
}

function merchantDecision(store, recipe, criteria, evidence) {
  const decision = store.evaluateDish(recipe, criteria)
  if (criteria.mode !== 'restricted') return decision
  const { confirmed, known } = evidence
  const checks = decision.pendingChecks
  const pending = (ruleId, ruleType, messageZh, messageEn) => checks.push({
    ruleId, ruleType, status:'NEEDS_CONFIRMATION', messageZh, messageEn,
  })
  const tags = new Set([...criteria.excludedTags, ...criteria.religionExcludeRules.flatMap(r=>r.excludeTags),
    ...criteria.religionPairForbidRules.flatMap(r=>r.forbidPairs.flat())])
  if (criteria.needsPorkScope && confirmed.has('lard') && !tags.has('lard')) {
    pending('PORK_SCOPE','profile','商家已确认使用猪油，请补充个人忌口范围。','The kitchen uses lard. Please clarify your preference.')
  }
  if ((tags.has('lard') || criteria.needsPorkScope) && !confirmed.has('lard') &&
      (!known.has('cookingOil') || evidence.possible.has('lard'))) {
    pending('MERCHANT_OIL','ingredient','用油待核实，请向商家确认是否使用猪油。','Cooking oil not verified. Ask whether lard is used.')
  }
  if (tags.has('pork_bone_broth') && !confirmed.has('pork_bone_broth') && !known.has('broth')) {
    pending('MERCHANT_STOCK','ingredient','请核实汤底是否含猪骨汤。','Check whether the stock contains pork bones.')
  }
  if (tags.size && (!known.has('ingredients') || !known.has('sauces') ||
      (!known.has('broth') && ['animal_stock','fish','seafood','beef','poultry'].some(tag=>tags.has(tag))) ||
      (!known.has('cookingOil') && !tags.has('lard') && tags.has('animal_fat')))) {
    pending('MERCHANT_RECIPE','ingredient','部分配料或酱料尚未核实。','Some ingredients or sauces still need verification.')
  }
  if (criteria.allergens.length && !criteria.checkContact) {
    pending('CROSS_CONTACT_CHECK','kitchen','请与后厨核实交叉接触风险。','Check cross-contact with the kitchen.')
  }
  decision.status = decision.conflicts.length ? 'EXCLUDED' : checks.length ? 'NEEDS_CONFIRMATION' : 'MATCHED'
  decision.matchedRules = decision.status === 'MATCHED' ? [{
    ruleId:'MERCHANT_CHECKED',ruleType:'ingredient',status:'MATCHED',
    messageZh:'已核实的配料未发现与当前偏好冲突。',messageEn:'No conflict found in the verified ingredients.',
  }] : []
  return decision
}
module.exports = { analyzeFacts, asRecipe, merchantDecision }
