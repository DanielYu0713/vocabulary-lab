import {afterEach,describe,expect,it,vi} from 'vitest'
import {playEnglish,stopSpeech} from './speech'

type FakeUtterance={lang:string;rate:number;voice:unknown;onstart?:()=>void;onend?:()=>void;onerror?:()=>void}
const setup=(online=true,voices:unknown[]=[{lang:'en-US',localService:true}])=>{
  const spoken:FakeUtterance[]=[]
  const synthesis={getVoices:()=>voices,cancel:vi.fn(),speak:vi.fn((utterance:FakeUtterance)=>spoken.push(utterance))}
  vi.stubGlobal('window',{speechSynthesis:synthesis})
  vi.stubGlobal('navigator',{onLine:online})
  vi.stubGlobal('SpeechSynthesisUtterance',class {lang='';rate=1;voice=null;onstart?:()=>void;onend?:()=>void;onerror?:()=>void;text:string;constructor(text:string){this.text=text}})
  return {spoken,synthesis}
}
afterEach(()=>{stopSpeech();vi.useRealTimers();vi.unstubAllGlobals()})

describe('audio quiz playback',()=>{
  it('cancels an earlier utterance before replaying, without queuing both',async()=>{
    const {spoken,synthesis}=setup()
    const first=playEnglish('invoice')
    const second=playEnglish('portfolio')
    expect(await first).toBe('cancelled')
    expect(synthesis.cancel).toHaveBeenCalled()
    expect(spoken).toHaveLength(2)
    spoken[1].onstart?.();spoken[1].onend?.()
    expect(await second).toBe('completed')
  })
  it('times out a silent engine so the question remains skippable',async()=>{
    vi.useFakeTimers()
    const {synthesis}=setup()
    const result=playEnglish('invoice')
    await vi.advanceTimersByTimeAsync(3500)
    expect(await result).toBe('timeout')
    expect(synthesis.cancel).toHaveBeenCalled()
  })
  it('does not start an offline audio question with no English voice',async()=>{
    const {synthesis}=setup(false,[])
    expect(await playEnglish('invoice')).toBe('unavailable')
    expect(synthesis.speak).not.toHaveBeenCalled()
  })
})
