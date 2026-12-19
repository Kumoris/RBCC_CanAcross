import { chooseTask } from '../data'
import type { Kind, T } from '../model'
import { useAnalysis } from './Analysis'
import { assistantPath, parseAssistant, type AssistantReply, type Proposal } from './assistant'
import { analysisPath, parseAnalysis } from './dishAnalysis'
import { maxStoreText, menuPath, parseMenu, parseStore, storePath } from './importAnalysis'

export type Task = Kind | 'auto'

export function taskNames(t:T) {
  return {
    auto:t('自动识别任务','Auto-detect task'),
    dish:t('添加菜品','Add dish'),
    menu:t('批量导入菜单','Import menu'),
    store:t('更新门店资料','Update store details'),
  }
}

// Chat history is text-only. Keep a readable transcription for subsequent turns,
// never an image URL or the merchant's existing records.
function transcription(draft:Exclude<Proposal,{kind:'clarify'}>,t:T) {
  if (draft.kind==='menu') return draft.items.map(item=>
    [item.nameZh,item.nameEn,item.price && '¥'+item.price].filter(Boolean).join(' ')
  ).join('\n')
  if (draft.kind==='dish') {
    const {nameZh,nameEn,ingredients,method}=draft.fields
    return [nameZh,nameEn,ingredients,method].filter(Boolean).join(' · ')
  }
  return Object.entries(draft.fields).map(([key,value])=>key+t('：',': ')+value).join('\n')
}

export function useComposerAnalysis(t:T,task:Task,raw:string,reply:(result:AssistantReply,text:string)=>void) {
  const names=taskNames(t)
  const assistant=useAnalysis(t,assistantPath,data=>{
    const result=parseAssistant(data)
    if (!result || task==='auto' || result.draft.kind==='clarify' || result.draft.kind===task) return result
    return null
  },(result,source)=>reply(result,source.text!))

  function photoText(draft:Exclude<Proposal,{kind:'clarify'}>) {
    return names[draft.kind]+t('（图片识别）',' (from photo)')+'\n'+transcription(draft,t)
  }
  function recognized(draft:Exclude<Proposal,{kind:'clarify'}>) {
    const text=photoText(draft)
    // A photo alone already has a structured, validated proposal. Only ask
    // the text assistant to reconcile it when there is an accompanying note.
    if (raw.trim()) return assistant.run({text:text+'\n'+raw.trim()})
    const result=parseAssistant({draft})
    if (result) reply(result,text)
  }
  const dish=useAnalysis(t,analysisPath,parseAnalysis,({nameZh,nameEn,category,ingredients,method})=>{
    recognized({kind:'dish',fields:{nameZh,nameEn,category,price:'',ingredients:ingredients.join(t('、',', ')),method}})
  })
  const menu=useAnalysis(t,menuPath,data=>{
    const result=parseMenu(data)
    // Don't start a conversation with a partial menu that can't be sent on the next turn.
    if (result && photoText({kind:'menu',items:result.items}).length>maxStoreText) return null
    return result
  },({items})=>recognized({kind:'menu',items}),'longMenu')
  const store=useAnalysis(t,storePath,parseStore,({fields})=>recognized({kind:'store',fields}))
  async function run(photo:string) {
    if (!photo) {
      const text=task==='auto'?raw.trim():names[task]+'\n'+raw.trim()
      return assistant.run({text})
    }
    const kind=task==='auto'?chooseTask(raw.trim()):task
    const first={dish,menu,store}[kind]
    const error=await first.run({photo})
    if (task==='auto' && error==='notDish') {
      dish.cancel()
      await menu.run({photo})
    }
  }
  return {
    run,
    loading:assistant.loading||dish.loading||menu.loading||store.loading,
    error:assistant.error||dish.error||menu.error||store.error,
    cancel(){assistant.cancel();dish.cancel();menu.cancel();store.cancel()},
  }
}
