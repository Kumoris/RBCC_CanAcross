import type { ReactNode } from 'react'

export type T = (zh: string, en: string) => string
export type Mode = 'photo' | 'audio' | 'text'
export type Kind = 'dish' | 'menu' | 'store'
export type Input = {
  text?: string
  photo?: string // local static URL or data URL
  audio?: string // local static URL or data URL
  demo?: boolean // only when user explicitly requests the fixture
}
export type CaptureProps = {
  kind: Kind
  t: T
  value: Input
  onChange: (input: Input, analyze?: boolean) => void // full replacement
  onDemo: (input: Input) => void // apply fixture in parent, includes demo=true
  initialMode?: Mode
  photoAction?: ReactNode
  textAction?: ReactNode
  onModeChange?: () => void
  hideSample?: boolean
}
export const categories = ['dimSum','rice','dessert','main','drink','other'] as const
export type Category = typeof categories[number]
const labels:Record<Category,[string,string]>={
 dimSum:['点心','Dim sum'],rice:['粥粉面饭','Rice & noodles'],dessert:['甜品','Desserts'],main:['主菜','Mains'],drink:['饮品','Drinks'],other:['其他','Other']
}
export const category=(c:Category,t:T)=>t(...labels[c])
export type Status = 'suggested'|'confirmed'|'unknown'|'conflict'
export const facts = ['ingredients','cookingOil','broth','sauces','allergens','method','crossContact'] as const
export type Fact = typeof facts[number]
export type Detail = {value:string;status:Status}
export const questionFields = ['cookingOil', 'sauces', 'broth', 'crossContact'] as const
export type DishQuestion = {
  field: typeof questionFields[number]
  questionZh: string
  questionEn: string
}
export type PhotoReview = {
  question: DishQuestion
  state: 'asking' | 'skipped' | 'applied'
  reply: string
  filled: Partial<Pick<Dish, 'nameZh' | 'nameEn' | 'category'>>
}
export type TextReview = {
  filled: Partial<Pick<Dish, 'nameZh' | 'nameEn' | 'category' | 'price'> & Record<Fact,string>>
  question?: {field:string;zh:string;en:string}
}
export type Dish = {
 id:string;nameZh:string;nameEn:string;price:string;category:Category
 image?:string; input:Input; status:'draft'|'saved'
 details:Partial<Record<Fact,Detail>>
 photoReview?:PhotoReview
 textReview?:TextReview
 demo?:boolean
}
export const dishPhoto=(dish:Dish)=>dish.input.photo || dish.image || null
export const uid=()=>crypto.randomUUID?.() ?? Math.random().toString(36).slice(2)+Date.now().toString(36)
export const blankDish=():Dish=>({id:uid(),nameZh:'',nameEn:'',price:'',category:'other',input:{},details:{},status:'draft'})
export type DishProps = {
 t:T;dish:Dish;dishes:Dish[];onChange:(dish:Dish)=>void;onSave:(dish:Dish)=>void;onClose:()=>void;initialMode?:Mode
}
export type ImportRow = {dish:Dish;selected:boolean;fromPhoto?:boolean;fromAssistant?:boolean;priceNote?:string}
export type Batch = {input:Input;rows:ImportRow[];parsed?:boolean}
export type ImportProps = {
 t:T;batch:Batch;dishes:Dish[];onChange:(batch:Batch)=>void;onImport:(selected:Dish[],remaining:Batch)=>void;onClose:()=>void;initialMode?:Mode
}
export type StoreDetails = {
 nameZh:string;nameEn:string;address:string;phone:string;cuisine:string;hours:string;spend:string
 certification:string;evidence:string;kitchen:string
}
export type StoreAnalysis = {
 fields:Partial<StoreDetails>
  questions:StoreQuestion[]
}
export type StoreQuestion = {field:keyof StoreDetails;questionZh:string;questionEn:string}
export type StoreTurn = {
  source:'message'|'photo'|'text'|'skip'
  asked?:StoreQuestion
  text?:string
  updated:(keyof StoreDetails)[]
  conflicts:(keyof StoreDetails)[]
}
export type StoreSession = {
  active:boolean
  turns:StoreTurn[]
  skipped:(keyof StoreDetails)[]
  draft:string
}
export type Store = StoreDetails & {
 input:Input;step:number;confirmed:boolean
 initialExample?:boolean
 guide?:StoreAnalysis & {conflicts:Partial<StoreDetails>}
  agent?:StoreSession
}
export type StoreProps = {
 t:T;store:Store;onChange:(store:Store)=>void;onSave:(store:Store)=>void;onClose:()=>void;initialMode?:Mode
}
export const norm=(str:string)=>str.normalize('NFKC').toLowerCase().replace(/\s+/g,'')
export const duplicates=(a:Dish,b:Dish)=>a.id!==b.id && Boolean((norm(a.nameZh)&&norm(a.nameZh)===norm(b.nameZh))||(norm(a.nameEn)&&norm(a.nameEn)===norm(b.nameEn)))
