import {useMemo,useState} from 'react'
import type {ReviewEvent,Word} from './model'
import {dayKey} from './model'
import {releaseAnalytics} from './release-analytics'
import {dueForecast} from './srs'
import {questionLabels,type QuestionType} from './quiz'

const weekdays=['週一','週二','週三','週四','週五','週六','週日']
const activityLevel=(count:number)=>count===0?0:count===1?1:count<=3?2:count<=7?3:4
const monthDay=(day:string)=>`${Number(day.slice(5,7))}/${Number(day.slice(8,10))}`

export default function AnalyticsView({words,events,now,retention,onWord,onReviewMistakes}:{words:Word[];events:ReviewEvent[];now:Date;retention:number;onWord:(word:Word)=>void;onReviewMistakes:()=>void}){
  const data=useMemo(()=>releaseAnalytics(words,events,now,retention),[words,events,now,retention])
  const [unit,setUnit]=useState<'day'|'week'|'month'>('day')
  const [selectedDay,setSelectedDay]=useState<string|null>(null)
  const trend=data.trend(unit)
  const day=selectedDay||dayKey(now)
  const dayEvents=data.events.filter(event=>dayKey(event.at)===day)
  const calendarWeeks=Array.from({length:5},(_,index)=>data.heatmap.slice(index*7,index*7+7))

  return <div className="analytics-page">
    <div className="page-title"><span className="eyebrow">LEARNING INSIGHTS</span><h1>學習統計</h1><p>依本機與已同步的真實事件計算，日期使用台北時間。</p></div>
    <div className="kpis analytics-kpis">
      <div className="metric"><div><p>已學習單字</p><strong>{data.learned} / {words.length}</strong></div></div>
      <div className="metric"><div><p>已熟悉</p><strong>{data.familiar} / {words.length}</strong></div></div>
      <div className="metric"><div><p>學習事件 / 不重複單字</p><strong>{data.events.length} / {new Set(data.events.map(event=>event.wordId)).size}</strong></div></div>
      <div className="metric"><div><p>測驗正確率</p><strong>{data.quiz.length?`${Math.round(data.quiz.filter(event=>event.correct).length/data.quiz.length*100)}%`:'尚無資料'}</strong></div></div>
    </div>
    <section className="panel"><div className="panel-head"><h3>學習趨勢</h3><select aria-label="統計期間" value={unit} onChange={event=>setUnit(event.target.value as typeof unit)}><option value="day">每日</option><option value="week">每週</option><option value="month">每月</option></select></div><p className="muted">事件次數與不重複單字數分別計算。</p><div className="analytics-trend">{trend.map(item=><div key={item.key} data-level={activityLevel(item.events)}><small>{item.key}</small><strong>{item.events} 次</strong><span>{item.words} 字</span></div>)}</div></section>
    <section className="panel calendar-panel"><h3>活動日曆（近五週）</h3><p className="muted">橫向為星期一到星期日，縱向為每週日期；數字是當月日期。點選日期查看當天紀錄。</p>
      <div className="calendar-grid" role="group" aria-label="近五週學習活動日曆">
        <span className="calendar-axis">週次／星期</span>{weekdays.map(label=><span className="calendar-weekday" key={label}>{label}</span>)}
        {calendarWeeks.map(week=><div className="calendar-week" key={week[0].day}>
          <span className="calendar-week-label">{monthDay(week[0].day)}–{monthDay(week[6].day)}</span>
          {week.map(item=><button type="button" key={item.day} className="calendar-day" data-level={activityLevel(item.events)} aria-label={`${item.day}：${item.isFuture?'尚未到來':`${item.events} 次學習事件`}`} aria-pressed={day===item.day} title={`${item.day}：${item.isFuture?'尚未到來':`${item.events} 次學習事件`}`} disabled={item.isFuture} onClick={()=>setSelectedDay(item.day)}>{Number(item.day.slice(-2))}</button>)}
        </div>)}
      </div>
      <div className="calendar-selection" role="status"><strong>{day}</strong><span>學習事件 {dayEvents.length} 次 · Flashcard {dayEvents.filter(event=>event.mode==='flashcard').length} 次 · 測驗 {dayEvents.filter(event=>event.mode==='quiz').length} 次 · 不重複單字 {new Set(dayEvents.map(event=>event.wordId)).size} 字</span></div>
      <p className="muted calendar-legend">顏色深淺依當日實際事件數顯示：<span data-level="1"/>1 次 <span data-level="2"/>2–3 次 <span data-level="3"/>4–7 次 <span data-level="4"/>8 次以上。未來日期不計入。</p>
    </section>
    <div className="home-grid"><section className="panel"><h3>多益重要程度</h3>{data.priorities.map(item=><div className="distribution" key={item.label}><span>{item.label}</span><div className="progress"><div style={{width:`${item.total?item.learned/item.total*100:0}%`}}/></div><b>{item.learned}/{item.total}</b></div>)}</section><section className="panel"><h3>題型表現</h3>{data.byType.length?data.byType.map(item=><p key={item.type}>{questionLabels[item.type as QuestionType]||item.type}：{item.correct}/{item.count}（{Math.round(item.correct/item.count*100)}%）{item.count<5&&' · 樣本不足'}</p>):<p className="muted">尚無資料</p>}<p>測驗作答時間中位數：{data.medianMs===null?'尚無資料':`${Math.round(data.medianMs/1000)} 秒`}{data.responseTimeSamples>0&&`（${data.responseTimeSamples} 筆有效計時）`}</p></section></div>
    <div className="home-grid"><section className="panel"><h3>首次學習與新增筆記（近 7 天）</h3><p className="muted">首次學習以該字第一筆 Flashcard 事件為準；筆記以真實 Created At 為準。</p>{data.newLearned.map((item,index)=><p key={item.day}>{item.day}：新學 {item.count} 字 · 新增筆記 {data.created[index].count} 筆</p>)}</section><section className="panel"><h3>未來七天到期單字</h3><div className="forecast-grid">{dueForecast(words,events,now,retention).map(item=><div key={item.date}><small>{item.date.slice(5,10)}</small><strong>{item.count}</strong></div>)}</div><p className="muted">只使用已建立的 Flashcard 排程。</p></section></div>
    <section className="panel"><div className="panel-head"><h3>測驗錯題</h3><button className="text-button" onClick={onReviewMistakes}>複習錯題 →</button></div>{data.mistakes.length?data.mistakes.map(item=><button key={item.word.id} className="list-row" onClick={()=>onWord(item.word)}><strong>{item.word.term}</strong><span>{item.errors} 次答錯 / {item.attempts} 次作答</span></button>):<p className="muted">尚無測驗錯題</p>}</section>
    <section className="panel"><h3>學習建議</h3><p>{data.advice}</p></section>
  </div>
}
