import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { users } from '../lib/guide'
import { Editor } from './Editor'
import { blank, fromGuide, toGuide } from './guide'
import { demoProfile } from './persona'
import { SettingsPopover } from './Settings'

describe('Me settings', () => {
  it.each([false, true])('keeps the three actions in order and marks the active language (zh=%s)', zh => {
    const html = renderToStaticMarkup(<SettingsPopover zh={zh} switchLanguage={() => {}} confirmReset={() => {}} />)
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('inert=""')
    expect(html).toContain('href="/"')
    expect(html).toContain('aria-pressed="true">' + (zh ? '中文' : 'EN'))
    expect(html).toMatch(zh ? /语言.*返回欢迎页.*重置饮食偏好/ : /Language.*Return to landing page.*Reset dietary preferences/)
  })

  it.each(['en', 'zh-CN'])('explains the scope of reset in %s', language => {
    const profile = blank({ ...blank().basicInfo, language })
    const html = renderToStaticMarkup(<Editor panel="reset" profile={profile} close={() => {}} save={() => {}} />)
    expect(html).toContain(language === 'en' ? 'Reset dietary preferences?' : '重置饮食偏好？')
    expect(html).toContain(language === 'en'
      ? 'This will clear your dietary restrictions, allergies, taste preferences and familiar cuisines.'
      : '这将清除你的饮食限制、过敏原、口味偏好和熟悉的菜系。')
    expect(html).toMatch(language === 'en' ? /Cancel.*Reset preferences/ : /取消.*重置偏好/)
  })

  it.each(users)('clears matching, recommendation and questionnaire data but keeps $id’s identity', user => {
    const profile = demoProfile(user)
    const info = { ...profile.basicInfo, language: 'zh-CN' }
    const cleared = blank(info)
    expect(cleared.basicInfo).toEqual(info)
    expect(cleared.answers).not.toEqual(profile.answers)
    expect(cleared.restaurantMatching).toEqual(blank().restaurantMatching)
    expect(cleared.crossCulturalRecommendation).toEqual(blank().crossCulturalRecommendation)
    expect(fromGuide(toGuide(cleared))?.answers).toEqual(blank().answers)
  })
})
