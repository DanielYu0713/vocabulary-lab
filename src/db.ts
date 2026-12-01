import Dexie,{type Table} from 'dexie'
import type {Word,ReviewEvent} from './model'
const mock=import.meta.env.VITE_MOCK_MODE==='true'
class LabDB extends Dexie {words!:Table<Word,string>;events!:Table<ReviewEvent,string>;meta!:Table<{key:string;value:string},string>;constructor(){super(mock?'VocabularyLabMock':'VocabularyLab');this.version(1).stores({words:'id,key,term',events:'eventId,wordId,at',meta:'key'})}}
export const db=new LabDB()
export const getMeta=async(key:string)=> (await db.meta.get(key))?.value
export const setMeta=async(key:string,value:string)=>db.meta.put({key,value})
export async function saveEvent(event:ReviewEvent){await db.events.put(event)}
export async function deviceId(){let id=await getMeta('deviceId');if(!id){id=crypto.randomUUID();await setMeta('deviceId',id)}return id}
export const isMock=mock
