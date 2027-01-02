import { tx } from '../../shared/i18n/i18n.tsx'
export interface DraftFile {
  name: string
  type: string
  blob: Blob
}

export interface FormDraft<T> {
  updatedAt: number
  fields: T
  files: Record<string, DraftFile>
  step?: number
  customerType?: 'DOMESTIC' | 'CORPORATE'
  reviewed?: boolean
}

const DATABASE = 'hisp-form-drafts'
const STORE = 'drafts'

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE)
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error(tx('No se pudo abrir el borrador.')))
  })
}

function draftKey(userId: string, formKey: string): string {
  return `${userId}:${formKey}`
}

export async function readFormDraft<T>(userId: string, formKey: string): Promise<FormDraft<T> | null> {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const request = database.transaction(STORE, 'readonly').objectStore(STORE).get(draftKey(userId, formKey))
    request.onsuccess = () => {
      const draft = (request.result as FormDraft<T> | undefined) ?? null
      if (draft && Date.now() - draft.updatedAt > 7 * 24 * 60 * 60 * 1000) {
        database.transaction(STORE, 'readwrite').objectStore(STORE).delete(draftKey(userId, formKey))
        resolve(null)
        return
      }
      resolve(draft)
    }
    request.onerror = () => reject(request.error ?? new Error(tx('No se pudo leer el borrador.')))
  })
}

export async function writeFormDraft<T>(userId: string, formKey: string, draft: FormDraft<T>): Promise<void> {
  const database = await openDatabase()
  await new Promise<void>((resolve, reject) => {
    const request = database.transaction(STORE, 'readwrite').objectStore(STORE).put(draft, draftKey(userId, formKey))
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error ?? new Error(tx('No se pudo guardar el borrador.')))
  })
  database.close()
}

export async function clearUserDrafts(userId: string): Promise<void> {
  const database = await openDatabase()
  const keys = await new Promise<IDBValidKey[]>((resolve, reject) => {
    const request = database.transaction(STORE, 'readonly').objectStore(STORE).getAllKeys()
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error(tx('No se pudieron leer los borradores.')))
  })
  const prefix = `${userId}:`
  await new Promise<void>((resolve, reject) => {
    const store = database.transaction(STORE, 'readwrite').objectStore(STORE)
    for (const key of keys) {
      if (typeof key === 'string' && key.startsWith(prefix)) store.delete(key)
    }
    store.transaction.oncomplete = () => resolve()
    store.transaction.onerror = () => reject(store.transaction.error ?? new Error(tx('No se pudieron descartar los borradores.')))
  })
  database.close()
}

export async function clearFormDraft(userId: string, formKey: string): Promise<void> {
  const database = await openDatabase()
  await new Promise<void>((resolve, reject) => {
    const request = database.transaction(STORE, 'readwrite').objectStore(STORE).delete(draftKey(userId, formKey))
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error ?? new Error(tx('No se pudo descartar el borrador.')))
  })
  database.close()
}
