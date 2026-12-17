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
  onChange: (input: Input) => void // full replacement
  onDemo: (input: Input) => void // apply fixture in parent, includes demo=true
  initialMode?: Mode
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
export type Dish = {
 id:string;nameZh:string;nameEn:string;price:string;category:Category
 image?:string; input:Input; status:'draft'|'saved'
 details:Partial<Record<Fact,Detail>>
 demo?:boolean
}
export const uid=()=>crypto.randomUUID?.() ?? Math.random().toString(36).slice(2)+Date.now().toString(36)
export const blankDish=():Dish=>({id:uid(),nameZh:'',nameEn:'',price:'',category:'other',input:{},details:{},status:'draft'})
export type DishProps = {
 t:T;dish:Dish;dishes:Dish[];onChange:(dish:Dish)=>void;onSave:(dish:Dish)=>void;onClose:()=>void;initialMode?:Mode
}
export type ImportRow = {dish:Dish;selected:boolean}
export type Batch = {input:Input;rows:ImportRow[]}
export type ImportProps = {
 t:T;batch:Batch;dishes:Dish[];onChange:(batch:Batch)=>void;onImport:(selected:Dish[],remaining:Batch)=>void;onClose:()=>void;initialMode?:Mode
}
export type Store = {
 nameZh:string;nameEn:string;address:string;phone:string;cuisine:string;hours:string;spend:string;
 certification:string;evidence:string;kitchen:string;input:Input;step:number;confirmed:boolean
}
export type StoreProps = {
 t:T;store:Store;onChange:(store:Store)=>void;onSave:(store:Store)=>void;onClose:()=>void;initialMode?:Mode
}
export const norm=(str:string)=>str.normalize('NFKC').toLowerCase().replace(/\s+/g,'')
export const duplicates=(a:Dish,b:Dish)=>a.id!==b.id && Boolean((norm(a.nameZh)&&norm(a.nameZh)===norm(b.nameZh))||(norm(a.nameEn)&&norm(a.nameEn)===norm(b.nameEn)))
