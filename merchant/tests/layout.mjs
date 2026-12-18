import assert from 'node:assert/strict'
import {base,launch,shot,noOverflow} from './screen.mjs'

const b=await launch()
try {
  const p=await b.newPage()
  p.setDefaultTimeout(8000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  const loc=selector=>p.locator(selector)
  const click=selector=>loc(selector).click()
  await p.goto(base)
  await loc('.hero').waitFor()
  for(const [width,height,name] of [[1440,900,'desktop'],[1366,768,'laptop'],[1024,768,'compact'],[390,844,'mobile'],[820,1100,'tablet']]){
    await p.setViewportSize({width,height})
    for(const lang of ['zh','en']){
      await shot(p,'home-'+name+(lang==='en'?'-en':''))
      await noOverflow(p,name+' '+lang)
      const desktop=width>=1024
      assert.equal(await loc('.workspace-sidebar').isVisible(),desktop)
      assert.equal(await loc('.recents a').count(),desktop?4:2)
      assert.equal(await loc('main > .quick button').count(),3)
      if(desktop){
        const box=selector=>loc(selector).boundingBox()
        const sidebar=await box('.workspace-sidebar')
        assert.ok(sidebar.width>=220&&sidebar.width<=240&&sidebar.height===height)
        const hero=await box('.hero')
        assert.equal(hero.x,sidebar.width+32)
        assert.ok(hero.height>=280&&hero.height<=320)
        const composer=await box('.composer')
        assert.ok(composer.height>=150&&composer.height<=160)
        assert.ok(composer.width>=hero.width*.55&&composer.width<=680)
        const row=await box('.queue-row:last-child')
        assert.ok(row.y+row.height<=height)
        const positions=await loc('.recents a').evaluateAll(cards=>cards.map(card=>card.getBoundingClientRect().top))
        assert.equal(positions[0],positions[1])
        assert.equal(positions[2],positions[3])
        assert.ok(positions[2]>positions[0])
      }
      await click('.lang')
      await loc('main[data-storage=ready]').waitFor()
    }
  }
  await p.setViewportSize({width:1366,height:768})
  await click('.workspace-sidebar summary')
  await click('.workspace-sidebar details a[href="#/store"]')
  await loc('.store-identity').waitFor()
  await click('.top-right summary')
  await p.keyboard.press('Escape')
  assert.equal(await loc('details[open]').count(),0)
  await click('.top-right summary')
  await click('.top-right details a[href="#/settings"]')
  await loc('main > .settings select').waitFor()
  await click('.brand')
  await click('.pending-summary a')
  await loc('.review-list').waitFor()
  await click('.brand')
  await click('.recents a:first-child')
  await loc('.de-shell').waitFor()
  await click('.brand')
  await click('.dashcard:last-child .section-head a')
  await loc('.dish-grid').waitFor()
  assert.deepEqual(errors,[])
  console.log('PASS desktop dashboard, responsive navigation, settings, reviews and recent dishes')
} finally { await b.close() }
