import type {ReviewEvent,Word} from './model'
import {dayKey} from './model'
import {replayFsrs,uniqueEvents} from './srs'

type Bucket={events:number;wordIds:Set<string>}
const bucket=(map:Map<string,Bucket>,key:string,id:string)=>{const item=map.get(key)||{events:0,wordIds:new Set<string>()};item.events++;item.wordIds.add(id);map.set(key,item)}
const dateOffset=(now:Date,days:number)=>dayKey(new Date(now.getTime()+days*86400000))
const weekKey=(day:string)=>{const date=new Date(`${day}T12:00:00Z`);date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);return date.toISOString().slice(0,10)}
const validTime=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value)&&value>0&&value<=300000

export function releaseAnalytics(words:Word[],all:ReviewEvent[],now=new Date(),retention=.9){
  const events=uniqueEvents(all).filter(event=>Number.isFinite(Date.parse(event.at)))
  const flash=events.filter(event=>event.mode==='flashcard')
  const quiz=events.filter(event=>event.mode==='quiz')
  const daily=new Map<string,Bucket>(),weekly=new Map<string,Bucket>(),monthly=new Map<string,Bucket>(),firstLearned=new Map<string,string>(),notesCreated=new Map<string,number>()
  for(const event of events){const day=dayKey(event.at);bucket(daily,day,event.wordId);bucket(weekly,weekKey(day),event.wordId);bucket(monthly,day.slice(0,7),event.wordId)}
  for(const event of [...flash].sort((a,b)=>a.at.localeCompare(b.at)))if(!firstLearned.has(event.wordId))firstLearned.set(event.wordId,dayKey(event.at))
  for(const word of words)if(word.createdAt&&Number.isFinite(Date.parse(word.createdAt))){const day=dayKey(word.createdAt);notesCreated.set(day,(notesCreated.get(day)||0)+1)}
  const progress=new Map(words.map(word=>[word.id,replayFsrs(word.id,flash,retention)]))
  const learned=words.filter(word=>progress.get(word.id)?.status!=='New').length
  const familiar=words.filter(word=>progress.get(word.id)?.status==='Familiar').length
  const priorities=[...new Set(words.map(word=>word.priority.trim()||'未標示'))].sort().map(label=>{const items=words.filter(word=>(word.priority.trim()||'未標示')===label);return {label,total:items.length,learned:items.filter(word=>progress.get(word.id)?.status!=='New').length}})
  const byType=[...new Set(quiz.map(event=>event.quizType||'舊版未標示'))].sort().map(type=>{const items=quiz.filter(event=>(event.quizType||'舊版未標示')===type);return {type,count:items.length,correct:items.filter(event=>event.correct).length}})
  const responseTimes=quiz.map(event=>event.responseTimeMs).filter(validTime).sort((a,b)=>a-b)
  const medianMs=responseTimes.length?responseTimes[Math.floor(responseTimes.length/2)]:null
  const mistakes=words.map(word=>({word,errors:quiz.filter(event=>event.wordId===word.id&&!event.correct).length,attempts:quiz.filter(event=>event.wordId===word.id).length})).filter(item=>item.errors).sort((a,b)=>b.errors-a.errors||b.attempts-a.attempts).slice(0,8)
  const today=dayKey(now)
  const calendarStart=new Date(`${today}T12:00:00Z`)
  calendarStart.setUTCDate(calendarStart.getUTCDate()-(calendarStart.getUTCDay()+6)%7-28)
  const heatmap=Array.from({length:35},(_,index)=>{const date=new Date(calendarStart);date.setUTCDate(date.getUTCDate()+index);const day=date.toISOString().slice(0,10);return {day,events:daily.get(day)?.events||0,isFuture:day>today}})
  const trend=(unit:'day'|'week'|'month')=>{const keys=unit==='day'?Array.from({length:7},(_,index)=>dateOffset(now,index-6)):unit==='week'?[...new Set(Array.from({length:28},(_,index)=>weekKey(dateOffset(now,index-27))))]:Array.from({length:6},(_,index)=>{const date=new Date(`${today.slice(0,7)}-15T12:00:00Z`);date.setUTCMonth(date.getUTCMonth()+index-5);return date.toISOString().slice(0,7)});const map=unit==='day'?daily:unit==='week'?weekly:monthly;return keys.map(key=>({key,events:map.get(key)?.events||0,words:map.get(key)?.wordIds.size||0}))}
  const newLearned=Array.from({length:7},(_,index)=>{const day=dateOffset(now,index-6);return {day,count:[...firstLearned.values()].filter(value=>value===day).length}})
  const created=Array.from({length:7},(_,index)=>{const day=dateOffset(now,index-6);return {day,count:notesCreated.get(day)||0}})
  const advice=quiz.length<5?'測驗樣本不足；完成更多題目後才顯示題型建議。':byType.filter(type=>type.count>=5).sort((a,b)=>a.correct/a.count-b.correct/b.count)[0]
  return {events,flash,quiz,learned,familiar,priorities,byType,medianMs,responseTimeSamples:responseTimes.length,mistakes,heatmap,trend,newLearned,created,advice:typeof advice==='string'?advice:advice?`${advice.type} 的正確率較低（${advice.correct}/${advice.count}），可先複習相關單字。`:'各題型樣本不足，暫不推論弱點。'}
}
