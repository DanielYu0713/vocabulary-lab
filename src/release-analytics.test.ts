import {describe,expect,it} from 'vitest'
import {releaseAnalytics} from './release-analytics'
import type {ReviewEvent,Word} from './model'

const word=(id:string,createdAt?:string):Word=>({id,term:id,key:id,base:'',aliases:'',pos:'noun',meaning:'意思',examples:'',priority:'high',context:'',collocations:'',family:'',notes:'',article:'',dateHeading:'',sourceUrl:'',rawNote:'',createdAt})
const event=(eventId:string,wordId:string,mode:'flashcard'|'quiz',at:string,correct=true,quizType?:string,responseTimeMs?:number):ReviewEvent=>({eventId,wordId,at,mode,rating:correct?'Good':'Again',correct,deviceId:'test',algorithm:'fsrs-v1',quizType,responseTimeMs})

describe('release analytics uses real event sources',()=>{
  it('deduplicates Event IDs, uses Taipei days, and separates quiz accuracy from ratings',()=>{
    const records=[event('a','one','flashcard','2026-12-03T16:30:00Z',false),event('a','one','flashcard','2026-12-03T16:30:00Z',false),event('b','one','quiz','2026-12-04T01:00:00Z',true,'spelling',2400),event('c','two','quiz','2026-12-04T02:00:00Z',false,'spelling')]
    const result=releaseAnalytics([word('one','2026-12-03T16:15:00Z'),word('two')],records,new Date('2026-12-04T12:00:00Z'))
    expect(result.events).toHaveLength(3)
    expect(result.quiz).toHaveLength(2)
    expect(result.byType).toEqual([{type:'spelling',count:2,correct:1}])
    expect(result.newLearned[result.newLearned.length-1]).toEqual({day:'2026-12-04',count:1})
    expect(result.created[result.created.length-1]).toEqual({day:'2026-12-04',count:1})
    expect(result.responseTimeSamples).toBe(1)
    expect(result.medianMs).toBe(2400)
    expect(result.mistakes[0].word.id).toBe('two')
  })
  it('does not invent historical times or ability scores',()=>{
    const result=releaseAnalytics([word('one')],[event('a','one','flashcard','2026-12-04T00:00:00Z')],new Date('2026-12-04T12:00:00Z'))
    expect(result.quiz).toHaveLength(0)
    expect(result.medianMs).toBeNull()
    expect(result.created.every(item=>item.count===0)).toBe(true)
    expect(result.advice).toContain('樣本不足')
  })
  it('aligns five calendar rows to Monday through Sunday and marks future dates',()=>{
    const result=releaseAnalytics([],[],new Date('2026-12-04T12:00:00Z'))
    expect(result.heatmap).toHaveLength(35)
    expect(new Date(`${result.heatmap[0].day}T12:00:00Z`).getUTCDay()).toBe(1)
    expect(result.heatmap.filter(day=>day.isFuture).map(day=>day.day)).toEqual(['2026-12-05','2026-12-06'])
  })
})
