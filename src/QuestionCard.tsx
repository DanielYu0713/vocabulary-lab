import {useEffect,useRef,useState} from 'react'
import {Volume2} from 'lucide-react'
import type {Question} from './quiz'
import {answerMatches,questionLabels} from './quiz'
import {canSpeakEnglish,playEnglish,stopSpeech} from './speech'
import WordNotes from './WordNotes'

type AudioStatus='idle'|'starting'|'speaking'|'played'|'error'

export default function QuestionCard({question,selected,onAnswer,onNext,onSkip,onOpenWord}:{question:Question;selected:string;onAnswer:(value:string)=>void;onNext:()=>void;onSkip:()=>void;onOpenWord?:()=>void}){
  const [draft,setDraft]=useState(''),[voiceReady,setVoiceReady]=useState(canSpeakEnglish),[audioStatus,setAudioStatus]=useState<AudioStatus>('idle')
  const requestId=useRef(0)
  useEffect(()=>{
    setDraft('');setAudioStatus('idle');setVoiceReady(canSpeakEnglish())
    const update=()=>setVoiceReady(canSpeakEnglish())
    const synthesis='speechSynthesis' in window?window.speechSynthesis:null
    synthesis?.addEventListener?.('voiceschanged',update)
    window.addEventListener('online',update);window.addEventListener('offline',update)
    return()=>{stopSpeech();synthesis?.removeEventListener?.('voiceschanged',update);window.removeEventListener('online',update);window.removeEventListener('offline',update)}
  },[question.id])

  const play=async()=>{
    if(!question.audioText)return
    const id=++requestId.current
    setAudioStatus('starting')
    const result=await playEnglish(question.audioText,()=>{if(requestId.current===id)setAudioStatus('speaking')})
    if(requestId.current===id)setAudioStatus(result==='completed'?'played':result==='cancelled'?'idle':'error')
  }
  const skip=()=>{requestId.current++;stopSpeech();onSkip()}
  const audio=Boolean(question.audioText),correct=selected&&answerMatches(question,selected)
  return <div className="panel quiz"><span className="eyebrow">{questionLabels[question.type]}</span><h2>{question.prompt}</h2>
    {audio&&<div className="audio-question">
      {voiceReady?<><div className="audio-controls"><button className="secondary" type="button" onClick={play} disabled={audioStatus==='starting'||audioStatus==='speaking'} aria-label="播放英文發音"><Volume2 size={18}/>{audioStatus==='starting'?'準備語音中…':audioStatus==='speaking'?'播放中…':'播放發音'}</button>{(audioStatus==='starting'||audioStatus==='speaking')&&<button className="text-button" type="button" onClick={()=>{requestId.current++;stopSpeech();setAudioStatus('idle')}}>停止</button>}<button className="text-button" type="button" onClick={skip}>略過此題</button></div>{audioStatus==='played'&&<p className="audio-status" role="status">播放完成，可再次播放。</p>}{audioStatus==='error'&&<p className="audio-status audio-error" role="alert">語音播放未成功或等待過久。請重試；若裝置沒有英文語音，可略過此題。</p>}</>:<p className="audio-status audio-error" role="alert">目前沒有可用的英文語音。可重試或改用其他題型。 <button className="text-button" type="button" onClick={()=>setVoiceReady(canSpeakEnglish())}>重試</button> <button className="text-button" type="button" onClick={skip}>略過此題</button></p>}
    </div>}
    {question.options.length?<div className="choices">{question.options.map((option,index)=><button key={option} disabled={Boolean(selected)||audio&&!voiceReady} className={selected?(option===question.answer?'correct':option===selected?'wrong':''):''} onClick={()=>onAnswer(option)}><b>{'ABCD'[index]}</b>{option}</button>)}</div>:<form className="quiz-input" onSubmit={event=>{event.preventDefault();if(draft.trim()&&(!audio||voiceReady)&&!selected)onAnswer(draft)}}><label htmlFor={`answer-${question.id}`}>輸入英文答案</label><input id={`answer-${question.id}`} value={draft} onChange={event=>setDraft(event.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} disabled={Boolean(selected)||audio&&!voiceReady}/><button className="primary" type="submit" disabled={!draft.trim()||Boolean(selected)||audio&&!voiceReady}>確認答案</button></form>}
    {selected&&<div className={`feedback ${correct?'is-correct':'is-wrong'}`} role="status"><strong>{correct?'答對了！':`正確答案：${question.answer}`}</strong>{question.accepted.length>0&&<p>可接受拼法：{question.accepted.join('、')}</p>}{question.example&&<p lang="en">{question.example}</p>}{question.translation&&<p lang="zh-TW">{question.translation}</p>}<details><summary>相關筆記</summary><WordNotes word={question.word} compact/></details>{onOpenWord&&<button className="text-button" onClick={onOpenWord}>查看完整筆記 →</button>}<button className="primary" onClick={onNext}>下一題 →</button></div>}
  </div>
}
