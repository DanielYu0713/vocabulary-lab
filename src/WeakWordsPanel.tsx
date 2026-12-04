import {useMemo,useState} from 'react'
import type {ReviewEvent,Word} from './model'
import {uniqueEvents} from './srs'
import {questionLabels,type QuestionType} from './quiz'

export default function WeakWordsPanel({words,events,onWord,onReview}:{words:Word[];events:ReviewEvent[];onWord:(word:Word)=>void;onReview:(ids:string[])=>void}){
  const [type,setType]=useState(''),[minimum,setMinimum]=useState(1)
  const quiz=useMemo(()=>uniqueEvents(events).filter(event=>event.mode==='quiz'),[events])
  const types=[...new Set(quiz.map(event=>event.quizType||'舊版未標示'))].sort()
  const mistakes=words.map(word=>({word,count:quiz.filter(event=>event.wordId===word.id&&!event.correct&&(!type||(event.quizType||'舊版未標示')===type)).length})).filter(item=>item.count>=minimum).sort((a,b)=>b.count-a.count||a.word.term.localeCompare(b.word.term))
  return <details className="panel lists-panel"><summary>錯題複習 <span className="muted">{mistakes.length} 個單字</span></summary><p className="muted">只計算測驗答錯事件；Flashcard 自評不視為錯題。</p><div className="filter-row"><label>題型 <select value={type} onChange={event=>setType(event.target.value)}><option value="">所有題型</option>{types.map(value=><option key={value} value={value}>{questionLabels[value as QuestionType]||value}</option>)}</select></label><label>至少答錯 <select value={minimum} onChange={event=>setMinimum(Number(event.target.value))}>{[1,2,3,5].map(value=><option key={value} value={value}>{value} 次</option>)}</select></label><button className="secondary" disabled={!mistakes.length} onClick={()=>onReview(mistakes.map(item=>item.word.id))}>翻卡複習</button></div>{mistakes.slice(0,20).map(item=><button className="list-row" key={item.word.id} onClick={()=>onWord(item.word)}><strong>{item.word.term}</strong><span>{item.count} 次答錯</span></button>)}{!mistakes.length&&<p className="muted">目前沒有符合條件的錯題。</p>}</details>
}
