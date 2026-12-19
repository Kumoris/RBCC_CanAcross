const { imageRoute, prepareChange, venueId } = require('../localMenuStore.cjs')
const { transaction } = require('./connection.cjs')

async function snapshot(db) {
  const { rows:[menu] } = await db.query(`select m.revision, coalesce((
    select jsonb_agg(d.data order by d.revision desc) from canacross.published_dishes d
    where d.venue_id=m.venue_id), '[]'::jsonb) as items
    from canacross.menus m where m.venue_id=$1`,[venueId])
  if (!menu) throw new Error('Missing merchant menu')
  return { schemaVersion:1, storage:'postgres', venueId, ...menu }
}

function createDatabaseMenu(pool) {
  return {
    read:()=>snapshot(pool),
    async version() {
      const {rows:[menu]} = await pool.query('select revision from canacross.menus where venue_id=$1',[venueId])
      return menu.revision
    },
    async image(file) {
      if (!/^[a-f0-9]{64}\.(jpg|webp)$/.test(file)) return null
      const {rows} = await pool.query(`select p.bytes from canacross.published_photos p
        join canacross.published_dishes d on d.photo_path=p.path
        where p.path=$1 and d.venue_id=$2 limit 1`,[imageRoute+file,venueId])
      return rows[0]?.bytes || null
    },
    change(id, expected, dish) {
      return transaction(pool, async db=>{
        // Lock first, then read a fresh snapshot in READ COMMITTED. Two backend
        // processes can never apply different edits to the same revision.
        await db.query('select 1 from canacross.menus where venue_id=$1 for update',[venueId])
        const old = await snapshot(db)
        const {updated, prior, next, image, result} = prepareChange(old,id,expected,dish)
        if (!updated) return result
        if (image?.bytes) {
          await db.query(`insert into canacross.published_photos(path,bytes) values ($1,$2)
            on conflict(path) do nothing`,[image.imageRef,image.bytes])
        }
        if (next) {
          await db.query(`insert into canacross.published_dishes(venue_id,local_id,revision,data)
            values ($1,$2,$3,$4) on conflict(venue_id,local_id) do update
            set revision=excluded.revision, data=excluded.data`,[venueId,id,updated.revision,next])
        } else {
          await db.query('delete from canacross.published_dishes where venue_id=$1 and local_id=$2',[venueId,id])
        }
        if (prior?.imageRef?.startsWith(imageRoute) && prior.imageRef !== next?.imageRef) {
          await db.query(`delete from canacross.published_photos p where path=$1
            and not exists(select from canacross.published_dishes d where d.photo_path=p.path)`,[prior.imageRef])
        }
        await db.query('update canacross.menus set revision=$2 where venue_id=$1',[venueId,updated.revision])
        return result
      })
    },
  }
}

module.exports = {createDatabaseMenu}
