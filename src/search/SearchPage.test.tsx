import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { mockCatalog } from '../data/mock'
import { EligibilityProvider } from '../eligibility/EligibilityProvider'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../profile/document.js'
import { SearchPage, type SearchVisit } from './SearchPage'
import { parseSearchIntent } from './mockIntentParser'
import { intentFilters } from './searchIntent'
import { noFilters, type Tab } from './search'

function render(query: string, tab: Tab = 'all', zh = false, data = mockCatalog, draft = query, filters = noFilters) {
  const profile = buildProfile(fallbackInfo, normalizeAnswers({ completed: ['diet'] }))
  const current: SearchVisit = { key: 'search', userId: 'mine', query, tab, draft, radiusKm: null, filters, scroll: 0 }
  return renderToStaticMarkup(<MemoryRouter initialEntries={[{ pathname: '/search', key: 'search' }]}>
    <EligibilityProvider profile={profile} userId="mine" data={data}>
      <SearchPage zh={zh} userId="mine" visit={{ current }} />
    </EligibilityProvider>
  </MemoryRouter>)
}

describe('Search page', () => {
  it('keeps suggestions editable and the voice control available before submission', () => {
    const en = render('')
    expect(en).toContain('Try asking')
    expect(en).toContain('Search dishes or restaurants')
    expect(en).toContain('AI Search')
    expect(en).toContain('Light Cantonese food without pork')
    expect(en).toContain('aria-label="Voice input"')
    expect(en).not.toContain('Clear search')
    const zh = render('  ', 'all', true)
    expect(zh).toContain('试试这样问')
    expect(zh).toContain('想吃甜的，不要辣')
    expect(zh).toContain('AI Search')
    expect(zh).toContain('aria-label="语音输入"')
    const edited = render('', 'all', false, mockCatalog, 'mango')
    expect(edited).toContain('value="mango"')
    expect(edited).toContain('Clear search')
    for (const page of [en, edited]) {
      expect(page).toContain('My dietary needs')
      expect(page).toContain('Try asking')
      expect(page).not.toMatch(/data-dish=|class="card restaurant"|search-tabs|Sort results/)
    }
  })

  it('restores a submitted search independently of an unfinished edit', () => {
    const html = render('mango', 'all', false, mockCatalog, 'different')
    expect(html).toContain('value="different"')
    expect(html).toContain('aria-label="Voice input"')
    expect(html).toContain('My dietary needs')
    expect(html).toContain('Nearest first')
    expect(html).toContain('data-dish="saffron-sago"')
    expect(html).not.toContain('Try asking')
  })

  it('restores a sentence with removable preferences while searching by the residual keyword', async () => {
    const query = 'I want a mango dessert.'
    const filters = intentFilters((await parseSearchIntent(query))!)
    const html = render(query, 'dishes', false, mockCatalog, query, filters)
    expect(html).toContain('value="' + query + '"')
    expect(html).toContain('Interpreted preferences')
    expect(html).toContain('Remove Mango')
    expect(html).toContain('Remove Desserts &amp; Drinks')
    expect(html).toContain('data-dish="saffron-sago"')
    expect(html).not.toContain('Try asking')
  })

  it('discloses both unapplied preferences alongside actual venue matches', async () => {
    const query = '帮我找一家现在营业的便宜粤菜馆。'
    const filters = intentFilters((await parseSearchIntent(query))!)
    const html = render(query, 'restaurants', true, mockCatalog, query, filters)
    expect(html).toContain('已识别的需求')
    expect(html).toContain('部分需求无法应用。 价格、现在营业')
    expect(html).toContain('移除粤菜')
    expect(html).toContain('data-venue="tide"')
    expect(html).not.toContain('data-dish=')
  })

  it('shows a catalog empty state without quoting an empty keyword', () => {
    const html = render('芒果', 'dishes', true, { ...mockCatalog, dishes: [] })
    expect(html).toContain('未找到与“芒果”相关的结果。')
    expect(html).not.toContain('“”')
  })

  it('previews three of each type before the pending section, with full counts', () => {
    const [eligible, pending] = render('a').split('class="search-pending"')
    expect(eligible.match(/data-dish=/g)).toHaveLength(3)
    expect(eligible.match(/class="card restaurant"/g)).toHaveLength(3)
    expect(eligible).toContain('View all dishes')
    expect(eligible).toContain('View all restaurants')
    expect(eligible).not.toContain('data-status="NEEDS_CONFIRMATION"')
    expect(pending).toContain('Needs Confirmation')
    expect(pending).not.toContain('data-status="MATCHED"')
  })

  it('changes the filter controls and reuses the original card actions in both languages', () => {
    const dishes = render('蛋挞', 'dishes')
    expect(dishes).toMatch(/Category.*Flavour.*Cooking Method/)
    expect(dishes).toContain('View details')
    expect(dishes).not.toMatch(/District|Texture|Shuffle|Surprise Me/)
    const restaurants = render('天河', 'restaurants', true)
    expect(restaurants).toMatch(/菜系.*行政区/)
    expect(restaurants).toContain('href="/restaurants/palm"')
    expect(restaurants).not.toContain('data-dish=')
  })

  it('never presents a signature listing as a compatible dish', () => {
    const data = { ...mockCatalog, restaurants: mockCatalog.restaurants.map(r =>
      r.id === 'saffron' ? { ...r, signatureDishesRaw: '云吞王' } : r) }
    const html = render('云吞王', 'all', false, data)
    expect(html).toContain('Signature dish listing')
    expect(html).not.toMatch(/matching dishes|data-dish=/)
  })
})
