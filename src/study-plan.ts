import type {Rating,ReviewEvent,Word} from './model'
import {dayKey} from './model'
import {makeQuestions,OFFLINE_QUESTION_TYPES,type Question} from './quiz'
import {replayFsrs,uniqueEvents} from './srs'

export type StudyTask={id:string;kind:'due'|'new'|'weak'|'quiz';wordId:string;question?:Omit<Question,'word'>;completedEventId?:string;skipped?:boolean}
export type StudySession={id:string;startedAt:string;finishedAt?:string;minutes:5|15|30;initialEstimate:boolean;estimatedMinutes:number;tasks:StudyTask[]}
export const taskSeconds=(events:ReviewEvent[])=>{const times=uniqueEvents(events).map(e=>e.responseTimeMs).filter((n):n is number=>typeof n==='number'&&n>=1000&&n<=300000).sort((a,b)=>a-b);return {seconds:times.length>=5?Math.round(times[Math.floor(times.length/2)]/1000):35,initialEstimate:times.length<5}}
export function createStudySession(words:Word[],all:ReviewEvent[],minutes:5|15|30,maxNew:number,now=new Date(),retention=.9):StudySession{
  const events=uniqueEvents(all), speed=taskSeconds(events), today=dayKey(now)
  const beforeToday=events.filter(e=>dayKey(e.at)<today)
  const completedToday=new Set(events.filter(e=>e.mode==='flashcard'&&dayKey(e.at)===today).map(e=>e.wordId))
  const progress=new Map(words.map(w=>[w.id,replayFsrs(w.id,beforeToday,retention)]))
  const due=words.filter(w=>{const p=progress.get(w.id)!;return p.nextReview&&dayKey(p.nextReview)<=today&&!completedToday.has(w.id)}).sort((a,b)=>progress.get(a.id)!.nextReview!.localeCompare(progress.get(b.id)!.nextReview!))
  const newCompletedToday=new Set(events.filter(e=>e.mode==='flashcard'&&dayKey(e.at)===today&&progress.get(e.wordId)?.status==='New').map(e=>e.wordId))
  const remainingNew=Math.max(0,maxNew-newCompletedToday.size)
  const fresh=words.filter(w=>progress.get(w.id)?.status==='New'&&!completedToday.has(w.id)).slice(0,remainingNew)
  const weak=words.filter(w=>events.some(e=>e.wordId===w.id&&(e.rating==='Again'||e.rating==='Hard'||(e.mode==='quiz'&&!e.correct)))).sort((a,b)=>events.filter(e=>e.wordId===b.id&&!e.correct).length-events.filter(e=>e.wordId===a.id&&!e.correct).length)
  const budget=Math.max(1,Math.floor(minutes*60/speed.seconds));const tasks:StudyTask[]=[];const add=(kind:StudyTask['kind'],word:Word,question?:StudyTask['question'])=>{if(tasks.length<budget)tasks.push({id:`${kind}:${word.id}:${tasks.length}`,kind,wordId:word.id,question})}
  const questions=makeQuestions(words,budget,OFFLINE_QUESTION_TYPES)
  const reservedQuiz=questions.length&&budget>=3?1:0,reservedWeak=weak.length&&budget>=4?1:0,reservedNew=fresh.length&&budget>=5?1:0
  for(const word of due.slice(0,budget-reservedQuiz-reservedWeak-reservedNew))add('due',word)
  for(const word of fresh.slice(0,budget-tasks.length-reservedQuiz-reservedWeak))add('new',word)
  for(const word of weak.slice(0,budget-tasks.length-reservedQuiz))add('weak',word)
  for(const q of questions.slice(0,budget-tasks.length))add('quiz',q.word,{id:q.id,type:q.type,prompt:q.prompt,options:q.options,answer:q.answer,accepted:q.accepted,example:q.example,translation:q.translation,audioText:q.audioText})
  return {id:crypto.randomUUID(),startedAt:now.toISOString(),minutes,initialEstimate:speed.initialEstimate,estimatedMinutes:Math.round(tasks.length*speed.seconds/60*10)/10,tasks}
}
export function studyReport(session:StudySession,events:ReviewEvent[]){const byId=new Map(uniqueEvents(events).map(e=>[e.eventId,e]));const completed=session.tasks.map(t=>byId.get(t.completedEventId||'')).filter((e):e is ReviewEvent=>Boolean(e));const flash=completed.filter(e=>e.mode==='flashcard'),quiz=completed.filter(e=>e.mode==='quiz');const ratings=Object.fromEntries((['Again','Hard','Good','Easy'] as Rating[]).map(r=>[r,flash.filter(e=>e.rating===r).length])) as Record<Rating,number>;const taskEvents=session.tasks.map(t=>({task:t,event:byId.get(t.completedEventId||'')})).filter(x=>x.event);return {completedTasks:completed.length,totalTasks:session.tasks.length,uniqueWords:new Set(completed.map(e=>e.wordId)).size,reviewWords:new Set(taskEvents.filter(x=>x.task.kind==='due'||x.task.kind==='weak').map(x=>x.task.wordId)).size,newWords:new Set(taskEvents.filter(x=>x.task.kind==='new').map(x=>x.task.wordId)).size,studyMs:completed.reduce((n,e)=>n+(e.responseTimeMs||0),0),ratings,quizTotal:quiz.length,quizCorrect:quiz.filter(e=>e.correct).length,weakWordIds:[...new Set(completed.filter(e=>!e.correct||e.rating==='Hard').map(e=>e.wordId))]}}
