import {createRequire} from 'node:module'
import {existsSync} from 'node:fs'
import {homedir} from 'node:os'
import assert from 'node:assert/strict'
const require=createRequire(import.meta.url)
let lib
try{lib=require('playwright')}catch{lib=require(homedir()+'/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const mac='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
export const base=process.env.APP_URL||'http://localhost:5186/'
assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(base).hostname))
export const chromium=lib.chromium
export const executablePath=process.env.CHROME_PATH||(existsSync(mac)?mac:undefined)
export const launch=()=>chromium.launch({executablePath,headless:true})
export async function stable(page) {
  await page.locator('main h1,main h2').first().waitFor()
  await page.evaluate(async()=>{
    await document.fonts.ready
    await Promise.all([...document.images].map(im=>im.decode().catch(()=>{})))
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
  })
}
export async function shot(page,name,fullPage=false){
  await page.locator(".toast").waitFor({state:"hidden"})
  await stable(page)
  await page.mouse.move(1,1)
  await page.evaluate(()=>window.scrollTo(0,0))
  await page.screenshot({path:'screenshots/'+name+'.png',fullPage,animations:'disabled'})
}
export async function noOverflow(page,label){
  await stable(page)
  const problems=await page.evaluate(()=>[...document.querySelectorAll('body,main, main input,main div,main button,main select,header nav,main a,main h1,main span,main textarea')].filter(el=>el.clientWidth>0&&el.scrollWidth-el.clientWidth>3&&el.tagName!=='INPUT'&&getComputedStyle(el).display!=='inline'&&!el.matches('.de-track')).map(el=>[el.className,el.tagName,el.clientWidth,el.scrollWidth]))
  assert.deepEqual(problems,[],label+' content layout')
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),false,label)
}
