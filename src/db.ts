import Dexie,{type Table} from 'dexie'
import type {Word,ReviewEvent} from './model'
import type {StudySession} from './study-plan'
import type {FavoriteRecord,StudyList,StudyListItem} from './collections'
const mock=import.meta.env.VITE_MOCK_MODE==='true'
class LabDB extends Dexie {words!:Table<Word,string>;events!:Table<ReviewEvent,string>;meta!:Table<{key:string;value:string},string>;sessions!:Table<StudySession,string>;favorites!:Table<FavoriteRecord,string>;lists!:Table<StudyList,string>;listItems!:Table<StudyListItem,string>;constructor(){super(mock?'VocabularyLabMock':'VocabularyLab');this.version(1).stores({words:'id,key,term',events:'eventId,wordId,at',meta:'key'});this.version(2).stores({words:'id,key,term',events:'eventId,wordId,at',meta:'key',sessions:'id,startedAt,finishedAt'});this.version(3).stores({words:'id,key,term',events:'eventId,wordId,at',meta:'key',sessions:'id,startedAt,finishedAt',favorites:'wordId',lists:'id,deletedAt',listItems:'id,listId,wordId'}).upgrade(async tx=>{const words=await tx.table<Word,string>('words').toArray();for(const word of words)if(word.favorite)await tx.table<FavoriteRecord,string>('favorites').put({wordId:word.id,favorite:true,updatedAt:'',revision:0,dirty:true})})}}
export const db=new LabDB()
export const getMeta=async(key:string)=> (await db.meta.get(key))?.value
export const setMeta=async(key:string,value:string)=>db.meta.put({key,value})
let settingsWrite:Promise<unknown>=Promise.resolve()
export function saveLearningSetting(key:'maxNew'|'desiredRetention',value:string){settingsWrite=settingsWrite.catch(()=>undefined).then(()=>db.transaction('rw',db.meta,async()=>{await db.meta.put({key,value});await db.meta.put({key:'settingsDirty',value:'true'})}));return settingsWrite}
export const waitForLearningSettings=()=>settingsWrite
export async function saveEvent(event:ReviewEvent){await db.events.put(event)}
export async function deviceId(){let id=await getMeta('deviceId');if(!id){id=crypto.randomUUID();await setMeta('deviceId',id)}return id}
export const isMock=mock
