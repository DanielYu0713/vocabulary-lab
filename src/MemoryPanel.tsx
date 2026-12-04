import type {Rating,ReviewEvent,Word} from './model'
import {memoryState,retentionCurve,previewRatings} from './srs'

const ratings:Rating[]=['Again','Hard','Good','Easy']
const fmt=(iso:string)=>new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(iso))

export default function MemoryPanel({word,events,retention}:{word:Word;events:ReviewEvent[];retention:number}){
  const now=new Date()
  const state=memoryState(word.id,events,now,retention)
  const curve=retentionCurve(word.id,events,now,retention)
  const preview=previewRatings(word.id,events,now,retention)
  return <section className="memory-panel">
    <h3>記憶狀態</h3>
    {state?<>
      <div className="memory-metrics"><span>Difficulty <strong>{state.difficulty.toFixed(1)}</strong></span><span>Stability <strong>{state.stability.toFixed(1)} 天</strong></span><span>Retrievability <strong>{Math.round(state.retrievability*100)}%</strong></span></div>
      <p>狀態：{state.state} · 下次複習：{fmt(state.nextReview)}</p>
      <h4>預估記憶保留曲線</h4>
      <div className="memory-curve" aria-label="未來七天的預估記憶保留率">{curve?.map(point=><div key={point.day} title={`第 ${point.day} 天 ${Math.round(point.probability*100)}%`}><span style={{height:`${Math.max(2,point.probability*100)}%`}}/><small>{point.day}天</small></div>)}</div>
      <details><summary>複習歷史時間軸</summary><ol>{state.history.map(event=><li key={event.eventId}>{fmt(event.at)} · {event.rating}</li>)}</ol></details>
    </>:<p className="muted">資料不足：此單字尚無 Flashcard 複習紀錄，無法估計回想機率。</p>}
    <h4>本次評分排程預覽</h4>
    <div className="memory-preview">{ratings.map(rating=><span className={`memory-rating ${rating.toLowerCase()}`} key={rating}><strong>{rating}</strong><time dateTime={preview[rating]}>{fmt(preview[rating])}</time></span>)}</div>
    <p className="muted">預覽使用目前保留率設定與實際評分相同的 FSRS 計算；測驗正誤不改變排程。</p>
  </section>
}
