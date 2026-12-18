import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { UnifiedFilterBar } from '../../UnifiedFilterBar'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../../profile/document.js'
import type { Answers } from '../../profile/guide'
import { bundledReligionSpec, filtersFromProfile } from './model'

function toolbar(answers: Partial<Answers>, cuisines: string[] = []) {
  const profile = buildProfile(fallbackInfo, normalizeAnswers(answers))
  const applied = { filters: filtersFromProfile(profile), cuisines, radiusKm: null }
  return renderToStaticMarkup(<UnifiedFilterBar applied={applied} profile={profile}
    spec={bundledReligionSpec} cuisineIds={['cantonese']} zh={false} apply={() => {}} open={() => {}} />)
}

describe('Discovery toolbar', () => {
  it('keeps independent dietary and allergy counts while including food preferences in the total', () => {
    const html = toolbar({ veg: '蛋奶素', avoid: ['不吃牛肉'], allergy: ['soy', '大豆'], tasteFlavors: ['sweet', 'tangy'] })
    expect(html.match(/class="fit-count">\d+/g)).toEqual([
      'class="fit-count">5', 'class="fit-count">2', 'class="fit-count">1',
    ])
    expect(html.match(/class="fit-tag"/g)).toHaveLength(5)
    expect(html).toContain('Remove Soy allergy')
    expect(html).toContain('Dish category')
    expect(html).not.toContain('Clear all')
  })

  it('offers Clear all only when the visit differs from the saved profile', () => {
    const answers = { other: 'no egg', allergy: ['花生'] }
    expect(toolbar(answers)).not.toContain('Clear all')
    expect(toolbar(answers, ['cantonese'])).toContain('Clear all')
  })

  it('keeps both shortcuts available without empty counters or a chip row', () => {
    const html = toolbar({})
    expect(html).toContain('Dietary needs</button>')
    expect(html).toContain('Allergies</button>')
    expect(html).not.toContain('fit-count')
    expect(html).not.toContain('fit-applied')
  })
})
