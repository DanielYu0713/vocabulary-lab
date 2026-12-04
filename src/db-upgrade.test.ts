import 'fake-indexeddb/auto'
import {describe,expect,it} from 'vitest'

describe('IndexedDB upgrade from v1',()=>{
  it('keeps words, events and the old favorite flag',async()=>{
    const request=indexedDB.open('VocabularyLab',1)
    request.onupgradeneeded=()=>{const database=request.result;database.createObjectStore('words',{keyPath:'id'});database.createObjectStore('events',{keyPath:'eventId'});database.createObjectStore('meta',{keyPath:'key'})}
    const legacy=await new Promise<IDBDatabase>((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)})
    const transaction=legacy.transaction(['words','events'],'readwrite')
    transaction.objectStore('words').put({id:'legacy',term:'legacy',key:'legacy',favorite:true})
    transaction.objectStore('events').put({eventId:'old-event',wordId:'legacy',at:'2026-01-01T00:00:00Z',mode:'flashcard',rating:'Good',correct:true,deviceId:'old',algorithm:'srs-v1'})
    await new Promise<void>((resolve,reject)=>{transaction.oncomplete=()=>resolve();transaction.onerror=()=>reject(transaction.error)})
    legacy.close()
    const {db}=await import('./db')
    expect((await db.words.get('legacy'))?.term).toBe('legacy')
    expect((await db.events.get('old-event'))?.eventId).toBe('old-event')
    expect((await db.favorites.get('legacy'))?.favorite).toBe(true)
    expect((await db.favorites.get('legacy'))?.updatedAt).toBe('')
    await db.close()
  })
})
