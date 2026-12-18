import {dishPhoto,facts,type Dish, type Fact, type Detail} from '../model'

export type PublicDish = Pick<Dish,'nameZh'|'nameEn'|'category'> & {
  priceFen:number
  facts:Partial<Record<Fact,Detail>>
  imageRef:string | null
}

export function toPublicDish(dish:Dish, imageRef:string | null):PublicDish {
  const {nameZh,nameEn,category} = dish
  if (dish.status !== 'saved' || (!nameZh.trim() && !nameEn.trim())) throw Error('invalid')
  const price = dish.price.trim()
  const [whole, decimal = ''] = price.split('.')
  const priceFen = Number(whole + decimal.padEnd(2,'0'))
  if (!/^\d+(?:\.\d{1,2})?$/.test(price) || !Number.isSafeInteger(priceFen)) throw Error('invalid')
  const entries:PublicDish['facts'] = {}
  for (const key of facts) {
    const fact = dish.details[key]
    if (!fact) continue
    if (fact.status === 'conflict') throw Error('conflict')
    if (fact.status === 'confirmed' && !fact.value.trim()) throw Error('invalid')
    // Exclude draft text, audio, conversations, alternatives and AI analysis metadata.
    if (fact.value.trim()) entries[key] = {value:fact.value.trim(), status:fact.status}
  }
  return {nameZh:nameZh.trim(),nameEn:nameEn.trim(),category,priceFen,facts:entries,imageRef}
}

async function displayPhoto(source:string) {
  if (/^\/images\/[\w-]+\.webp$/.test(source)) return source
  if (!/^data:image\/(jpeg|png|webp|avif|gif|bmp);base64,/.test(source)) throw Error('photo')
  const image = new Image()
  image.src = source
  await image.decode()
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 1000 / Math.max(image.naturalWidth,image.naturalHeight))
  canvas.width = Math.max(1,Math.round(image.naturalWidth * scale))
  canvas.height = Math.max(1,Math.round(image.naturalHeight * scale))
  const context = canvas.getContext('2d')
  if (!context) throw Error('photo')
  context.drawImage(image,0,0,canvas.width,canvas.height)
  for (const quality of [.84,.68,.5,.34]) {
    const data = canvas.toDataURL('image/jpeg', quality)
    if (data.startsWith('data:image/jpeg;base64,') && data.length < 349500) return data
  }
  throw Error('photo')
}

// Reuse the encoded display copy while the immutable saved dish is on screen.
const uploads = new WeakMap<Dish,Promise<string>>()
export async function publicationPhoto(dish:Dish) {
  const source=dishPhoto(dish)
  if (!source) return null
  let upload=uploads.get(dish)
  if (!upload) {
    upload=displayPhoto(source).catch(()=>{
      uploads.delete(dish)
      throw Error('photo')
    })
    uploads.set(dish,upload)
  }
  return upload
}

// Compare the same JPEG bytes the local server uses for its content-addressed URLs.
export async function photoMatches(dish:Dish, published:string|null) {
  const source=dishPhoto(dish)
  if (!source || !published || !source.startsWith('data:')) return source===published
  const data=await publicationPhoto(dish)
  if (!data) return false
  const bytes=Uint8Array.from(atob(data.split(',')[1]),c=>c.charCodeAt(0))
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
  return published.endsWith('/'+Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('')+'.jpg')
}
