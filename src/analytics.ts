import type {ReviewEvent,Word} from './model'
import {dayKey} from './model'
import {replay,replayFsrs,uniqueEvents} from './srs'
export function stats(words:Word[],all:ReviewEvent[],algorithm: 'srs-v1'|'fsrs-v1'='fsrs-v1',now=new Date(),retention=.9){const events=uniqueEvents(all);const flash=events.filter(e=>e.mode==='flashcard');const quiz=events.filter(e=>e.mode==='quiz');const progress=new Map(words.map(w=>[w.id,algorithm==='fsrs-v1'?replayFsrs(w.id,flash,retention):replay(w.id,flash)]));const today=dayKey(now);const due=words.filter(w=>{const p=progress.get(w.id)!;return p.status!=='New'&&p.nextReview&&dayKey(p.nextReview)<=today});const newWords=words.filter(w=>progress.get(w.id)?.status==='New');const familiar=words.filter(w=>progress.get(w.id)?.status==='Familiar');const activeDays=[...new Set(events.map(e=>dayKey(e.at)))].sort();let streak=0;let d=new Date(now);if(!activeDays.includes(dayKey(d)))d=new Date(now.getTime()-86400000);while(activeDays.includes(dayKey(d))){streak++;d=new Date(d.getTime()-86400000)}const daily=new Map<string,{events:number;unique:Set<string>}>();for(const e of flash){const day=dayKey(e.at);const item=daily.get(day)||{events:0,unique:new Set<string>()};item.events++;item.unique.add(e.wordId);daily.set(day,item)}return {events,flash,quiz,progress,due,newWords,familiar,streak,activeDays,daily,today}}

export function dailyPlan(words:Word[],all:ReviewEvent[],maxNew:number,now=new Date(),retention=.9){
  const today=dayKey(now)
  const flash=uniqueEvents(all).filter(event=>event.mode==='flashcard')
  const beforeToday=flash.filter(event=>dayKey(event.at)<today)
  const completedIds=new Set(flash.filter(event=>dayKey(event.at)===today).map(event=>event.wordId))
  const due=words.filter(word=>{const progress=replayFsrs(word.id,beforeToday,retention);return progress.status!=='New'&&Boolean(progress.nextReview)&&dayKey(progress.nextReview!)<=today})
  const fresh=words.filter(word=>replayFsrs(word.id,beforeToday,retention).status==='New').slice(0,Math.max(0,maxNew))
  const dueIds=new Set(due.map(word=>word.id))
  const newWords=fresh.filter(word=>!dueIds.has(word.id))
  const doneDue=due.filter(word=>completedIds.has(word.id)).length
  const doneNew=newWords.filter(word=>completedIds.has(word.id)).length
  return {due,newWords,doneDue,doneNew,total:due.length+newWords.length,done:doneDue+doneNew,pending:[...due,...newWords].filter(word=>!completedIds.has(word.id))}
}

