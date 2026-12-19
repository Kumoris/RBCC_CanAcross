import type {PublicDish} from './toPublicDish'

export type Published = PublicDish & {dishId:string;localDishId:string;publishedAt:string}
export type MenuState = {venueId:string;revision:number;items:Published[];storage?:'postgres';access?:'guest'|'merchant'}
const api='/api/v1/local-menu'

export async function merchantSession(credentials?:{email:string;password:string}) {
  const res=await fetch(api+'/session',{
    signal:AbortSignal.timeout(12000),redirect:'error',
    ...(credentials===undefined ? {method:'DELETE'} : {
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(credentials),
    }),
  })
  if (!res.ok) throw Error(String(res.status))
}

export async function readMenu():Promise<MenuState> {
  const res=await fetch(api,{cache:'no-store',signal:AbortSignal.timeout(12000)})
  if (!res.ok) throw Error(String(res.status))
  const data=await res.json()
  if (!Array.isArray(data.items) || data.venueId!=='GZ_M_RONGJI') throw Error('404')
  // Guest rows have no management IDs. Load the merchant snapshot after sign-in.
  if (data.access==='guest') data.items=[]
  return data
}

export async function publish(id:string, expectedRevision:number, dish:PublicDish|null) {
  const res=await fetch(api+'/dishes/'+encodeURIComponent(id),{
    signal:AbortSignal.timeout(20000),
    ...(dish ? {method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({dish,expectedRevision})}
      : {method:'DELETE',headers:{'If-Match':'"'+expectedRevision+'"'}}),
  })
  if (!res.ok) throw Error(String(res.status))
  const result = await res.json()
  if (result.dishId !== 'M_RONGJI_'+id || !Number.isSafeInteger(result.revision)) throw Error('invalid-response')
  return result.revision as number
}
