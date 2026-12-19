import { Info } from 'lucide-react'
import type { Decision, DishResult, RestaurantResult } from '../matching/types'
import { isRecipeMatch } from './recipePreview'
import { listingFor, menuEvidenceFor, type DiningScope, type DiningSource } from './dining'
import { alternativeNotice } from './matchEvidence'
import { ListingSources } from './DiningDirectory'

function VenueSources({ item, zh }: { item: RestaurantResult; zh: boolean }) {
  const listing = listingFor(item.restaurant)
  if (!listing) return null
  const sources = new Map(listing.sources.map(s => [s.url, s]))
  let count = 0
  let past = 0
  for (const { dish } of item.dishes) {
    const menu = menuEvidenceFor(dish)
    if (!menu) continue
    count++
    if (menu.source.menuYear) past++
    if (!sources.has(menu.source.url)) sources.set(menu.source.url, menu.source)
  }
  return <div className="taste-venue-record">
    {listing.service && <p>{zh ? listing.service.zh : listing.service.en}</p>}
    {count > 0 && <p>{zh
      ? '公开资料收录 ' + count + ' 道菜' + (past ? '，其中 ' + past + ' 道来自往期菜单' : '') + '，供应情况以门店为准。'
      : count + (count === 1 ? ' dish' : ' dishes') + ' from public listings' +
        (past ? ', including ' + past + ' from a past menu' : '') + '. Check today’s availability.'}</p>}
    <ListingSources listing={{ sources: [...sources.values()], photo: listing.photo }} zh={zh} />
  </div>
}

function DishSources({ item, zh }: { item: DishResult; zh: boolean }) {
  const menu = menuEvidenceFor(item.dish)
  if (!menu) return null
  const sources: DiningSource[] = [menu.source]
  if (menu.recipeUrl) sources.push({ zh: '参考菜谱', en: 'Recipe source', url: menu.recipeUrl })
  const year = menu.source.menuYear
  return <div className="taste-venue-record taste-menu-evidence">
    {year && <p>{zh ? year + ' 年供餐记录，请确认今日是否供应。' : 'Listed in ' + year + '. Ask if it’s available today.'}</p>}
    {menu.recipeNote && <p>{zh ? menu.recipeNote.zh : menu.recipeNote.en}</p>}
    {menu.question && <p>{zh ? menu.question.zh : menu.question.en}</p>}
    {menu.catalogName && menu.catalogName !== item.dish.nameZh && <p>
      {zh ? '参照广州菜谱《' + menu.catalogName + '》' : 'Guangzhou recipe used: ' + menu.catalogName}
    </p>}
    {(menu.recipeUrl || menu.catalogId) && !isRecipeMatch(item) && <p>
      {zh ? '配料来自参考菜谱，未经门店核实。' : 'Recipe ingredients have not been verified by this branch.'}
    </p>}
    <ListingSources listing={{ sources }} zh={zh} />
  </div>
}

export function RecipeMatchNotice({ item, zh, alternative }: {
  item: Decision | RestaurantResult | DishResult; zh: boolean; alternative?: DiningScope
}) {
  const recipe = isRecipeMatch(item)
  const reference = 'dish' in item ? menuEvidenceFor(item.dish)?.recipeUrl
    : 'restaurant' in item && item.dishes.some(d => isRecipeMatch(d) && menuEvidenceFor(d.dish)?.recipeUrl)
  const contact = recipe && item.branchChecks.some(check => check.ruleType === 'cross_contact')
  return <>
    {'restaurant' in item && <VenueSources item={item} zh={zh} />}
    {'dish' in item && <DishSources item={item} zh={zh} />}
    {(recipe || alternative) && <div className="taste-recipe-note">
      <Info size={16} aria-hidden="true" />
      <span>{alternative ? alternativeNotice(alternative, zh) : reference
        ? zh ? '按参考菜谱初筛，未经门店核实。' : 'Based on reference recipes. Not verified by the restaurant.'
        : zh ? '按标准菜谱匹配，未经门店核实。' : 'Based on the standard recipe. Not verified by the restaurant.'}
        {contact && <strong>{zh ? '请向门店核实过敏原及厨房交叉接触风险。'
          : 'Confirm allergens and kitchen cross-contact with staff.'}</strong>}
      </span>
    </div>}
  </>
}
