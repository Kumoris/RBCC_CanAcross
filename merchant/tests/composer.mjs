import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { base, launch, noOverflow, stable } from './screen.mjs'

const browser=await launch()
try {
  const page=await browser.newPage({viewport:{width:1366,height:768}})
  page.setDefaultTimeout(8000)
  const loc=selector=>page.locator(selector)
  const button=name=>page.getByRole('button',{name,exact:true})
  const input=loc('.composer textarea')
  const submit=loc('.composer [type=submit]')
  const upload=loc('.composer [type=file]')
  const preview=loc('.composer-preview img')
  const sample=fileURLToPath(new URL('../public/images/rolls.webp',import.meta.url))
  const calls=[]
  const errors=[]
  let fail=true
  let dishPhoto=false
  page.on('pageerror',error=>errors.push(error.message))
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname
    const body=route.request().postDataJSON()
    calls.push({path,body})
    if (fail) {
      fail=false
      return route.fulfill({status:503,json:{error:'busy'}})
    }
    if (path==='/api/dish-analysis'&&dishPhoto) return route.fulfill({json:{
      nameZh:'鲜虾肠粉',nameEn:'Shrimp Rice Rolls',category:'rice',ingredients:['鲜虾'],method:'蒸制',
      followUp:{field:'cookingOil',questionZh:'用了什么油？',questionEn:'Which oil did you use?'},
    }})
    if (path==='/api/dish-analysis') return route.fulfill({status:422,json:{error:'notDish'}})
    if (path==='/api/menu-analysis') return route.fulfill({json:{items:[{nameZh:'虾饺',price:'18'}]}})
    if (path==='/api/assistant') {
      const draft=body.text.startsWith('更新门店资料') ? {kind:'store',fields:{hours:'8:00–21:00'}} :
        {kind:'menu',items:[{nameZh:'虾饺',price:'28'}]}
      return route.fulfill({json:{draft}})
    }
    errors.push(path)
    return route.abort()
  })
  async function choose(task) {
    await loc('.composer summary').click()
    assert.equal(await loc('.composer details [aria-pressed=true] svg').count(),1)
    await loc('.composer details').getByRole('button',{name:task,exact:true}).click()
    assert.equal(await loc('.composer summary').innerText(),task)
  }
  await page.goto(base)
  await stable(page)
  assert.equal(await loc('.composer-help').count(),0)
  assert.equal(await input.getAttribute('placeholder'),'试试说“加一道虾饺，28元一份”')
  assert.equal(await loc('.composer-toolbar summary').innerText(),'自动识别任务')
  assert.equal(await submit.innerText(),'')
  assert.equal(await submit.getAttribute('aria-label'),'生成草稿')
  assert.ok(await submit.isDisabled())
  for (const [trigger,title] of [['语音输入','语音录入'],['上传图片','拍照录入']]) {
    await button(trigger).click()
    const dialog=page.getByRole('dialog',{name:title})
    assert.equal(await dialog.locator('.muted').innerText(),'选好任务后，可以使用自己的素材或试用模拟样例。')
    assert.deepEqual(await dialog.getByRole('button').allInnerTexts(),[
      '', '添加菜品\n拍照分析食材与配料', '导入菜单\n批量整理菜名与价格', '完善门店\n与 AI 对话，边聊边填',
    ])
    await page.keyboard.press('Escape')
  }
  await input.focus()
  await input.dispatchEvent('keydown',{key:'Tab',isComposing:true})
  await input.press('Shift+Tab')
  assert.equal(await input.inputValue(),'')
  await input.press('Tab')
  assert.equal(await input.inputValue(),'加一道虾饺，28元一份')
  assert.ok(await input.evaluate(el=>el===document.activeElement&&el.selectionStart===el.value.length))
  assert.ok(await submit.isEnabled())
  await page.keyboard.press('Tab')
  assert.ok(await button('上传图片').evaluate(el=>el===document.activeElement))
  assert.equal(calls.length,0)
  await input.fill('   ')
  assert.ok(await submit.isDisabled())
  await input.fill('虾饺')
  await input.dispatchEvent('keydown',{key:'Enter',isComposing:true})
  await input.press('Shift+Enter')
  assert.equal(await input.inputValue(),'虾饺\n')
  const twoLines=await input.boundingBox()
  await input.fill('虾饺\n'.repeat(20))
  assert.ok(await input.evaluate(el=>el.scrollHeight>el.clientHeight&&el.clientHeight<=155))
  await input.fill('')
  assert.ok((await input.boundingBox()).height<twoLines.height)
  await upload.setInputFiles({name:'bad.jpg',mimeType:'image/jpeg',buffer:Buffer.from('invalid')})
  await loc('.composer [role=alert]').waitFor()
  assert.ok(await submit.isDisabled())
  const picker=page.waitForEvent('filechooser')
  await button('上传图片').click({modifiers:['Shift']})
  await (await picker).setFiles(sample)
  await preview.waitFor()
  assert.ok(await submit.isEnabled())
  await button('移除图片').click()
  assert.ok(await submit.isDisabled())
  await upload.setInputFiles(sample)
  await preview.waitFor()
  await input.fill('价格改为 28 元')
  await choose('添加菜品')
  assert.match(await input.getAttribute('placeholder'),/鲜虾肠粉/)
  await choose('导入菜单')
  assert.match(await input.getAttribute('placeholder'),/菜单照片/)
  assert.equal(await input.inputValue(),'价格改为 28 元')
  assert.equal(calls.length,0)
  await submit.click()
  await loc('.composer [role=alert]').waitFor()
  assert.ok(await preview.isVisible())
  assert.equal(await input.inputValue(),'价格改为 28 元')
  await button('重试').click()
  await loc('.hc-list').waitFor()
  assert.deepEqual(calls.map(c=>c.path),['/api/menu-analysis','/api/menu-analysis','/api/assistant'])
  assert.match(calls[0].body.image,/^data:image\/jpeg;base64,/)
  assert.equal(calls[2].body.image,undefined)
  assert.match(calls[2].body.text,/批量导入菜单.*虾饺.*价格改为 28 元/s)
  assert.match(await loc('.hc-list').innerText(),/28/)
  await button('返回首页').click()
  await upload.setInputFiles(sample)
  await preview.waitFor()
  await submit.click()
  await loc('.hc-list').waitFor()
  assert.deepEqual(calls.slice(3).map(c=>c.path),['/api/dish-analysis','/api/menu-analysis'])
  assert.match(await loc('.hc-list').innerText(),/18/)
  await button('返回首页').click()
  assert.equal(await loc('.dashcard .count').innerText(),'5')

  // A deterministic final transcript, without opening a real microphone.
  await page.evaluate(()=>{
    window.SpeechRecognition=class {
      start(){window.dictation=this}
      stop(){
        this.onresult({resultIndex:0,results:[{isFinal:true,0:{transcript:'早八点到晚九点'}}]})
        this.onend()
      }
      abort(){}
    }
  })
  await choose('完善门店')
  assert.match(await input.getAttribute('placeholder'),/营业时间/)
  await input.fill('每天')
  await button('语音输入').click()
  await loc('dialog[open] .q-store').waitFor()
  await page.keyboard.press('Escape')
  await button('语音输入').click({modifiers:['Shift']})
  await page.evaluate(()=>window.dictation.onerror({error:'not-allowed'}))
  assert.match(await loc('.composer [role=alert]').innerText(),/麦克风权限/)
  await button('语音输入').click({modifiers:['Shift']})
  assert.ok(await submit.isDisabled())
  await button('录音中 · 停止').click()
  assert.equal(await input.inputValue(),'每天 早八点到晚九点')
  await input.press('Enter')
  await loc('.hc-details').waitFor()
  assert.match(calls.at(-1).body.text,/更新门店资料.*每天 早八点到晚九点/s)
  await button('返回首页').click()
  dishPhoto=true
  await choose('添加菜品')
  await upload.setInputFiles(sample)
  await preview.waitFor()
  await submit.click()
  await loc('.hc-dish').waitFor()
  assert.match(await loc('.hc-dish').innerText(),/鲜虾肠粉/)
  assert.match(await loc('.hc-details').innerText(),/鲜虾/)
  assert.ok(await loc('.hc-actions .primary').isDisabled())
  await button('返回首页').click()
  await page.setViewportSize({width:320,height:720})
  await loc('.lang').click()
  await noOverflow(page,'English composer')
  await input.press('Tab')
  assert.equal(await input.inputValue(),'Add shrimp dumplings for ¥28 per serving')
  await input.fill('')
  await button('Voice input').click()
  await loc('dialog[open] .q-dish').waitFor()
  await noOverflow(page,'Mobile voice chooser')
  await page.keyboard.press('Escape')
  await choose('Import menu')
  await input.press('Tab')
  assert.equal(await input.inputValue(),'')
  assert.match(await input.getAttribute('placeholder'),/menu photo/)
  assert.deepEqual(errors,[])
  console.log('PASS composer IME, growth, image validation, selection, retry, photo-only, voice and manual tasks')
} finally {await browser.close()}
