import {describe,expect,it} from 'vitest'
import {eventRow,parseEvents} from './google'
import {planSettingsSync} from './settings-sync'
import type {ReviewEvent} from './model'

describe('cross-device settings revisions',()=>{
  it('adopts unchanged remote data, uploads matching revisions, and reports conflicts',()=>{
    expect(planSettingsSync(2,3,2,false)).toBe('adopt')
    expect(planSettingsSync(2,3,3,true)).toBe('upload')
    expect(planSettingsSync(2,3,2,true)).toBe('conflict')
    expect(planSettingsSync(2,1,0,true)).toBe('upload')
    expect(planSettingsSync(3,1,1,true)).toBe('conflict')
  })
})

describe('legacy and v2 event rows',()=>{
  const event:ReviewEvent={eventId:'event-1',wordId:'word-1',at:'2026-12-02T08:00:00.000Z',mode:'quiz',rating:'Good',correct:true,deviceId:'device-1',algorithm:'fsrs-v1',quizType:'zh-en',questionId:'q-1',responseTimeMs:3210,selectedAnswer:'answer',correctAnswer:'answer',sessionId:'session-1'}
  it('keeps the original eight columns for a legacy sheet',()=>{
    const row=eventRow(event,false)
    expect(row).toHaveLength(8)
    expect(parseEvents([[],row])[0]).toMatchObject({eventId:event.eventId,wordId:event.wordId})
    expect(parseEvents([[],row])[0].sessionId).toBeUndefined()
  })
  it('round trips all v2 metadata without adding another event',()=>{
    const row=eventRow(event,true)
    expect(row).toHaveLength(14)
    expect(parseEvents([[],row])).toEqual([event])
  })
})
