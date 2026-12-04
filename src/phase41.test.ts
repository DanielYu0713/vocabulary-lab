import {describe,expect,it} from 'vitest'
import {dailyPlan} from './analytics'
import {mockWords} from './mock'
import type {ReviewEvent,Word} from './model'
import {makeQuestions,validMeaning} from './quiz'
import {syncTimeLabel} from './time'
import {REVIEW_LOGS_RANGE,VOCAB_RANGE,valuesUrl} from './sheets-api'
import {planSchemaMigration} from './migration'
import {HEADERS} from './model'
import {REVIEW_LOG_HEADERS} from './schema'

const event=(eventId:string,wordId:string,at:string,mode:ReviewEvent['mode']='flashcard'):ReviewEvent=>({eventId,wordId,at,mode,rating:'Good',correct:true,deviceId:'test',algorithm:'srs-v1'})

describe('quiz meaning validation',()=>{
  it('skips part-of-speech labels and accepts the first actual meaning',()=>{
    expect(validMeaning('1. 詞性：名詞\r2. 中文意思：\n名詞\u000b多益出現可能：高\n無障礙性')).toBe('無障礙性')
    expect(validMeaning('名詞\n詞性：名詞')).toBe('')
  })
  it('does not offer ambiguous Chinese prompts or duplicate answers',()=>{
    const duplicate:Word={...mockWords[0],id:'duplicate-invoice',term:'bill',meaning:`${mockWords[0].meaning}\n${mockWords[1].meaning}`}
    const label:Word={...mockWords[0],id:'label-only',term:'noun-only',meaning:'名詞\n詞性：名詞'}
    const words=[...mockWords,duplicate,label]
    for(let attempt=0;attempt<30;attempt++){
      const questions=makeQuestions(words,20,['zh-en'])
      expect(questions.every(q=>q.type==='zh-en')).toBe(true)
      expect(questions.some(q=>q.prompt===mockWords[0].meaning)).toBe(false)
      expect(questions.some(q=>q.prompt===mockWords[1].meaning)).toBe(false)
      expect(questions.some(q=>q.word.id==='label-only')).toBe(false)
      for(const q of questions){expect(new Set(q.options.map(x=>x.toLowerCase())).size).toBe(4);expect(q.options.filter(x=>x===q.answer)).toHaveLength(1)}
    }
  })
})

describe('daily task accounting',()=>{
  it('counts due and new tasks once using the start-of-day snapshot',()=>{
    const words=mockWords.slice(0,4)
    const events=[
      event('prior',words[0].id,'2026-11-01T08:00:00.000Z'),
      event('review-due',words[0].id,'2026-12-02T08:00:00.000Z'),
      event('review-new',words[1].id,'2026-12-02T09:00:00.000Z'),
      event('quiz',words[2].id,'2026-12-02T10:00:00.000Z','quiz'),
    ]
    const plan=dailyPlan(words,events,2,new Date('2026-12-02T12:00:00.000Z'))
    expect(plan.due.map(w=>w.id)).toEqual([words[0].id])
    expect(plan.newWords.map(w=>w.id)).toEqual([words[1].id,words[2].id])
    expect([plan.doneDue,plan.doneNew,plan.total,plan.done]).toEqual([1,1,3,2])
    expect(plan.pending.map(w=>w.id)).toEqual([words[2].id])
  })
})

describe('sync presentation and unbounded ranges',()=>{
  it('formats an ISO sync time in Taipei with a relative label',()=>{
    expect(syncTimeLabel('2026-12-02T08:00:00.000Z',new Date('2026-12-02T08:05:00.000Z'))).toContain('2026/12/02')
    expect(syncTimeLabel('2026-12-02T08:00:00.000Z',new Date('2026-12-02T08:05:00.000Z'))).toContain('16:00')
    expect(syncTimeLabel('2026-12-02T08:00:00.000Z',new Date('2026-12-02T08:05:00.000Z'))).toContain('5 分鐘前')
    expect(syncTimeLabel('invalid')).toBe('同步時間不明')
  })
  it('supports open-ended Sheets ranges',()=>{
    const id='test_spreadsheet_id_0123456789'
    expect(valuesUrl(id,VOCAB_RANGE)).toContain('/values/Vocabulary!A%3AQ')
    expect(valuesUrl(id,REVIEW_LOGS_RANGE)).toContain('/values/%27Review%20Logs%27!A%3AH')
  })
})

describe('settings migration dry run summary',()=>{
  it('reports missing schema and ID conflicts without inventing dates',()=>{
    const summary=planSchemaMigration({Vocabulary:[
      [...HEADERS],
      ['word-1','invoice'],
      ['word-1','duplicate'],
    ],'Review Logs':[
      [...REVIEW_LOG_HEADERS.slice(0,8)],
      ['event-1'],
      ['event-1'],
    ]})
    expect(summary).toMatchObject({vocabularyRows:2,reviewLogRows:2,duplicateVocabularyIds:1,duplicateEventIds:1,settingsSheetExists:false,rowsWithoutCreatedAt:2})
    expect(summary.missingVocabularyColumns).toEqual(['Created At (ISO)','Updated At (ISO)'])
    expect(summary.plannedColumns.find(item=>item.sheet==='Review Logs')?.columns).toEqual(['Question Type','Question ID','Response Time (ms)','Selected Answer','Correct Answer','Session ID'])
    expect(summary.plannedSheets).toContain('Learning Settings')
    expect(summary.canApply).toBe(false)
  })
})
