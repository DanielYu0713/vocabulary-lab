import type {Word} from './model'
import {collocationItems,exampleBlocks,highlightedParts,meaningGroups,noteLines} from './word-notes'

type NoteField='collocations'|'context'|'family'|'notes'
const sections:{field:NoteField;title:string}[]=[
  {field:'collocations',title:'常見搭配'},
  {field:'context',title:'使用情境'},
  {field:'family',title:'衍生字'},
  {field:'notes',title:'補充筆記'},
]

export default function WordNotes({word,compact=false}:{word:Word;compact?:boolean}){
  const meanings=meaningGroups(word.meaning,word.pos)
  const examples=exampleBlocks(word.examples)
  return <div className={'word-notes'+(compact?' word-notes-compact':'')}>
    {meanings.length>0&&<section className="note-section note-meaning"><h3>中文意思</h3><ul className="meaning-groups">{meanings.map((group,i)=><li key={i}>{group.label&&<strong className="meaning-pos">{group.label}</strong>}<ul className="note-bullets">{group.items.map((line,j)=><li key={j}>{line}</li>)}</ul></li>)}</ul></section>}
    {examples.length>0&&<section className="note-section"><h3>例句與翻譯</h3><div className="note-examples">{examples.map((block,i)=><div className="note-example" key={i}>{block.english&&<p lang="en">{highlightedParts(block.english,word.term).map((part,j)=>part.match?<mark key={j}>{part.text}</mark>:<span key={j}>{part.text}</span>)}</p>}{block.translation&&<p lang="zh-TW">{block.translation}</p>}</div>)}</div></section>}
    {sections.filter(({field})=>(field==='collocations'?collocationItems(word[field]):noteLines(word[field])).length>0).map(({field,title})=><section className="note-section" key={field}><h3>{title}</h3><ul className={field==='collocations'?'note-bullets':''}>{(field==='collocations'?collocationItems(word[field]):noteLines(word[field])).map((line,i)=><li key={i}>{line}</li>)}</ul></section>)}
    {!compact&&word.rawNote.trim()&&<details className="note-raw"><summary>查看原始筆記</summary><p>{word.rawNote}</p></details>}
  </div>
}
