import {describe,expect,it} from 'vitest'
import {chooseTask,hasBatch,seed,updateDish} from './data'

describe('merchant workspace',()=>{
  it('keeps a saved version while a draft is edited, then replaces it by ID',()=>{
    const start = seed()
    const original = start.dishes[0]
    const edit = {...original,price:'35'}
    const draft = updateDish(start,edit)
    expect(draft.dishes[0].price).toBe(original.price)
    expect(draft.drafts[0]).toMatchObject({price:'35',status:'draft'})
    const saved = updateDish(draft,edit,true)
    expect(saved.dishes[0]).toMatchObject({price:'35',status:'saved'})
    expect(saved.dishes.length).toBe(start.dishes.length)
    expect(saved.drafts).toEqual(start.drafts)
  })
  it('keeps an unfinished import discoverable even before creating a row',()=>{
    expect(hasBatch(seed().batch)).toBe(false)
    expect(hasBatch({input:{text:'未完成'},rows:[]})).toBe(true)
  })
  it('suggests a task without submitting it',()=>{
    expect(chooseTask('change opening hours')).toBe('store')
    expect(chooseTask('识别菜单')).toBe('menu')
    expect(chooseTask('虾饺 15')).toBe('dish')
  })
})
