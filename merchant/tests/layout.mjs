import {base,launch,shot,noOverflow} from './screen.mjs'
const b=await launch()
try{
const p=await b.newPage()
p.setDefaultTimeout(6000)
p.on('pageerror',e=>console.error(e))
for(const [width,height,name] of [[1440,950,'desktop'],[390,844,'mobile'],[820,1100,'tablet']]){
  await p.setViewportSize({width,height})
  await p.goto(base)
  await p.locator('.hero').waitFor()
  await shot(p,'home-'+name)
  await noOverflow(p,'home-'+name)
  if(name==='desktop'||name==='mobile'){
    await p.locator('.lang').click()
    await shot(p,'home-'+name+'-en')
    await p.locator('.lang').click()
  }
}
}finally{await b.close()}
