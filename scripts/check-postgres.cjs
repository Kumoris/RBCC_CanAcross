const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { randomBytes } = require('node:crypto')
const { once } = require('node:events')
const { execFileSync } = require('node:child_process')
const { connectionOptions, createPool } = require('../backend/database/connection.cjs')
const { createProfileServer } = require('../backend/server.cjs')
const { createDatabaseMenu } = require('../backend/database/menu.cjs')
const { importCatalog, inspect } = require('./catalog-db.cjs')
const { readSource } = require('./catalog-source.cjs')

async function endpoints(pool, aiOptions = {env:{}}) {
  const server = createProfileServer(undefined, '/no-file-catalog', aiOptions, {pool})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const base='http://127.0.0.1:'+server.address().port
  const call=(url,method='GET',body,headers={}) => fetch(base+url,{
    method,body:Buffer.isBuffer(body) ? body : JSON.stringify(body),
    headers:{origin:base,'content-type':'application/json',...headers},
  })
  return {server,call}
}

// Mock only the external model. Both Lens routes use the real server and the
// scan must resolve photos and ingredient clues from the imported catalog.
const scanFixture = {
  env:{AI_ENABLED:'true',AI_API_KEY:'test-key'},
  fetch:async () => {
    const content=JSON.stringify({imageType:'food',sourceLanguage:'zh',dishes:[{
      nameZh:'双皮奶',nameEn:'Double skin milk',needsReview:false,potentialHiddenIngredients:['猪油'],
    }]})
    return Response.json({choices:[{finish_reason:'stop',message:{role:'assistant',content}}]})
  },
}

async function checkScan(guest) {
  const photo=readFileSync('public/images/pudding.webp')
  const analysis=await guest.call('/api/v1/scan/analyze','POST',photo,{'content-type':'image/webp'})
  assert.equal(analysis.status,200)
  const {dishes:[dish]}=await analysis.json()
  const match=async hints=>{
    const response=await guest.call('/api/v1/scan/match','POST',{
      profile:{answers:{completed:['diet'],veg:'蛋奶素'}},
      dishes:[{nameZh:dish.nameZh,nameEn:dish.nameEn,needsReview:dish.needsReview,hints}],
    })
    assert.equal(response.status,200)
    return (await response.json())[0]
  }
  const result=await match(dish.potentialHiddenIngredients)
  assert.equal(result.status,'NEEDS_CONFIRMATION')
  assert.ok(result.risks.some(r=>r.id==='lard'))
  assert.match(result.recipe.dishImage,/^\/api\/v1\/catalog\/images\//)
  assert.deepEqual(Buffer.from(await (await guest.call(result.recipe.dishImage)).arrayBuffer()),photo)
  assert.equal((await match([])).status,'MATCHED')
  console.log('PASS Lens scan, PostgreSQL catalog photos and per-scan lard checks')
}

async function run(url) {
  const config={SUPABASE_DB_URL:url}
  const source=readSource()
  const db=createPool(config), other=createPool(config)
  const instances=[]
  try {
    assert.equal((await importCatalog(db,source)).reused,false)
    const broken={...source,commit:'f'.repeat(40),counts:{...source.counts,links:0}}
    await assert.rejects(importCatalog(db,broken),/integrity check failed/)
    assert.equal((await inspect(other)).releases.length,1)

    // Optional two-window Chrome run on a new, empty loopback test database.
    if(process.argv.includes('--browser')) {
      execFileSync(process.execPath,['scripts/check-local-menu.mjs','--test-postgres'],{
        stdio:'inherit',env:{...process.env,CANACROSS_TEST_DB_URL:url},
      })
    }
    if(process.argv.includes('--public')) {
      const flags=process.argv.includes('--live-auth') ? ['--live-auth'] : []
      execFileSync(process.execPath,['scripts/check-public-menu.mjs',...flags],{
        stdio:'inherit',env:{...process.env,CANACROSS_TEST_DB_URL:url},
      })
    }
    const merchant=await endpoints(db)
    instances.push(merchant.server)
    const guest=await endpoints(other,scanFixture)
    instances.push(guest.server)
    const api='/api/v1/local-menu', catalog='/api/v1/catalog'
    const meta=await (await guest.call(catalog+'/meta')).json()
    assert.equal(meta.catalogRelease,source.commit)
    assert.equal(meta.totalVenues,source.counts.venues)
    assert.equal(meta.totalDishes,source.counts.dishes)
    assert.equal(meta.verifiedImageDishCount,source.counts.mappedDishes)
    await checkScan(guest)
    const taste=await (await guest.call('/api/v1/taste-of-home/catalog')).json()
    assert.equal(taste.restaurants.length,source.counts.venues)
    assert.equal(taste.recipes.length,source.counts.linkedDishes)
    const withPhotos = taste.recipes.filter(d => d.image)
    const discover = await (await guest.call(catalog+'/dishes/query','POST',{
      radiusKm:null, onlyWithVerifiedImage:true, limit:1,
    })).json()
    assert.equal(discover.pagination.total, withPhotos.length)
    const photo=withPhotos[0]
    const asset=await guest.call(photo.image)
    assert.equal(asset.headers.get('content-type'),'image/webp')
    const sha=new Map(source.imagePaths).get(source.imageMap[photo.id])
    assert.deepEqual(Buffer.from(await asset.arrayBuffer()),source.images.get(sha))
    assert.equal((await guest.call(catalog+'/venues/'+source.venues.at(-1).venue_id)).status,200)

    const menu=createDatabaseMenu(other)
    const revision=await menu.version()
    const bytes=readFileSync('public/images/rolls.webp')
    const dish={nameZh:'鲜虾肠粉',priceFen:2850,category:'rice',facts:{cookingOil:{value:'猪油',status:'confirmed'}},
      imageRef:'data:image/webp;base64,'+bytes.toString('base64')}
    const path=api+'/dishes/test'
    const put=(expectedRevision,data=dish)=>merchant.call(path,'PUT',{expectedRevision,dish:data})
    assert.equal((await put(revision)).status,201)
    assert.equal((await (await put(revision)).json()).revision,revision+1)
    const detail=async()=> (await guest.call(catalog+'/venues/GZ_M_RONGJI','POST',
      {profile:{answers:{avoid:['不吃猪肉'],porkDetails:[]}}})).json()
    const initial=await detail()
    const [item]=initial.dishes
    assert.equal(initial.revision,revision+1)
    assert.equal(item.dishPriceRmb,28.5)
    assert.ok(item.pendingChecks.some(check=>check.ruleId==='PORK_SCOPE'))
    assert.deepEqual(Buffer.from(await (await guest.call(item.dishImage)).arrayBuffer()),bytes)
    assert.equal((await put(revision,{...dish,priceFen:0})).status,409)
    const results=await Promise.all([
      put(revision+1,{...dish,priceFen:3100}),
      guest.call(path,'PUT',{expectedRevision:revision+1,dish:{...dish,priceFen:3200}}),
    ])
    assert.deepEqual(results.map(r=>r.status).sort(),[200,409])
    assert.equal((await detail()).dishes[0].dishPriceRmb,results[0].ok?31:32)
    await menu.change('second',revision+2,dish)
    assert.equal((await importCatalog(db,source)).reused,true)
    assert.equal((await menu.read()).items.length,2)
    await menu.change('second',revision+3,null)
    assert.equal((await guest.call(item.dishImage)).status,200)
    assert.equal((await merchant.call(path,'DELETE',undefined,{'if-match':'"'+(revision+4)+'"'})).status,200)
    assert.equal((await detail()).dishes.length,0)
    assert.equal((await guest.call(item.dishImage)).status,404)
    assert.equal((await (await guest.call(api+'/version')).json()).revision,revision+5)
    console.log('PASS catalog rollback, reimport, image bytes, two servers, version conflicts, dietary checks and removal')
  } finally {
    await Promise.all(instances.map(server=>new Promise(resolve=>server.close(resolve))))
    await Promise.all([db.end(),other.end()])
  }
}

async function main() {
  const config={SUPABASE_DB_URL:process.env.CANACROSS_TEST_DB_URL}
  if (connectionOptions(config).host !== '127.0.0.1') throw new Error('Tests require a separate local PostgreSQL cluster')
  const admin=createPool(config)
  const name='canacross_test_'+randomBytes(8).toString('hex')
  try {
    await admin.query('create database '+name)
    try {
      const url=new URL(config.SUPABASE_DB_URL)
      url.pathname='/'+name
      await run(url.href)
    } finally {
      // Only the throwaway database created by this test can reach this branch.
      await admin.query('drop database '+name)
    }
  } finally {
    await admin.end()
  }
}
main().catch(err=>{console.error(err.message,err.stack?.split('\n').slice(1,5));process.exitCode=1})
