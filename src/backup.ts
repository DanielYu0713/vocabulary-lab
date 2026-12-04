import {db,getMeta,setMeta} from './db'
import {uniqueEvents} from './srs'
import type {Word,ReviewEvent} from './model'
import type {StudySession} from './study-plan'
import type {FavoriteRecord,StudyList,StudyListItem} from './collections'

export type BackupV3={version:3;words:Word[];events:ReviewEvent[];sessions:StudySession[];favorites:FavoriteRecord[];lists:StudyList[];listItems:StudyListItem[];settings:{dailyNewLimit:string;desiredRetention:string};exportedAt:string}
const requiredArray=(value:unknown,name:string)=>{if(!Array.isArray(value))throw Error(`備份缺少 ${name}`);return value}
export function parseBackup(text:string){const value=JSON.parse(text) as Record<string,unknown>;if(![1,2,3].includes(Number(value.version)))throw Error('備份版本不支援');requiredArray(value.words,'words');requiredArray(value.events,'events');if(Number(value.version)>=2)requiredArray(value.sessions,'sessions');if(Number(value.version)===3)for(const name of ['favorites','lists','listItems'])requiredArray(value[name],name);return value}
export async function exportBackup():Promise<BackupV3>{const [words,events,sessions,favorites,lists,listItems,dailyNewLimit,desiredRetention]=await Promise.all([db.words.toArray(),db.events.toArray(),db.sessions.toArray(),db.favorites.toArray(),db.lists.toArray(),db.listItems.toArray(),getMeta('maxNew'),getMeta('desiredRetention')]);return {version:3,words,events:uniqueEvents(events),sessions,favorites,lists,listItems,settings:{dailyNewLimit:dailyNewLimit||'15',desiredRetention:desiredRetention||'0.9'},exportedAt:new Date().toISOString()}}
export async function importBackup(text:string){const raw=parseBackup(text),words=raw.words as Word[],events=raw.events as ReviewEvent[],sessions=(raw.sessions||[]) as StudySession[],favorites=(raw.favorites||[]) as FavoriteRecord[],lists=(raw.lists||[]) as StudyList[],listItems=(raw.listItems||[]) as StudyListItem[]
  for(const word of words)if(!word?.id||!word.term)throw Error('備份單字缺少 Vocabulary ID 或 Vocabulary')
  for(const event of events)if(!event?.eventId||!event.wordId||!event.at)throw Error('備份事件缺少 Event ID、Vocabulary ID 或時間')
  await db.transaction('rw',[db.words,db.events,db.sessions,db.favorites,db.lists,db.listItems],async()=>{
    const [existingWords,existingEvents,existingSessions,existingFavorites,existingLists,existingItems]=await Promise.all([db.words.toArray(),db.events.toArray(),db.sessions.toArray(),db.favorites.toArray(),db.lists.toArray(),db.listItems.toArray()])
    const wordIds=new Set(existingWords.map(word=>word.id));await db.words.bulkPut(words.filter(word=>!wordIds.has(word.id)))
    const eventIds=new Set(existingEvents.map(event=>event.eventId));await db.events.bulkPut(uniqueEvents(events).filter(event=>!eventIds.has(event.eventId)))
    const sessionIds=new Set(existingSessions.map(session=>session.id));await db.sessions.bulkPut(sessions.filter(session=>session?.id&&!sessionIds.has(session.id)))
    const favoriteIds=new Set(existingFavorites.map(item=>item.wordId));await db.favorites.bulkPut(favorites.filter(item=>item?.wordId&&!favoriteIds.has(item.wordId)))
    for(const word of words)if(word.favorite&&!favoriteIds.has(word.id)&&!favorites.some(item=>item.wordId===word.id))await db.favorites.put({wordId:word.id,favorite:true,updatedAt:'',revision:0,dirty:true})
    const listIds=new Set(existingLists.map(item=>item.id));await db.lists.bulkPut(lists.filter(item=>item?.id&&!listIds.has(item.id)))
    const itemIds=new Set(existingItems.map(item=>item.id));await db.listItems.bulkPut(listItems.filter(item=>item?.id&&!itemIds.has(item.id)))
    for(const item of await db.favorites.toArray())await db.words.update(item.wordId,{favorite:item.favorite})
  })
  if(Number(raw.version)===3&&raw.settings&&typeof raw.settings==='object'){const settings=raw.settings as Record<string,unknown>;if(!await getMeta('maxNew')&&typeof settings.dailyNewLimit==='string')await setMeta('maxNew',settings.dailyNewLimit);if(!await getMeta('desiredRetention')&&typeof settings.desiredRetention==='string')await setMeta('desiredRetention',settings.desiredRetention);await setMeta('settingsDirty','true')}
  return {words:words.length,events:events.length,sessions:sessions.length}
}
