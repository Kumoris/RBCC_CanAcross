import { manualFragment } from '../ai/manual.js'
import type { Requirement } from '../ai/types'
import { vegetarianRules } from '../ai/vocabulary.js'
import religionFiltersRaw from '../data/religionFilters.json'
import { ingredientTags, normalizeTag } from '../matching/ingredientRules'
import { normalizeProfile } from '../matching/normalizeProfile'
import type { Profile } from '../profile/guide'
import { diets, labels, pair, questions, vocabulary } from './bilingualDictionary'
import type { CardLine, CardSection, Category, DietaryCard, Pair } from './types'

type ReligionTabooItem = {
  id: string
  nameZh: string
  nameEn: string
  descriptionZh?: string
  descriptionEn?: string
  ruleType: string
  excludeTags?: string[]
  certificationRule?: {
    mode: string
    certifications: string[]
    noticeZh?: string
    noticeEn?: string
  }
}

const religionMetaByTabooId = new Map<string, { religionId: string; religionZh: string; religionEn: string; taboo: ReligionTabooItem }>()
for (const rel of religionFiltersRaw.religions as { id: string; nameZh: string; nameEn: string; taboos: ReligionTabooItem[] }[]) {
  for (const tb of rel.taboos) {
    religionMetaByTabooId.set(tb.id, {
      religionId: rel.id,
      religionZh: rel.nameZh,
      religionEn: rel.nameEn,
      taboo: tb,
    })
  }
}

function join(items: Pair[], allergy: boolean) {
  const zh = items.map(i => i.textZh)
  const en = items.map(i => i.textEn)
  const head = zh.length > 1 ? zh.slice(0, -1).join('、') + '和' : ''
  return pair(head + zh.at(-1), new Intl.ListFormat('en', {
    type: allergy ? 'conjunction' : 'disjunction',
  }).format(en))
}

function foods(ids: string[], allergy = false) {
  const items = new Set(ids)
  if (items.has('wheat') && items.has('gluten')) {
    items.delete('wheat')
    items.delete('gluten')
    items.add('wheat_gluten')
  }
  if (items.has('meat') && items.has('poultry')) {
    items.delete('meat')
    items.delete('poultry')
    items.add('meat_poultry')
  }
  return join([...items].flatMap(id => labels.get(id) ?? []), allergy)
}

const permission = /^我?(能吃|可以吃|可以食用|可以喝|能喝|可以用|可以加|不过敏|没有过敏)|不过敏[。.!！]?$|^i (can (eat|drink|have)|am not allergic|have no allergies)\b/i
const identity = /^(?:我来自|i(?: am|['’]m) from )|^(姓名|国籍|宗教|信仰|name|religion|nationality)\s*[：:]|^(我叫|我的名字是|my name is )|^(我是|我信仰|信奉)?(穆斯林|伊斯兰教|犹太教|佛教|印度教|基督教|天主教)(徒|信徒)?[。.！!]?$|^(i am |i['’]m )?(a )?(muslim|christian|jewish|hindu|buddhist|catholic|jew)[.!]?$/i

// Standard foods use the same IDs and local sentences as preset answers.
// A confirmed translation describes one requirement, never the entire draft:
// a removed tag or an earlier translation must not reappear on staff copies.
function cardInputs(profile: Profile) {
  const r = profile.restaurantMatching
  const named = new Map<string, Pair>()
  const addDiet = (name: string, item?: Requirement) => {
    const sentence = diets.get(name)
    if (sentence) named.set(name, item?.edited ? pair(item.textZh, item.textEn) : sentence)
  }
  if (r.restrictions.includes('吃素')) addDiet('吃素')
  addDiet(r.vegetarian || profile.answers?.veg || '')
  const vegExtras = new Set([...(r.vegExtra ?? []), ...(profile.answers?.vegExtra ?? [])])
  const editedVenues = new Map<string, Pair>()
  const standard: Requirement[] = []
  const notes: Requirement[] = []
  for (const item of r.interpreted ?? []) {
    const { canonicalId: id, type, requiresClarification } = item
    if (!id || requiresClarification || type === 'conditional' || type === 'preference' || type === 'unresolved') {
      notes.push(item)
    } else if (type === 'vegetarian') {
      const name = vegetarianRules.get(id)
      if (name && id.endsWith('_venue')) {
        vegExtras.add(name)
        if (item.edited) editedVenues.set(name, pair(item.textZh, item.textEn))
      } else if (name) addDiet(name, item)
    } else {
      standard.push(item)
      if (item.edited) notes.push(item)
    }
  }
  if (named.size > 1) named.delete('吃素')
  if (named.has('纯素')) for (const name of named.keys()) if (name !== '纯素') named.delete(name)
  // Named diets have their own sentences. Omit inferred groups here so that
  // a vegetarian's explicit lard request survives the animal-fat grouping.
  // Unmapped notes already have confirmed wording, so they must not also
  // appear in the legacy "untranslated" fallback.
  const c = normalizeProfile({ ...profile, restaurantMatching: {
    ...r, interpreted: standard, vegetarian: named.size ? '' : r.vegetarian,
    restrictions: r.restrictions.filter(value => value !== '吃素'),
  } }, vocabulary)
  return { c, named, vegExtras, editedVenues, standard, notes }
}

export function genericCard(profile: Profile): DietaryCard {
  const r = profile.restaurantMatching
  const { c, named, vegExtras, editedVenues, standard, notes } = cardInputs(profile)
  const notices: Pair[] = []
  const sections: CardSection[] = []
  function section(category: Category, title?: Pair) {
    const lines: CardLine[] = []
    sections.push({ category, title, lines })
    return (id: string, content: Pair, source: string, emphasis = false) => {
      lines.push({ id, category, ...content, priority: sections.length * 10 + lines.length, source, emphasis })
    }
  }

  const originalAllergies = new Set<string>()
  const originalRestrictions = new Set<string>()
  const allergens = new Set(c.allergens)
  const exclusions = new Set([...c.excludedIngredients, ...c.excludedIngredientGroups])
  // Milk also activates dairy checks. Keep only the allergy the user named,
  // but retain an independently selected dairy restriction.
  if (allergens.has('milk')) {
    const custom = r.customRestrictions.flatMap(note => note.split(/[,，、;；\n]/)).map(item => item.trim())
    const dairyAllergy = r.allergens.some(a => a.status === 'confirmed' && normalizeTag(a.name) === 'dairy')
      || standard.some(item => item.type === 'allergy' && item.canonicalId === 'dairy')
      || custom.some(item => manualFragment(item).allergy && normalizeTag(manualFragment(item).name) === 'dairy')
    if (!dairyAllergy) {
      allergens.delete('dairy')
      if (c.sources.dairy?.some(source => source === 'vegetarian' || source === 'diet')
        || standard.some(item => item.type === 'restriction' && item.canonicalId === 'dairy')
        || custom.some(item => normalizeTag(item.replace(/^(?:不能使用|不吃|不要|避免|避开|不含|no |avoid )/i, '')) === 'dairy')) {
        exclusions.add('dairy')
      }
    }
  }
  for (const id of [...allergens, ...exclusions]) {
    if (labels.has(id)) continue
    allergens.delete(id)
    exclusions.delete(id)
    notices.push(pair('部分食材暂时无法翻译，请在饮食档案中核对。', 'Check the untranslated ingredients in your dietary profile.'))
  }
  const dietConflict = r.vegetarian === '非素食' && named.size > 0
  let conflict = dietConflict || named.size > 1
  if (c.uncertainAllergens) notices.push(pair('部分过敏原尚未确认。请先在饮食档案中补充。', 'Confirm any unknown allergens in your dietary profile before showing your card.'))
  for (const value of c.unresolvedRestrictions) {
    if (value === '不吃海鲜或部分水产') {
      notices.push(pair('请在饮食档案中补充需要避开的水产。', 'Specify which seafood to avoid in your dietary profile.'))
    } else if (value === '范围不确定，需再确认') {
      notices.push(pair('请在饮食档案中确认需避开的猪来源成分。', 'Check which pork derivatives to avoid in your dietary profile.'))
    } else if ((value === r.porkDetails.join('、') && r.porkDetails.includes('只避开猪肉本身'))
      || permission.test(value) || identity.test(value)) {
      conflict = true
    } else if (r.allergens.some(a => a.name === value && a.status === 'confirmed')
      || (manualFragment(value).allergy && !r.allergens.some(a => a.name === value))) {
      originalAllergies.add(value)
    } else if (!r.allergens.some(a => a.name === value)) {
      originalRestrictions.add(value)
    }
  }
  if (conflict) notices.push(pair('部分选项需要核对。请在饮食档案中检查后再出示。', 'Review conflicting or unclear entries in your dietary profile before showing your card.'))
  if (originalAllergies.size || originalRestrictions.size) notices.push(pair(
    '部分内容保留了未翻译的原文，请在出示前核对。', 'Some items are untranslated. Check the original wording before showing your card.'))
  if (r.vegetarian === '自定义' && !r.vegAvoid.length) notices.push(pair(
    '请在饮食档案中补充自定义素食范围。', 'Specify your custom vegetarian exclusions in your dietary profile.'))

  const allergyNotes: Pair[] = []
  const restrictionNotes: Pair[] = []
  const requests: Pair[] = []
  const editedChecks = new Set<string>()
  // Explicit edits below replace a template, never the underlying requirement.
  const statedAllergens = new Set(allergens)
  const statedExclusions = new Set(exclusions)
  const seen = new Set<string>()
  if (notes.some(item => item.requiresClarification && item.type !== 'preference')) {
    notices.push(pair('部分要求仍需向餐厅核实。', 'Please check the unresolved requirements with the restaurant.'))
  }
  for (const item of notes) {
    const { canonicalId: id, type, textZh, textEn } = item
    // A separate preference or ordinary restriction never weakens an allergy.
    if (id && (type === 'restriction' || type === 'preference') && statedAllergens.has(id)) continue
    if (id && type === 'preference' && statedExclusions.has(id)) continue
    const key = type + '\n' + textZh + '\n' + textEn
    if (seen.has(key)) continue
    seen.add(key)
    // Only an explicit edit replaces the standard sentence. Pending conditions
    // are additional details and must never hide an independent manual choice.
    if (id && item.edited && !item.requiresClarification) {
      if (type === 'allergy' && !allergens.delete(id)) continue
      if (type === 'restriction' && !exclusions.delete(id)) continue
      if (type === 'certification') editedChecks.add(id.toUpperCase() + '_CERTIFICATION')
    }
    const target = type === 'allergy' ? allergyNotes : type === 'preference' ? requests : restrictionNotes
    target.push(pair(textZh, textEn))
  }

  const opening = section('opening')
  opening('OPENING', pair('您好，我有以下饮食要求。', 'Hello, I have the following dietary requirements.'), 'template')
  opening('CONFIRM_BEFORE_ORDER', pair('麻烦您在点餐前帮我确认一下，谢谢！', 'Could you please help me confirm them before I order?'), 'template')

  if (allergens.size || originalAllergies.size || allergyNotes.length) {
    const allergy = section('allergies', pair('食物过敏', 'Food Allergies'))
    if (allergens.size) {
      const names = foods([...allergens], true)
      allergy('ALLERGENS', pair('我对' + names.textZh + '过敏。', 'I am allergic to ' + names.textEn + '.'), 'allergens', true)
    }
    allergyNotes.forEach((line, i) => allergy('CONFIRMED_ALLERGY_' + i, line, 'interpreted', true))
    if (originalAllergies.size) {
      const raw = [...originalAllergies].join(' / ')
      allergy('CUSTOM_ALLERGENS', pair('过敏原原文「' + raw + '」（未翻译）。', 'Allergy in original wording (untranslated) “' + raw + '”.'), 'allergens', true)
    }
    allergy('ALLERGEN_INGREDIENTS', pair('请帮我确认食物、酱料、汤底和烹调用油中是否含有上述过敏原。',
      'Please check the food, including sauces, broth and cooking oils, for anything I am allergic to.'), 'allergens')
    allergy('ALLERGEN_CROSS_CONTACT', pair('请确认共用油锅、厨具或备餐区是否会造成交叉接触。',
      'Please check for possible cross-contact through shared fryers, utensils or preparation areas.'), 'allergens')
  }

  // Dedicated Religious Dietary Restrictions section from structured religionTaboos
  const selectedReligionTaboos = profile.answers?.religionTaboos ?? []
  const religionExtraChecks: string[] = []
  if (selectedReligionTaboos.length > 0) {
    const grouped = new Map<string, { religionZh: string; religionEn: string; ingredientTaboos: ReligionTabooItem[]; specialTaboos: ReligionTabooItem[] }>()
    for (const tid of selectedReligionTaboos) {
      const meta = religionMetaByTabooId.get(tid)
      if (!meta) continue
      let grp = grouped.get(meta.religionId)
      if (!grp) {
        grp = { religionZh: meta.religionZh, religionEn: meta.religionEn, ingredientTaboos: [], specialTaboos: [] }
        grouped.set(meta.religionId, grp)
      }
      if (meta.taboo.ruleType === 'ingredient_exclude') {
        grp.ingredientTaboos.push(meta.taboo)
        // Avoid restating individual foods already named in both descriptions.
        // A broad filter tag alone is not proof the wording includes that food.
        for (const id of meta.taboo.excludeTags ?? []) {
          const label = labels.get(id)
          if (label && meta.taboo.descriptionZh?.includes(label.textZh)
            && meta.taboo.descriptionEn?.toLowerCase().includes(label.textEn.toLowerCase())) exclusions.delete(id)
        }
      } else grp.specialTaboos.push(meta.taboo)
    }

    if (grouped.size > 0) {
      const religionSec = section('religion', pair('宗教饮食禁忌', 'Religious Dietary Restrictions'))
      for (const [relId, grp] of grouped.entries()) {
        if (grp.ingredientTaboos.length > 0) {
          const zhItems = grp.ingredientTaboos.map(t => t.descriptionZh ? `${t.nameZh}（${t.descriptionZh}）` : t.nameZh).join('；')
          const enItems = grp.ingredientTaboos.map(t => t.descriptionEn ? `${t.nameEn} (${t.descriptionEn})` : t.nameEn).join('; ')
          religionSec(
            'RELIGION_ING_' + relId.toUpperCase(),
            pair(`【${grp.religionZh}】请避开以下食材：${zhItems}。`, `[${grp.religionEn}] Please avoid: ${enItems}.`),
            'religionTaboos',
          )
        }
        for (const sp of grp.specialTaboos) {
          const zhDetail = sp.descriptionZh ? `（${sp.descriptionZh}）` : ''
          const enDetail = sp.descriptionEn ? ` (${sp.descriptionEn})` : ''
          religionSec(
            'RELIGION_RULE_' + sp.id.toUpperCase(),
            pair(`【${grp.religionZh}】${sp.nameZh}${zhDetail}。`, `[${grp.religionEn}] ${sp.nameEn}${enDetail}.`),
            'religionTaboos',
          )
          if (sp.ruleType === 'ingredient_pair_forbid') {
            religionExtraChecks.push('MEAT_DAIRY_SEPARATION')
          } else if (sp.ruleType === 'certification_filter' && sp.certificationRule) {
            const certs = sp.certificationRule.certifications || []
            if (sp.certificationRule.mode === 'forbid_any') {
              religionExtraChecks.push('NO_RITUAL_SLAUGHTER_MEAT')
            } else {
              if (certs.includes('halal_certified') && !certs.includes('pork_free_kitchen')) {
                religionExtraChecks.push('HALAL_CERTIFICATION')
              }
              if (certs.includes('pork_free_kitchen')) {
                religionExtraChecks.push('PORK_FREE_KITCHEN')
              }
              if (certs.includes('kosher_certified')) {
                religionExtraChecks.push('KOSHER_CERTIFICATION')
              }
            }
          }
        }
      }
    }
  }

  const alcohol = exclusions.has('alcohol') && exclusions.has('cooking_wine')
  const food: string[] = []
  const veg: string[] = []
  for (const id of exclusions) {
    if (alcohol && (id === 'alcohol' || id === 'cooking_wine')) continue
    // Only fold narrower restrictions into a broader selection. Explicit
    // allergens always stay in the allergy section, including related foods.
    const ancestors = ingredientTags({ id, nameZh: '', nameEn: '', tags: [] })
    if ([...ancestors].some(parent => parent !== id && exclusions.has(parent))) continue
    if (named.size && ['meat', 'poultry', 'fish'].includes(id)) continue
    if (id === 'egg' && (named.has('纯素') || named.has('奶素'))) continue
    if (id === 'dairy' && (named.has('纯素') || named.has('蛋素'))) continue
    if (id === 'honey' && named.has('纯素')) continue
    const target = c.sources[id]?.includes('vegetarian') ? veg : food
    target.push(id === 'seafood' && r.seaDetails.includes('所有水产及其制品') ? 'seafood_products' : id)
  }
  function exclusionLine(ids: string[]) {
    const names = foods(ids)
    return pair('我不食用' + names.textZh + '。', 'I do not eat ' + names.textEn + '.')
  }
  if (food.length || alcohol || originalRestrictions.size || restrictionNotes.length) {
    const restriction = section('restrictions', pair('饮食禁忌', 'Dietary Restrictions'))
    if (food.length) restriction('FOOD_EXCLUSIONS', exclusionLine(food), 'restrictions')
    if (alcohol) restriction('NO_ALCOHOL', pair('请不要在烹饪过程中加入酒精或料酒。',
      'Please do not use alcohol or cooking wine when preparing my food.'), 'restrictions')
    restrictionNotes.forEach((line, i) => restriction('CONFIRMED_RESTRICTION_' + i, line, 'interpreted'))
    if (originalRestrictions.size) {
      // Keep punctuation when a whole note is untranslated. Never reinsert
      // other fragments that were resolved or flagged for private review.
      const note = r.customRestrictions.join('\n')
      const parts = note.split(/[,，、;；\n]/).map(value => value.trim()).filter(Boolean)
      const raw = parts.length === originalRestrictions.size && parts.every(part => originalRestrictions.has(part))
        ? note : [...originalRestrictions].join(' / ')
      restriction('CUSTOM_RESTRICTIONS', pair('其他要求原文「' + raw + '」（未翻译）。',
        'Additional request in original wording (untranslated) “' + raw + '”.'), 'customRestrictions')
    }
  }
  const avoidAlliumsExtra = vegExtras.has('避开葱蒜等五辛') && !veg.includes('allium')
  const editedVenue = editedVenues.get(vegExtras.has('必须是纯素餐厅') ? '必须是纯素餐厅' : '必须是全素食餐厅')
  const vegVenueStatement = vegExtras.has('必须是纯素餐厅')
    ? pair('我只在整店纯素的餐厅用餐。', 'I only dine at vegan-only restaurants.')
    : vegExtras.has('必须是全素食餐厅')
      ? pair('我只在整店素食的餐厅用餐。', 'I only dine at vegetarian-only restaurants.')
      : undefined
  if (named.size || veg.length || avoidAlliumsExtra || vegVenueStatement) {
    const vegetarian = section('vegetarian', pair('素食要求', 'Vegetarian & Vegan Requirements'))
    for (const [name, sentence] of named) {
      vegetarian('VEGETARIAN_DIET_' + name, dietConflict && name === '吃素'
        ? pair('请不要加入肉类、鱼类和海鲜。', 'Please leave out meat, fish and seafood.') : sentence, 'vegetarian')
    }
    if (veg.length) vegetarian('VEGETARIAN_EXCLUSIONS', exclusionLine(veg), 'vegetarian')
    if (avoidAlliumsExtra) {
      vegetarian(
        'VEGETARIAN_NO_ALLIUMS',
        pair('我不食用葱、蒜、韭菜等五辛食材。', 'I do not eat alliums such as garlic, onions, scallions, or chives.'),
        'vegetarian',
      )
    }
    if (vegVenueStatement && (editedVenue || !named.size)) {
      vegetarian('VEGETARIAN_VENUE_PREF', editedVenue ?? vegVenueStatement, 'vegetarian')
    }
  }

  if (requests.length) {
    const request = section('requests', pair('其他要求', 'Additional Requests'))
    requests.forEach((line, i) => request('REQUEST_' + i, line, 'interpreted'))
  }

  // The matching engine can require whole-venue screening for a diet.
  // Ask staff about the whole venue only if the user explicitly chose it.
  const checks = c.requiredCertifications.map(id => id.toUpperCase() + '_CERTIFICATION').filter(id => !editedChecks.has(id))
  if (vegExtras.has('必须是纯素餐厅')) checks.push('VEGAN_VENUE')
  else if (vegExtras.has('必须是全素食餐厅')) checks.push('VEGETARIAN_VENUE')
  if (c.requiredChecks.includes('meat_dairy_separation')) checks.push('MEAT_DAIRY_SEPARATION')
  for (const cid of religionExtraChecks) {
    if (!checks.includes(cid) && questions[cid]) checks.push(cid)
  }
  if (checks.length) {
    const check = section('questions', pair('请帮我确认', 'Please Confirm'))
    for (const id of checks) check(id, questions[id], 'restaurantMatching')
  }

  if (sections.length === 1) {
    return { sections: [], notices, state: notices.length ? 'review' : c.mode === 'unrestricted' ? 'unrestricted' : 'empty' }
  }
  section('closing')('CLOSING', pair('谢谢您的帮助！', 'Thank you for your help!'), 'template')
  return { state: 'ready', sections, notices }
}
