async function activeRelease(db) {
  const { rows } = await db.query('select id, counts from canacross.releases where active')
  if (!rows[0]) throw new Error('No active catalog. Run npm run db:import first.')
  return rows[0]
}

// Pin every query to the same immutable release, including image URLs. A
// second importer cannot switch any of the results halfway through a read.
async function readCatalog(db) {
  const { id, counts } = await activeRelease(db)
  const query = async sql => (await db.query(sql, [id])).rows
  const docs = await query('select name, data from canacross.documents where release_id=$1')
  const documents = Object.fromEntries(docs.map(({name,data}) => [name, data]))
  const venues = await query('select data from canacross.venues where release_id=$1 order by position')
  const dishes = await query(`select d.data, p.sha from canacross.dishes d
    left join canacross.image_paths p on p.release_id=d.release_id and p.path=d.image_path
    where d.release_id=$1 order by d.position`)
  const index = await query(`select dish_id, array_agg(venue_id order by venue_position) as venues
    from canacross.venue_dishes where release_id=$1 group by dish_id`)
  const images = Object.fromEntries(dishes.filter(d=>d.sha)
    .map(d=>[d.data.dish_id,'/api/v1/catalog/images/' + d.sha + '.webp']))
  if (venues.length !== counts.venues || dishes.length !== counts.dishes ||
      index.length !== counts.linkedDishes || index.reduce((sum,i)=>sum+i.venues.length,0) !== counts.links ||
      Object.keys(images).length !== counts.mappedDishes || docs.length !== counts.documents) {
    throw new Error('Catalog is incomplete. Verify the active release.')
  }
  return {
    id, venues:venues.map(row=>row.data), dishes:dishes.map(row=>row.data),
    inverse:new Map(index.map(row=>[row.dish_id,row.venues])), images,
    names:documents.names, notes:documents.notes, taxonomy:documents.taxonomy,
    religion:documents.religion, ingredientNames:documents['src/data/ingredientNames.json'],
  }
}

async function serveCatalogImage(db, sha, res) {
  const { rows } = await db.query('select bytes from canacross.catalog_images where sha=$1', [sha])
  if (!rows.length) return res.writeHead(404).end()
  res.writeHead(200, { 'Content-Type':'image/webp', 'Content-Length':rows[0].bytes.length,
    'Cache-Control':'public, max-age=31536000, immutable', 'X-Content-Type-Options':'nosniff' })
  res.end(rows[0].bytes)
}

module.exports = { activeRelease, readCatalog, serveCatalogImage }
