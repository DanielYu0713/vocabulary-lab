import {describe,expect,it} from 'vitest'
import {mockWords} from './mock'
import type {ReviewEvent} from './model'
import {createStudySession,studyReport,taskSeconds} from './study-plan'
import {dueForecast,memoryState,previewRatings,replayFsrs,retentionCurve,uniqueEvents} from './srs'

const event=(id:string,wordId:string,at:string,rating:ReviewEvent['rating']='Good',mode:ReviewEvent['mode']='flashcard'):ReviewEvent=>({eventId:id,wordId,at,rating,mode,correct:rating==='Good'||rating==='Easy',deviceId:'device',algorithm:'fsrs-v1'})
const now=new Date('2026-12-02T08:00:00.000Z')

describe('FSRS memory and scheduling',()=>{
  it('uses the identical scheduler for preview and saved flashcard events',()=>{
    const history=[event('first',mockWords[0].id,'2026-11-20T08:00:00.000Z')]
    const preview=previewRatings(mockWords[0].id,history,now,.86)
    for(const rating of ['Again','Hard','Good','Easy'] as const){
      const saved=event(`next-${rating}`,mockWords[0].id,now.toISOString(),rating)
      expect(replayFsrs(mockWords[0].id,[...history,saved],.86).nextReview).toBe(preview[rating])
    }
  })
  it('excludes quiz events and does not invent a probability for a new word',()=>{
    const wordId=mockWords[0].id
    const quiz=event('quiz',wordId,now.toISOString(),'Again','quiz')
    expect(memoryState(wordId,[quiz],now)).toBeNull()
    expect(retentionCurve(wordId,[quiz],now)).toBeNull()
    expect(replayFsrs(wordId,[quiz]).reviewCount).toBe(0)
    const reviewed=event('review',wordId,'2026-11-20T08:00:00.000Z')
    expect(replayFsrs(wordId,[reviewed,quiz]).nextReview).toBe(replayFsrs(wordId,[reviewed]).nextReview)
    expect(memoryState(wordId,[reviewed],now)?.retrievability).toBeGreaterThanOrEqual(0)
  })
  it('counts only modeled words in the seven day forecast',()=>{
    expect(dueForecast(mockWords,[],now).every(day=>day.count===0)).toBe(true)
    expect(dueForecast(mockWords,[event('first',mockWords[0].id,now.toISOString())],now).reduce((n,day)=>n+day.count,0)).toBe(1)
  })
  it('retains richer local metadata when the cloud copy has only legacy columns',()=>{
    const cloud=event('same',mockWords[0].id,now.toISOString())
    const local={...cloud,sessionId:'session-1',responseTimeMs:3200}
    expect(uniqueEvents([cloud,local])).toEqual([local])
  })
})

describe('daily study session',()=>{
  it('prioritizes due words, caps new words, and snapshots task counts',()=>{
    const due=event('old',mockWords[0].id,'2026-10-01T08:00:00.000Z')
    const session=createStudySession(mockWords,[due],5,2,now)
    expect(session.tasks[0]).toMatchObject({kind:'due',wordId:mockWords[0].id})
    expect(session.tasks.filter(t=>t.kind==='new')).toHaveLength(2)
    expect(session.tasks.some(t=>t.kind==='quiz')).toBe(true)
    expect(session.initialEstimate).toBe(true)
    expect(session.tasks.length).toBeLessThanOrEqual(Math.floor(5*60/35))
  })
  it('uses actual response speed when enough observations exist',()=>{
    const history=[10000,18000,22000,30000,45000].map((ms,i)=>({...event(`e${i}`,mockWords[0].id,now.toISOString()),responseTimeMs:ms}))
    expect(taskSeconds(history)).toEqual({seconds:22,initialEstimate:false})
  })
  it('does not exceed the daily new-word cap across multiple sessions',()=>{
    const alreadyLearned=event('today-new',mockWords[0].id,'2026-12-02T01:00:00.000Z')
    const session=createStudySession(mockWords,[alreadyLearned],5,2,now)
    expect(session.tasks.filter(t=>t.kind==='new')).toHaveLength(1)
    expect(session.tasks.some(t=>t.kind==='new'&&t.wordId===mockWords[0].id)).toBe(false)
  })
  it('reports task completions separately from distinct words and deduplicates event IDs',()=>{
    const session=createStudySession(mockWords,[],5,1,now)
    session.tasks=[{id:'a',kind:'new',wordId:mockWords[0].id,completedEventId:'one'},{id:'b',kind:'weak',wordId:mockWords[0].id,completedEventId:'two'},{id:'c',kind:'quiz',wordId:mockWords[1].id,completedEventId:'three'}]
    const one={...event('one',mockWords[0].id,now.toISOString()),responseTimeMs:3000}
    const two={...event('two',mockWords[0].id,now.toISOString(),'Again'),responseTimeMs:5000}
    const three={...event('three',mockWords[1].id,now.toISOString(),'Good','quiz'),responseTimeMs:4000}
    expect(studyReport(session,[one,one,two,three])).toMatchObject({completedTasks:3,uniqueWords:2,reviewWords:1,newWords:1,studyMs:12000,quizTotal:1,quizCorrect:1,weakWordIds:[mockWords[0].id]})
  })
})
