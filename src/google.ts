import {db,getMeta,setMeta,waitForLearningSettings} from './db'
import {fromRow,HEADERS,type ReviewEvent} from './model'
import {uniqueEvents,eventsToUpload} from './srs'
import {replayFsrs} from './srs'
import {googleErrorMessage,valuesUrl,REVIEW_LOGS_RANGE,type ValuesAction} from './sheets-api'
import {REVIEW_LOG_HEADERS,LEARNING_SETTINGS_HEADERS,VOCABULARY_HEADERS} from './schema'
import {planSettingsSync} from './settings-sync'
import {planSchemaMigration,type SettingsMigrationReport,type SheetSnapshot} from './migration'
import {syncCollections,validateCollectionsSchema} from './collection-sync'
const sheetId=import.meta.env.VITE_SPREADSHEET_ID||''
const scope='https://www.googleapis.com/auth/spreadsheets'
let token=''
declare global {interface Window {google?:{accounts:{oauth2:{initTokenClient:(options:{client_id:string;scope:string;callback:(r:{access_token?:string;error?:string})=>void})=>{requestAccessToken:(o?:{prompt?:string})=>void}}}}}}
export const signedIn=()=>Boolean(token)
export function signOut(){token=''}
export async function authorize():Promise<void>{const clientId=import.meta.env.VITE_GOOGLE_CLIENT_ID;if(!clientId||!sheetId)throw new Error('請先設定 VITE_GOOGLE_CLIENT_ID 與 VITE_SPREADSHEET_ID');if(!window.google){await new Promise<void>((resolve,reject)=>{const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.onload=()=>resolve();script.onerror=()=>reject(new Error('無法載入 Google 登入服務'));document.head.append(script)})}await new Promise<void>((resolve,reject)=>{const client=window.google!.accounts.oauth2.initTokenClient({client_id:clientId,scope,callback:r=>{if(r.access_token){token=r.access_token;resolve()}else reject(new Error(r.error||'授權未完成'))}});client.requestAccessToken({prompt:''})})}
async function request(range:string,query:Record<string,string>={},init:RequestInit={},action?:ValuesAction){
  if(!token)throw new Error('請先連結 Google 帳號')
  const url=valuesUrl(sheetId,range,query,action)
  const res=await fetch(url,{...init,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json',...init.headers}})
  if(res.status===401){token='';throw new Error('Google 授權已過期，請重新登入；本地紀錄已保留')}
  if(!res.ok)throw new Error(`Google Sheets ${res.status}（${range}${action?':'+action:''}）：${await googleErrorMessage(res)}`)
  return res.json()
}
async function read(range:string):Promise<string[][]>{const r=await request(range,{majorDimension:'ROWS'});return r.values||[]}
async function append(range:string,rows:string[][]){if(!rows.length)return;await request(range,{valueInputOption:'RAW',insertDataOption:'INSERT_ROWS'},{method:'POST',body:JSON.stringify({values:rows})},'append')}
export function parseEvents(rows:string[][]):ReviewEvent[]{return rows.slice(1).filter(r=>r[0]&&r[1]).map(r=>({eventId:r[0],wordId:r[1],at:r[2],mode:r[3]==='quiz'?'quiz':'flashcard',rating:(['Again','Hard','Good','Easy'].includes(r[4])?r[4]:'Again') as ReviewEvent['rating'],correct:r[5]==='TRUE'||r[5]==='true',deviceId:r[6]||'',algorithm:r[7]==='fsrs-v1'?'fsrs-v1':'srs-v1',quizType:r[8]||undefined,questionId:r[9]||undefined,responseTimeMs:r[10]?Number(r[10]):undefined,selectedAnswer:r[11]||undefined,correctAnswer:r[12]||undefined,sessionId:r[13]||undefined}))}
export const eventRow=(e:ReviewEvent,v2:boolean)=>{const row=[e.eventId,e.wordId,e.at,e.mode,e.rating,String(e.correct).toUpperCase(),e.deviceId,e.algorithm];return v2?[...row,e.quizType||'',e.questionId||'',e.responseTimeMs===undefined?'':String(e.responseTimeMs),e.selectedAnswer||'',e.correctAnswer||'',e.sessionId||'']:row}
async function syncSettings(v2:boolean){
  if(!v2)return Number(await getMeta('desiredRetention')||'.9')
  const settings=await read("'Learning Settings'!A:F")
  if(settings[0]?.join('|')!==LEARNING_SETTINGS_HEADERS.join('|'))throw new Error('Learning Settings schema mismatch')
  const row=settings[1]||[],version=Number(row[0]),revision=Number(row[5])
  if(row[1]!=='fsrs-v1')throw new Error('Learning Settings algorithm mismatch')
  const savedRevision=Number(await getMeta('settingsRevision')||'0'),dirty=(await getMeta('settingsDirty'))==='true'
  const decision=planSettingsSync(version,revision,savedRevision,dirty)
  if(decision==='conflict')throw new Error('Learning Settings revision conflict; local settings were kept')
  if(dirty){
    const maxNew=Number(await getMeta('maxNew')||row[2]||15),retention=Number(await getMeta('desiredRetention')||row[3]||.9)
    const next=['2','fsrs-v1',String(maxNew),String(retention),new Date().toISOString(),String(revision+1)]
    const latest=await read("'Learning Settings'!A:F")
    if(latest[1]?.join('|')!==row.join('|'))throw new Error('Learning Settings revision conflict; local settings were kept')
    await request("'Learning Settings'!A2:F2",{valueInputOption:'RAW'},{method:'PUT',body:JSON.stringify({values:[next]})})
    await setMeta('settingsRevision',String(revision+1));await setMeta('settingsDirty','false');return retention
  }
  await setMeta('maxNew',row[2]||'15');await setMeta('desiredRetention',row[3]||'.9');await setMeta('settingsRevision',String(revision))
  return Number(row[3]||'.9')
}
async function syncOnce(){
  if(!navigator.onLine)throw new Error('Offline; records remain on this device')
  await waitForLearningSettings()
  if(!token)await authorize()
  const [vRows,lRows]=await Promise.all([read('Vocabulary!A:S'),read("'Review Logs'!A:N")])
  if(vRows[0]?.slice(0,17).join('|')!==HEADERS.join('|'))throw new Error('Vocabulary schema mismatch; sync stopped')
  if(vRows[0].length>17&&vRows[0].join('|')!==VOCABULARY_HEADERS.join('|'))throw new Error('Vocabulary extended schema mismatch; sync stopped')
  const logHeader=lRows[0]||[]
  const v2=logHeader.length>=REVIEW_LOG_HEADERS.length&&REVIEW_LOG_HEADERS.every((h,i)=>logHeader[i]===h)
  if(v2&&vRows[0].join('|')!==VOCABULARY_HEADERS.join('|'))throw new Error('Vocabulary v2 migration is incomplete; sync stopped')
  if(v2)await validateCollectionsSchema({read})
  if(logHeader[7]&&logHeader[7]!=='Algorithm Version')throw new Error('Review Logs column H is occupied; sync stopped')
  if(logHeader.length>8&&!v2)throw new Error('Review Logs extended schema mismatch; sync stopped')
  if(!logHeader[7])await request("'Review Logs'!H1",{valueInputOption:'RAW'},{method:'PUT',body:JSON.stringify({values:[['Algorithm Version']]})})
  const retention=await syncSettings(v2)
  const words=vRows.slice(1).filter(r=>r[0]).map(fromRow)
  const cloudEvents=parseEvents(lRows),local=await db.events.toArray(),pending=eventsToUpload(local,cloudEvents)
  if(pending.length)await append(v2?"'Review Logs'!A:N":REVIEW_LOGS_RANGE,pending.map(e=>eventRow(e,v2)))
  const confirmed=await read(v2?"'Review Logs'!A:N":REVIEW_LOGS_RANGE)
  const confirmedEvents=parseEvents(confirmed),confirmedIds=new Set(confirmedEvents.map(e=>e.eventId))
  const merged=uniqueEvents([...confirmedEvents,...local])
  const progressRows=words.map(w=>{const p=replayFsrs(w.id,confirmedEvents,retention);return [w.id,p.status,String(p.reviewCount),String(p.correctCount),String(p.incorrectCount),p.lastReviewed||'',p.nextReview||'',String(p.intervalDays)]})
  if(progressRows.length)await request("'Review Progress'!A2:H"+(progressRows.length+1),{valueInputOption:'RAW'},{method:'PUT',body:JSON.stringify({values:progressRows})})
  await db.transaction('rw',db.words,db.events,db.meta,async()=>{const old=await db.words.toArray();const favorites=new Map(old.map(w=>[w.id,w.favorite]));await db.words.bulkPut(words.map(w=>({...w,favorite:favorites.get(w.id)||false})));await db.events.bulkPut(merged);await setMeta('lastSync',new Date().toISOString());await setMeta('cloudEventIds',JSON.stringify([...confirmedIds]))})
  const collections=v2?await syncCollections({read,put:async(range,row)=>{await request(range,{valueInputOption:'RAW'},{method:'PUT',body:JSON.stringify({values:[row]})})},append:async(range,row)=>append(range,[row])}):{written:0,conflicts:[]}
  return {words:words.length,uploaded:pending.length,collections}
}
let syncInFlight:ReturnType<typeof syncOnce>|undefined
export function sync(){if(!syncInFlight)syncInFlight=syncOnce().finally(()=>{syncInFlight=undefined});return syncInFlight}
export async function pendingCount(){const saved=JSON.parse(await getMeta('cloudEventIds')||'[]') as string[];const ids=new Set(saved);return (await db.events.toArray()).filter(e=>!ids.has(e.eventId)).length}
export async function resolveSettingsConflict(choice:'cloud'|'local'){
  if(!token)await authorize()
  const rows=await read("'Learning Settings'!A:F")
  if(rows[0]?.join('|')!==LEARNING_SETTINGS_HEADERS.join('|')||Number(rows[1]?.[0])!==2)throw new Error('Learning Settings schema mismatch')
  const revision=Number(rows[1]?.[5])
  if(!Number.isInteger(revision)||revision<1)throw new Error('Learning Settings revision mismatch')
  if(choice==='cloud'){
    await setMeta('maxNew',rows[1][2]);await setMeta('desiredRetention',rows[1][3]);await setMeta('settingsRevision',String(revision));await setMeta('settingsDirty','false')
    return
  }
  await setMeta('settingsRevision',String(revision));await setMeta('settingsDirty','true')
  await syncSettings(true)
}

export type {SettingsMigrationReport} from './migration'
export async function dryRunSettingsMigration():Promise<SettingsMigrationReport>{
  if(!navigator.onLine)throw new Error('目前離線，無法檢查雲端資料表')
  if(!token)await authorize()
  const response=await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}?fields=sheets.properties.title`,{headers:{Authorization:`Bearer ${token}`}})
  if(response.status===401){token='';throw new Error('Google 授權已過期，請重新登入後再檢查')}
  if(!response.ok)throw new Error(`讀取試算表結構失敗：${await googleErrorMessage(response)}`)
  const metadata=await response.json() as {sheets?:{properties?:{title?:string}}[]}
  const titles=new Set(metadata.sheets?.map(sheet=>sheet.properties?.title).filter((title):title is string=>Boolean(title))||[])
  const ranges:[string,string][]=[['Vocabulary','Vocabulary!A:S'],['Review Logs',"'Review Logs'!A:N"],['Review Progress',"'Review Progress'!A:H"],['Learning Settings',"'Learning Settings'!A:F"],['Favorites','Favorites!A:D'],['Study Lists',"'Study Lists'!A:F"],['Study List Items',"'Study List Items'!A:E"]]
  const entries=await Promise.all(ranges.filter(([title])=>titles.has(title)).map(async([title,range])=>[title,await read(range)] as const))
  const snapshot:SheetSnapshot=Object.fromEntries(entries)
  return planSchemaMigration(snapshot)
}
