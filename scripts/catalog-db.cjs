const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { isDeepStrictEqual } = require('node:util')
const { readSource } = require('./catalog-source.cjs')
const { createPool, transaction } = require('../backend/database/connection.cjs')

async function inspect(db) {
  const { rows:[status] } = await db.query(`select current_setting('server_version') as version,
    pg_database_size(current_database())::bigint as bytes,
    to_regnamespace('canacross') is not null as existing,
    to_regclass('canacross.schema_version') is not null as recognized,
    to_regclass('canacross.current_venues') is not null as current_views,
    (select count(*) from pg_tables where schemaname='public') as public_tables`)
  if (status.existing) {
    if (!status.recognized || (await db.query('select version from canacross.schema_version')).rows[0]?.version !== 1) {
      throw new Error('Unrecognized canacross schema. No changes applied.')
    }
    status.releases = (await db.query('select id, active, counts from canacross.releases')).rows
    status.published = (await db.query('select count(*)::int as n from canacross.published_dishes')).rows[0].n
    status.api_access = (await db.query(`select rolname, has_schema_privilege(oid, 'canacross', 'USAGE') as access
      from pg_roles where rolname in ('anon','authenticated')`)).rows
  }
  return status
}

// The column lists are fixed below. Only values pass through as bind parameters,
// including binary WebP data (no base64 expansion).
async function insertRows(db, target, rows, size) {
  for (let i=0; i<rows.length; i+=size) {
    const values = []
    const tuples = rows.slice(i,i+size).map(row =>
      '(' + row.map(value => '$'+values.push(value)).join(',') + ')')
    await db.query('insert into canacross.' + target + ' values ' + tuples.join(','), values)
  }
}

async function verify(db, source) {
  const {commit, counts} = source
  const query = async sql => (await db.query(sql, [commit])).rows
  const actual = (await query(`select
    (select count(*)::int from canacross.venues where release_id=$1) as venues,
    (select count(*)::int from canacross.dishes where release_id=$1) as dishes,
    (select count(*)::int from canacross.venue_dishes where release_id=$1) as links,
    (select count(distinct dish_id)::int from canacross.venue_dishes where release_id=$1) as "linkedDishes",
    (select count(image_path)::int from canacross.dishes where release_id=$1) as "mappedDishes",
    (select count(*)::int from canacross.documents where release_id=$1) as documents,
    (select count(*)::int from canacross.image_paths where release_id=$1) as paths,
    count(*)::int as images, sum(octet_length(bytes))::int as "imageBytes"
    from canacross.catalog_images where sha in
      (select sha from canacross.image_paths where release_id=$1) and sha=encode(sha256(bytes),'hex')`))[0]
  if (!isDeepStrictEqual(actual, counts)) throw new Error('Catalog or image integrity check failed')
  const paths = await query('select path, sha from canacross.image_paths where release_id=$1')
  const documents = await query('select name, data from canacross.documents where release_id=$1')
  const links = await query(`select venue_id, dish_id, menu_position, venue_position
    from canacross.venue_dishes join canacross.venues using(release_id,venue_id)
    where release_id=$1 order by position,menu_position`)
  if (!isDeepStrictEqual(new Map(paths.map(p=>[p.path,p.sha])), new Map(source.imagePaths)) ||
      !isDeepStrictEqual(Object.fromEntries(documents.map(d=>[d.name,d.data])), source.documents) ||
      !isDeepStrictEqual(links.map(r=>[r.venue_id,r.dish_id,r.menu_position,r.venue_position]),source.links)) {
    throw new Error('Catalog mapping, document or ordering mismatch')
  }
  const venues = await query('select data from canacross.venues where release_id=$1 order by position')
  const dishes = await query('select data, image_path from canacross.dishes where release_id=$1 order by position')
  if (venues.some((row,i)=>!isDeepStrictEqual(row.data, source.venues[i])) ||
      dishes.some((row,i)=>!isDeepStrictEqual(row.data, source.dishes[i]) ||
        row.image_path !== (source.imageMap[row.data.dish_id] ?? null))) throw new Error('Catalog data mismatch')
  return actual
}

async function importCatalog(pool, source, progress = () => {}) {
  return transaction(pool, async db => {
    await db.query("select pg_advisory_xact_lock(hashtext('canacross.import'))")
    const status = await inspect(db)
    progress('Preflight',status)
    if (!status.existing) await db.query(readFileSync(join(__dirname, '../backend/database/001_catalog.sql'), 'utf8'))
    if (!status.current_views) await db.query(readFileSync(join(__dirname, '../backend/database/002_current_views.sql'), 'utf8'))
    const {commit, counts} = source
    const existing = status.releases?.find(row=>row.id===commit)
    if (!existing) {
      await db.query('insert into canacross.releases(id,counts) values ($1,$2)', [commit,counts])
      await insertRows(db,'documents(release_id,name,data)',Object.entries(source.documents)
        .map(([name,data])=>[commit,name,JSON.stringify(data)]),20)
      progress('Uploading images',counts.images)
      const known = new Set((await db.query('select sha from canacross.catalog_images')).rows.map(r=>r.sha))
      await insertRows(db,'catalog_images(sha,bytes)',[...source.images].filter(([sha])=>!known.has(sha)),40)
      await insertRows(db,'image_paths(release_id,path,sha)',source.imagePaths.map(row=>[commit,...row]),1000)
      progress('Uploading catalog',counts.links)
      await insertRows(db,'venues(release_id,venue_id,position,data)',source.venues
        .map((v,i)=>[commit,v.venue_id,i,v]),100)
      await insertRows(db,'dishes(release_id,dish_id,position,data,image_path)',source.dishes
        .map((d,i)=>[commit,d.dish_id,i,d,source.imageMap[d.dish_id] || null]),200)
      await insertRows(db,'venue_dishes(release_id,venue_id,dish_id,menu_position,venue_position)',
        source.links.map(row=>[commit,...row]),2000)
    } else if (!isDeepStrictEqual(existing.counts, counts)) {
      throw new Error('Existing release metadata mismatch. No changes applied.')
    }
    progress('Verifying',commit)
    await verify(db, source)
    if (!existing?.active) {
      await db.query('update canacross.releases set active=false where active')
      await db.query('update canacross.releases set active=true where id=$1', [commit])
    }
    const {rows:[current]} = await db.query(`select
      (select count(*)::int from canacross.current_venues) as venues,
      (select count(*)::int from canacross.current_dishes) as dishes,
      (select count(*)::int from canacross.current_venue_dishes) as links`)
    if (Object.keys(current).some(k=>current[k]!==counts[k])) throw new Error('Active view mismatch')
    return { id:commit, reused:!!existing, counts }
  })
}

async function main([command, commit]) {
  const pool = createPool()
  try {
    if (command === 'check') return console.log(await inspect(pool))
    if (!['import','verify'].includes(command)) throw new Error('Expected check, import or verify')
    const data = readSource(commit)
    if (command === 'import') console.log('Committed', await importCatalog(pool,data,console.log))
    else {
      const active = (await inspect(pool)).releases?.find(row=>row.active)
      if (active?.id !== data.commit || !isDeepStrictEqual(active.counts,data.counts)) throw new Error('Unexpected active release')
      console.log('Verified',data.commit,await verify(pool,data))
    }
  } finally {
    await pool.end()
  }
}

if (require.main === module) main(process.argv.slice(2)).catch(error=>{
  console.error('[catalog]', error.code || '', error.message)
  process.exitCode = 1
})
module.exports = { inspect, importCatalog, verify }
