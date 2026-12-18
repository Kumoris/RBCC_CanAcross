const { isDeepStrictEqual } = require('node:util')
const { createPool, transaction } = require('../backend/database/connection.cjs')
const { createDatabaseMenu } = require('../backend/database/menu.cjs')
const { createLocalMenu, prepareChange, venueId, imageRoute } = require('../backend/localMenuStore.cjs')

// Explicit one-off transfer of the already public snapshot. Never walk the
// directory, read a visitor profile, or access draft/recording stores.
async function importPublished(pool, directory) {
  const local = createLocalMenu(directory)
  const snapshot = await local.read()
  const rows = []
  for (const row of snapshot.items) {
    const {localDishId, dishId, publishedAt, ...fields} = row
    if (typeof publishedAt !== 'string' || new Date(publishedAt).toISOString() !== publishedAt) {
      throw new Error('Invalid publication timestamp')
    }
    if (fields.imageRef?.startsWith(imageRoute)) {
      const file = fields.imageRef.slice(imageRoute.length)
      const bytes = await local.image(file)
      if (!bytes) throw new Error('Missing published photo')
      fields.imageRef = 'data:image/' + (file.endsWith('.jpg') ? 'jpeg' : 'webp') + ';base64,' + bytes.toString('base64')
    }
    const { next, image } = prepareChange({items:[],revision:0},localDishId,0,fields)
    next.publishedAt = publishedAt
    if (next.dishId !== dishId || !isDeepStrictEqual(next,row)) throw new Error('Invalid publication or photo hash')
    rows.push({next,image})
  }
  if (snapshot.revision < rows.length) throw new Error('Invalid menu revision')
  return transaction(pool, async db=>{
    await db.query('select 1 from canacross.menus where venue_id=$1 for update',[venueId])
    const current = await createDatabaseMenu(db).read()
    if (isDeepStrictEqual(current.items,snapshot.items)) return {reused:true, items:rows.length}
    if (current.revision || current.items.length) throw new Error('Target menu already in use. No changes applied.')
    for (const [i,{next,image}] of rows.entries()) {
      if (image.bytes) {
        await db.query(`insert into canacross.published_photos(path,bytes) values ($1,$2)
          on conflict(path) do nothing`,[image.imageRef,image.bytes])
      }
      await db.query(`insert into canacross.published_dishes(venue_id,local_id,revision,data)
        values ($1,$2,$3,$4)`,[venueId,next.localDishId,snapshot.revision-i,next])
    }
    await db.query('update canacross.menus set revision=$1 where venue_id=$2',[snapshot.revision,venueId])
    const saved = await createDatabaseMenu(db).read()
    if (!isDeepStrictEqual(saved.items,snapshot.items)) throw new Error('Published menu verification failed')
    return {items:rows.length,revision:saved.revision,uploadedPhotos:rows.filter(row=>row.image.bytes).length}
  })
}

async function main() {
  const pool = createPool()
  try {
    console.log('Published menu',await importPublished(pool,process.env.LOCAL_MENU_DIR || 'backend/data/local-menu-demo'))
  } finally {
    await pool.end()
  }
}
if (require.main === module) main().catch(error=>{
  console.error('[published menu]', error.code || '', error.message)
  process.exitCode = 1
})
module.exports = { importPublished }
