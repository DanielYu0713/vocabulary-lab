import {describe,expect,it} from 'vitest'
import {mockWords} from './mock'
import type {Word} from './model'
import {ALL_QUESTION_TYPES,answerMatches,blankFromExample,makeQuestions,validMeaning} from './quiz'

const entries:[string,string,string,string][]=[
  ['acquire','取得','動詞','acquire a company = 收購公司'],
  ['invoice','發票','名詞','issue an invoice = 開立發票'],
  ['benchmark','基準','名詞','set a benchmark = 設立基準'],
  ['authorize','授權','動詞','authorize access = 授權存取'],
  ['portfolio','投資組合','名詞','investment portfolio = 投資組合'],
  ['unveil','揭露','動詞','unveil a plan = 公布計畫'],
]
const words:Word[]=entries.map(([term,meaning,pos,collocations],index)=>({...mockWords[0],id:`release-${index}`,term,key:term,meaning,pos,collocations,aliases:term==='authorize'?'authorise':'',family:term==='acquire'?'acquisition = 收購':'' ,examples:term==='acquire'?'The firm acquired a company.\n公司收購了一家企業。':`Please review the ${term} today.\n請今日複習。`}))

describe('final quiz generation',()=>{
  it('builds each requested type only from supported notes',()=>{
    for(const type of ALL_QUESTION_TYPES){const questions=makeQuestions(words,10,[type]);expect(questions.length,`type ${type}`).toBeGreaterThan(0);expect(questions.every(question=>question.type===type)).toBe(true);for(const question of questions)if(question.options.length){expect(question.options).toHaveLength(4);expect(new Set(question.options.map(value=>value.toLowerCase())).size).toBe(4);expect(question.options.filter(value=>value===question.answer)).toHaveLength(1)}}
  })
  it('accepts spelling variants and normalizes punctuation, case and spacing',()=>{
    const spelling=makeQuestions(words,10,['spelling']).find(question=>question.word.term==='authorize')!
    expect(answerMatches(spelling,'  AUTHORISE.  ')).toBe(true)
    expect(answerMatches(spelling,'  Authorize  ')).toBe(true)
  })
  it('uses the actual inflected form found in the example',()=>{
    const blank=blankFromExample(words[0])!
    expect(blank.answer).toBe('acquired')
    expect(blank.prompt).toContain('_____ a company')
    expect(blank.example).toContain('acquired')
    expect(blank.translation).toContain('收購')
  })
  it('skips unsupported or ambiguous questions and part-of-speech labels',()=>{
    expect(validMeaning('1. 動詞\n2. 中文意思：\n取得')).toBe('取得')
    expect(makeQuestions(words.slice(0,2),10,['en-zh'])).toHaveLength(0)
    const ambiguous=[words[0],{...words[1],meaning:words[0].meaning}]
    expect(makeQuestions(ambiguous,10,['zh-en'])).toHaveLength(0)
  })
})
