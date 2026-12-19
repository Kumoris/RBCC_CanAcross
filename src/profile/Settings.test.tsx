import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { users } from '../lib/guide'
import { Editor } from './Editor'
import { blank } from './guide'
import { demoProfile, myPersona } from './persona'
import { SettingsPage } from './Settings'

describe('Settings demo controls', () => {
  const personal = blank()
  const mine = myPersona(personal)
  const demo = users.find(user => user.id === 'linh')!

  it.each([mine, demo])('offers both actions at the top for $id', user => {
    const profile = user === mine ? personal : demoProfile(user)
    const html = renderToStaticMarkup(<MemoryRouter>
      <SettingsPage user={user} mine={mine} zh={false} change={() => {}}
        editGuide={() => {}} resetPreferences={() => {}} setDemoLanguage={() => {}}
        state={{ profile, save: () => {}, sync: 'saved', retry: () => {}, showGuide: false }} />
    </MemoryRouter>)
    const top = html.split('class="settings-grid"')[0]
    expect(top).toContain('href="/"')
    expect(top).toContain('Return to landing page')
    expect(top).toContain('Reset preferences')
  })

  it('distinguishes a demo reset from clearing the personal profile', () => {
    const confirm = (resetDemo?: { name: string; zh: boolean }) => renderToStaticMarkup(
      <Editor panel="reset" profile={personal} close={() => {}} save={() => {}} resetDemo={resetDemo} />)
    expect(confirm()).toContain('shared demo file')
    const html = confirm({ name: demo.name, zh: false })
    expect(html).toContain('default dining preferences for Linh')
    expect(html).not.toContain('shared demo file')
    expect(confirm({ name: demo.name, zh: true })).toContain('恢复 Linh 的默认饮食偏好')
  })
})
