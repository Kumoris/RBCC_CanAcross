import { describe, expect, it } from 'vitest'
import { appendDishes, reviewBatch, sampleDishes, selectValid, typedDishes } from './menuRows'

describe('merchant menu import', () => {
  it('retains the illegible price as an unchecked draft and never confirms ingredients', () => {
    const input = {demo:true, photo:'/images/menu.svg'}
    const rows = appendDishes([],sampleDishes(),[])
    const {saved,remaining,issues} = reviewBatch({rows,input},[])
    expect(issues).toEqual([undefined,undefined,undefined,'price'])
    expect(saved.map(d => d.nameZh)).toEqual(['鲜虾肠粉','叉烧包','姜汁豆花'])
    expect(saved.every(d => d.status === 'saved' && !Object.keys(d.details).length)).toBe(true)
    expect(remaining).toEqual({input,rows:rows.slice(-1)})
    remaining.rows[0].dish.price = '20'
    remaining.rows[0].selected = true
    expect(reviewBatch(remaining,saved).remaining).toEqual({input:{},rows:[]})
  })
  it('splits lines conservatively and accepts one or both names', () => {
    const dishes = typedDishes(' 蛋挞 | Egg Tart | ￥ 8.50\n茶位０元\nMa Po Tofu, 22\n\n套餐A2 ')
    expect(dishes.map(({nameZh,nameEn,price})=>[nameZh,nameEn,price])).toEqual([
      ['蛋挞','Egg Tart','8.50'], ['茶位','','0'], ['','Ma Po Tofu','22'], ['套餐A2','','']
    ])
    expect(dishes.every(d=> !d.image && !d.demo)).toBe(true)
  })
  it('protects existing items and lets merchants choose among duplicates', () => {
    const dishes = typedDishes('Ｅｇｇ Tart 9\n茶位 0\n茶 位 2')
    const existing = typedDishes('egg tart 8')
    const rows = appendDishes([],dishes,existing)
    expect(rows.map(r=>r.selected)).toEqual([false,true,false])
    expect(reviewBatch({rows,input:{}},existing).issues).toEqual(['existing',undefined,'repeated'])
    rows[2].selected = true
    expect(reviewBatch({rows,input:{}},existing).saved).toEqual([])
    rows[1].selected = false
    expect(reviewBatch({rows,input:{}},existing).saved[0].price).toEqual('2')
    expect(selectValid(rows,existing).map(row=>row.selected)).toEqual([false,true,false])
  })
  it('rechecks edited names and price precision before saving', () => {
    const rows = appendDishes([],sampleDishes(),[])
    rows[0].dish.nameZh = '   '
    rows[0].dish.nameEn = ''
    rows[1].dish.price = '0.001'
    rows[2].dish.price = '-5'
    const result = reviewBatch({rows,input:{}},[])
    expect(result.issues).toEqual(['name','price','price','price'])
    expect(result.blocked).toBe(true)
    expect(result.remaining.rows).toEqual(rows)
  })
})
