import {blankDish,facts,type Batch,type Dish,type Store,type Category,type T} from './model'
import type {Conversation} from './ai/assistant'
import { refreshStoreExample } from './storeFlow'

export type Data = {
  lang:'zh'|'en'
  dishes:Dish[]
  drafts:Dish[]
  batch:Batch
  store:Store
  storeDraft?:Store
  conversations?:Conversation[]
}

export function seed():Data {
  const item=(id:string,nameZh:string,nameEn:string,price:string,category:Category, details?:Dish['details']):Dish=>{
    const image='/images/'+id+'.webp'
    return {...blankDish(),id,nameZh,nameEn,price,category,image,details:details??{},status:details?'draft':'saved',demo:true,input:{photo:image,demo:true}}
  }
  return {
    lang:'zh', store:{nameZh:'榕记点心',nameEn:'Rong Ji Dim Sum',spend:'40',address:'',phone:'',hours:'',cuisine:'',kitchen:'',certification:'',evidence:'',confirmed:false,step:0,input:{},initialExample:true},
    drafts:[
      item('chow-fun','干炒牛河','Beef Chow Fun','32','rice',{cookingOil:{value:'',status:'unknown'}}),
      item('tarts','酥皮蛋挞','Flaky Egg Tarts','16','dessert',{allergens:{value:'鸡蛋、牛奶 / Egg, milk',status:'suggested'}}),
      item('congee','荔湾艇仔粥','Sampan Congee','22','rice',{broth:{value:'鱼汤 / Fish stock ? 猪骨汤 / Pork stock',status:'conflict'}})
    ],
    dishes:[
      item('wonton','鲜虾云吞面','Shrimp Wonton Noodles','28','rice'),
      item('pudding','红豆双皮奶','Red Bean Milk Pudding','18','dessert'),
      item('turnip-cake','香煎萝卜糕','Pan-fried Turnip Cake','16','dimSum'),
      item('gai-lan','蚝油芥兰','Chinese Broccoli','24','main'),
      item('fish','清蒸鲈鱼','Steamed Sea Bass','68','main')
    ],
    batch:{rows:[],input:{}}
  }
}
export function nameOf(item:Pick<Dish,'nameZh'|'nameEn'>, t:T){
  return t(item.nameZh,item.nameEn)||item.nameZh||item.nameEn||t('未命名','Untitled')
}
export function pendingInfo(dish:Dish,t:T){
  const find=(state:string)=>facts.find(k=>dish.details[k]?.status===state)
  const key=find('conflict')||find('suggested')||find('unknown')
  const field=key&&{
    cookingOil:t('烹调用油','Cooking oil'),broth:t('汤底配方','Broth recipe'),sauces:t('酱料','Sauces'),
    method:t('烹饪方式','Cooking method'),crossContact:t('厨房交叉接触','Cross-contact'),
    allergens:t('过敏原','Allergens'),ingredients:t('食材','Ingredients')
  }[key]
  const status=key?dish.details[key]?.status:'unknown'
  if(status==='conflict')return ['conflict',t('信息冲突','Conflict'),t(field+'记录有冲突','Conflicting entries · '+field)]
  if(status==='suggested')return ['suggested',t('AI 建议','AI suggestion'),t('核对'+field+'建议','Review suggestion · '+field)]
  return ['unknown',t('待核实','To verify'),field?t('请确认'+field,'Check '+field.toLowerCase()):t('补充菜品资料','Complete dish details')]
}
export function updateDish(data:Data,item:Dish,saved=false):Data{
  const rest=data.drafts.filter(d=>d.id!==item.id)
  return saved?{...data,drafts:rest,dishes:[{...item,status:'saved'},...data.dishes.filter(d=>d.id!==item.id)]}
    :{...data,drafts:[{...item,status:'draft'},...rest]}
}
export function hasBatch(b:Batch){
  return Boolean(b.rows.length||b.input.text||b.input.photo||b.input.audio)
}
export function pendingCount(data:Data){
  return data.drafts.length+Number(hasBatch(data.batch))+Number(!!data.storeDraft)+(data.conversations?.length??0)
}
export function chooseTask(raw:string){
  if(/门店|店铺|电话|营业|地址|餐厅|商户|商家|店名|store|hours|shop|restaurant|address/i.test(raw))return 'store'
  if(/菜单|批量|餐牌|menu|import|\n/i.test(raw))return 'menu'
  return 'dish'
}

let dbPromise:Promise<IDBDatabase>|undefined
function database(){
  if(!dbPromise) dbPromise=new Promise((resolve,reject)=>{
    const req=indexedDB.open('canacross-merchant',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('work')
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
    req.onblocked=()=>reject(new Error('Database blocked'))
  })
  return dbPromise
}
export async function loadData():Promise<Data>{
  const db=await database()
  return new Promise((resolve,reject)=>{
    const req=db.transaction('work').objectStore('work').get('v1')
    req.onsuccess=()=>{
      const data:Data = req.result??seed()
      data.store=refreshStoreExample(data.store)
      if(data.storeDraft)data.storeDraft=refreshStoreExample(data.storeDraft)
      resolve(data)
    }
    req.onerror=()=>reject(req.error)
  })
}
export async function persist(data:Data) {
  const db=await database()
  return new Promise<void>((resolve,reject)=>{
    const tx=db.transaction('work','readwrite')
    tx.oncomplete=()=>resolve()
    tx.onabort=()=>reject(tx.error)
    tx.objectStore('work').put(data,'v1')
  })
}
