const { execFileSync } = require('node:child_process')
const { createHash } = require('node:crypto')
const { mkdtempSync, readFileSync, readdirSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const assert = require('node:assert/strict')

// Pin tan8leddd/catalog-search-location so source, import and verify use the
// same catalog even after the source branch moves.
const defaultCommit = '8bb8b3ff8f50a81745825872da778f47c0673df8'
const catalog = 'backend/catalog_data/'
const fixtures = ['confidence','dietTemplates','dishes','ingredientNames','ingredients','religionFilters','restaurants','users']

function parseSource(root, commit) {
  const read = file => readFileSync(join(root, file), 'utf8')
  const json = file => JSON.parse(read(file))
  const venues = read(catalog + 'gz_venues_prototype_demo.jsonl').split(/\r?\n/).filter(Boolean).map(JSON.parse)
  const { dishes, ...dishHeader } = json(catalog + 'gz_dishes_for_complete_venues.json')
  const { by_dish_id:index, ...indexHeader } = json(catalog + 'dish_to_prototype_demo_venues_index.json')
  const imageMap = json('backend/dishImagesMap.json')
  const documents = {
    dishHeader, indexHeader,
    manifest: read(catalog + 'gz_venues_prototype_demo_manifest.csv'),
    taxonomy:json(catalog + 'rules/atomic_tags_taxonomy.json'),
    religion:json(catalog + 'rules/religion_filters.json'),
    names:json('backend/bilingualNamesMap.json'),
    notes:json('backend/dishNotesBilingual.json'),
  }
  for (const name of fixtures) documents['src/data/' + name + '.json'] = json('src/data/' + name + '.json')

  const venueIds = new Set(venues.map(v => v.venue_id))
  const dishIds = new Set(dishes.map(d => d.dish_id))
  assert.equal(venueIds.size, venues.length)
  assert.equal(dishIds.size, dishes.length)
  assert.ok(venues.length && dishes.length && !venueIds.has('GZ_M_RONGJI'))
  const reverse = new Map()
  for (const [id, entry] of Object.entries(index)) {
    assert.ok(dishIds.has(id), 'Unknown dish ' + id)
    assert.equal(entry.venue_count, entry.venue_ids.length)
    const positions = new Map(entry.venue_ids.map((v, i) => [v, i]))
    assert.equal(positions.size, entry.venue_ids.length)
    reverse.set(id, positions)
  }
  const links = []
  for (const v of venues) {
    const ids = v.path_b_menu_derived.matched_dish_ids
    ids.forEach((id, position) => {
      const other = reverse.get(id)
      assert.ok(other?.has(v.venue_id), 'Missing or duplicate menu reference ' + v.venue_id + '/' + id)
      links.push([v.venue_id, id, position, other.get(v.venue_id)])
      other.delete(v.venue_id)
    })
  }
  for (const other of reverse.values()) assert.equal(other.size, 0, 'Inconsistent reverse index')
  for (const id of Object.keys(imageMap)) assert.ok(dishIds.has(id), 'Unknown photo mapping ' + id)

  // Include even unassigned dish files without inventing mappings for them.
  const paths = new Set(Object.values(imageMap))
  for (const file of readdirSync(join(root,'public/images/dishes'))) paths.add('/images/dishes/' + file)
  for (const name of fixtures) {
    const raw = JSON.stringify(documents['src/data/' + name + '.json'])
    for (const path of raw.match(/\/images\/[\w/-]+\.webp/g) || []) paths.add(path)
  }
  const images = new Map(), imagePaths = []
  for (const path of paths) {
    assert.match(path, /^\/images\/(?:dishes\/)?[\w-]+\.webp$/)
    const bytes = readFileSync(join(root,'public',path))
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', path)
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', path)
    const sha = createHash('sha256').update(bytes).digest('hex')
    images.set(sha, bytes)
    imagePaths.push([path, sha])
  }
  const counts = {
    venues:venues.length, dishes:dishes.length, links:links.length, linkedDishes:reverse.size,
    mappedDishes:Object.keys(imageMap).length, documents:Object.keys(documents).length,
    paths:imagePaths.length, images:images.size, imageBytes:[...images.values()].reduce((n,b) => n+b.length, 0),
  }
  if (commit === defaultCommit) {
    assert.deepEqual([counts.venues, counts.dishes, counts.links, counts.linkedDishes, counts.mappedDishes],
      [1506,3086,15922,2388,2389])
    assert.deepEqual([counts.paths, counts.images], [2393,2327])
    // Discover requires both an image and a serving venue.
    for (const id of reverse.keys()) assert.ok(imageMap[id], 'Missing photo for linked dish ' + id)
  }
  return { commit, venues, dishes, imageMap, documents, links, images, imagePaths, counts }
}

function readSource(commit = defaultCommit) {
  assert.match(commit, /^[a-f0-9]{40}$/, 'Use a full Git commit ID')
  try {
    execFileSync('git', ['cat-file', '-e', commit + '^{commit}'], {stdio:'ignore'})
  } catch (cause) {
    throw new Error('Catalog commit unavailable. Run git fetch origin ' + commit + ' and retry.', {cause})
  }
  const root = mkdtempSync(join(tmpdir(), 'canacross-source-'))
  try {
    const archive = join(root, 'catalog.tar')
    execFileSync('git', ['archive', '--format=tar', '--output', archive, commit,
      'backend/catalog_data', 'backend/dishImagesMap.json', 'backend/dishNotesBilingual.json',
      'backend/bilingualNamesMap.json', 'src/data', 'public/images'])
    execFileSync('tar', ['-xf', archive, '-C', root])
    return parseSource(root, commit)
  } finally {
    rmSync(root, {recursive:true,force:true})
  }
}

module.exports = { readSource, defaultCommit }
if (require.main === module) {
  const data = readSource(process.argv[2])
  console.log(data.commit, data.counts)
}
