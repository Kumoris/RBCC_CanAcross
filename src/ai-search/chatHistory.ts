import type { ParsedSearchIntent } from '../search/mockIntentParser'
import type { Message } from './SearchChat'

export type ChatSummary = { userId: string; id: string; title: string; updated: number }
type SavedChat = { messages: Message[]; previous: ParsedSearchIntent | null }

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('canacross-search-chats', 1)
    request.onupgradeneeded = () => {
      const summaries = request.result.createObjectStore('summaries', { keyPath: ['userId', 'id'] })
      summaries.createIndex('userId', 'userId')
      request.result.createObjectStore('messages')
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function read<T>(store: string, select: (table: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDatabase()
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = select(db.transaction(store).objectStore(store))
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  } finally { db.close() }
}

export async function listChats(userId: string) {
  const rows: ChatSummary[] = await read('summaries', table => table.index('userId').getAll(userId))
  return rows.sort((a, b) => b.updated - a.updated)
}
export function readChat(userId: string, id: string): Promise<SavedChat | undefined> {
  return read('messages', table => table.get([userId, id]))
}
export async function writeChat(summary: ChatSummary, messages: Message[], previous: ParsedSearchIntent | null) {
  return updateChats(tx => {
    tx.objectStore('summaries').put(summary)
    tx.objectStore('messages').put({ messages, previous }, [summary.userId, summary.id])
  })
}

export function clearDeviceChats() {
  return updateChats(tx => {
    tx.objectStore('summaries').clear()
    tx.objectStore('messages').clear()
  })
}

async function updateChats(update: (tx: IDBTransaction) => void) {
  const db = await openDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['summaries', 'messages'], 'readwrite')
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
      update(tx)
    })
  } finally { db.close() }
}
