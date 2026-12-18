import { describe, expect, it } from 'vitest'
import {
  canLoadExample, confirmStore, hasName, refreshStoreExample, sampleStore, storefrontPhoto, suggested, validSpend,
} from './storeFlow'

describe('Store guide', () => {
  const sample = sampleStore({ audio: '/audio/store-zh.wav' }, zh => zh)

  it('limits the photo fixture to the visible bilingual sign, specialties and hours', () => {
    const photo = sampleStore({photo:storefrontPhoto}, zh=>zh)
    expect(photo).toMatchObject({
      nameZh:'榕记点心', nameEn:'Rong Ji Dim Sum', cuisine:'广式早茶、点心、肠粉', hours:'07:00–21:00',
      address:'',phone:'',spend:'',kitchen:'',certification:'',evidence:'',confirmed:false,
    })
    expect(suggested(photo,'cuisine')).toBe(true)
    expect(suggested({...photo,spend:'40'},'spend')).toBe(false)
    expect(suggested({...photo,address:'广州市荔湾区'},'address')).toBe(false)
    expect(sampleStore({photo:storefrontPhoto,text:'介绍'},zh=>zh).spend).toBe('40')
  })

  it('updates the old photo in local drafts, keeping edits, recordings and confirmed values', () => {
    const old = sampleStore({photo:'/images/canton-tower-dining.jpg'},zh=>zh)
    expect(refreshStoreExample(old)).toMatchObject({input:{photo:storefrontPhoto},address:'',spend:''})
    expect(refreshStoreExample({...old,spend:'68',address:'街道 8 号'})).toMatchObject({spend:'68',address:'街道 8 号'})
    expect(refreshStoreExample({...old,input:{...old.input,audio:'store.wav'}}).spend).toBe('40')
    expect(refreshStoreExample(confirmStore(old)).address).toBe('广州市荔湾区')
    expect(refreshStoreExample({...old,input:{photo:'data:image/jpeg;base64,upload'}}).input.photo).toBe('data:image/jpeg;base64,upload')
  })

  it('extracts only fixture values and leaves phone, certification and kitchen details unknown', () => {
    expect(sample).toMatchObject({
      address: '广州市荔湾区', hours: '07:00–21:00', spend: '40', phone: '',
      certification: '', evidence: '', kitchen: '', confirmed: false,
      input: { demo: true, audio: '/audio/store-zh.wav' },
    })
    expect(suggested(sample, 'address')).toBe(true)
    expect(suggested(sample, 'kitchen')).toBe(false)
    expect(suggested({ ...sample, input: {} }, 'address')).toBe(false)
    expect(suggested({ ...sample, hours: '每天 07:00–21:00' }, 'hours')).toBe(false)
    expect(suggested(sampleStore({}, (_, en) => en), 'cuisine')).toBe(true)
  })

  it('requires confirmation before replacing a real draft, media or a saved store', () => {
    const initial = { ...sample, input: {}, address: '', hours: '', cuisine: '' }
    expect(canLoadExample(initial)).toBe(true)
    expect(canLoadExample({ ...initial, nameZh: '新记' })).toBe(false)
    expect(canLoadExample({ ...initial, input: { photo: 'data:image/jpeg;base64,x' } })).toBe(false)
    expect(canLoadExample(confirmStore(initial))).toBe(false)
  })

  it('allows partial details and a single name, preserving unknowns and manual edits', () => {
    expect(hasName({ ...sample, nameEn: '', nameZh: ' ' })).toBe(false)
    const draft = { ...sample, step: 5, nameZh: '', nameEn: 'Test ', phone: ' 1234 ' }
    expect(hasName(draft)).toBe(true)
    const saved = confirmStore(draft)
    expect(saved).toMatchObject({
      step: 0, confirmed: true, nameEn: 'Test', nameZh: '', phone: '1234',
      certification: '', evidence: '', kitchen: '',
    })
    expect(suggested(saved, 'address')).toBe(false)
    expect(draft.phone).toEqual(' 1234 ')
  })

  it('allows missing spend and rejects malformed or negative currency', () => {
    expect(['', '0', '40', '19.80'].every(validSpend)).toBe(true)
    expect(['-1', '15.025', '1e2', 'abc'].some(validSpend)).toBe(false)
  })
})
