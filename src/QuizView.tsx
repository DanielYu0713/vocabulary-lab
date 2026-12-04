import {useRef,useState} from 'react'
import {db,deviceId} from './db'
import type {ReviewEvent,Word} from './model'
import {ALL_QUESTION_TYPES,OFFLINE_QUESTION_TYPES,answerMatches,makeQuestions,questionLabels,type Question,type QuestionType} from './quiz'
import QuestionCard from './QuestionCard'
import {stopSpeech} from './speech'

export default function QuizView({words,onOpenWord}:{words:Word[];onOpenWord:(word:Word)=>void}){
  const [type,setType]=useState<QuestionType|'mixed'>('mixed'),[questions,setQuestions]=useState<Question[]>([]),[index,setIndex]=useState(0),[selected,setSelected]=useState(''),[correct,setCorrect]=useState(0),[answered,setAnswered]=useState(0),[error,setError]=useState('')
  const busy=useRef(false),started=useRef(Date.now()),sessionId=useRef('')
  const start=()=>{stopSpeech();const generated=makeQuestions(words,10,type==='mixed'?OFFLINE_QUESTION_TYPES:[type]);setQuestions(generated);setIndex(0);setSelected('');setCorrect(0);setAnswered(0);setError('');sessionId.current=crypto.randomUUID();started.current=Date.now();busy.current=false}
  const question=questions[index]
  const choose=async(value:string)=>{if(!question||selected||busy.current)return;busy.current=true;const ok=answerMatches(question,value);try{const event:ReviewEvent={eventId:crypto.randomUUID(),wordId:question.word.id,at:new Date().toISOString(),mode:'quiz',rating:ok?'Good':'Again',correct:ok,deviceId:await deviceId(),algorithm:'fsrs-v1',quizType:question.type,questionId:question.id,responseTimeMs:Date.now()-started.current,selectedAnswer:value,correctAnswer:question.answer,sessionId:sessionId.current};await db.events.add(event);setSelected(value);setAnswered(n=>n+1);if(ok)setCorrect(n=>n+1)}catch(e){busy.current=false;setError((e as Error).message)}}
  const next=()=>{stopSpeech();setIndex(i=>i+1);setSelected('');started.current=Date.now();busy.current=false}
  return <><div className="page-title"><span className="eyebrow">TOEIC-STYLE PRACTICE</span><h1>詞彙測驗</h1><p>題目取自私人筆記；資料不足或答案不唯一時會略過。</p></div><div className="review-options"><label>題型 <select value={type} onChange={event=>setType(event.target.value as QuestionType|'mixed')}><option value="mixed">混合練習（離線可用）</option>{ALL_QUESTION_TYPES.map(value=><option value={value} key={value}>{questionLabels[value]}</option>)}</select></label><button className="secondary" onClick={start}>開始／重選</button></div>{error&&<div role="alert" className="study-error">{error}<button onClick={()=>setError('')}>關閉</button></div>}
  {question?<><div className="review-meta"><span>第 {index+1} / {questions.length} 題</span><span>{correct} / {answered} 題答對</span></div><QuestionCard key={question.id} question={question} selected={selected} onAnswer={choose} onNext={next} onSkip={next} onOpenWord={()=>onOpenWord(question.word)}/></>:questions.length?<div className="panel empty"><h2>本輪完成</h2><p>答對 {correct} / {answered} 題{questions.length>answered&&`，略過 ${questions.length-answered} 題`}</p><button className="primary" onClick={start}>再測驗一次</button></div>:<div className="panel empty"><h2>準備測試記憶</h2><p>可選單一題型或混合練習。聽力題若無可用語音，可略過並切換題型。</p><button className="primary" onClick={start}>開始測驗</button></div>}</>
}
