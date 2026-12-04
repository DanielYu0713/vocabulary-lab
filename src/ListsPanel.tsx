import {useState} from 'react'
import {useLiveQuery} from 'dexie-react-hooks'
import {createList,deleteList,renameList,setListMembership,type StudyList,type StudyListItem} from './collections'
import {db} from './db'
import type {Word} from './model'

function ListCard({list,items,words,onReview,onQuiz,onMessage}:{list:StudyList;items:StudyListItem[];words:Word[];onReview:(ids:string[])=>void;onQuiz:(ids:string[])=>void;onMessage:(message:string)=>void}){
  const [name,setName]=useState(list.name),[wordId,setWordId]=useState('')
  const ids=items.filter(item=>item.listId===list.id&&!item.removedAt).map(item=>item.wordId),active=new Set(ids)
  const available=words.filter(word=>!active.has(word.id))
  const act=async(action:()=>Promise<unknown>)=>{try{await action();onMessage('清單已保存在本機，連線後可同步')}catch(error){onMessage((error as Error).message)}}
  return <article className="study-list-card"><div className="list-title"><input aria-label={`清單名稱 ${list.name}`} value={name} onChange={event=>setName(event.target.value)} maxLength={80}/><button className="secondary" disabled={!name.trim()||name.trim()===list.name} onClick={()=>act(()=>renameList(list.id,name))}>重新命名</button><button className="danger" onClick={()=>{if(confirm(`刪除「${list.name}」清單？單字及學習紀錄會保留。`))void act(()=>deleteList(list.id))}}>刪除</button></div><p className="muted">{ids.length} 個單字 · {list.dirty?'待同步':'已儲存'}</p><div className="list-members">{ids.map(id=><span key={id}>{words.find(word=>word.id===id)?.term||id}<button aria-label={`從清單移除 ${id}`} onClick={()=>act(()=>setListMembership(list.id,id,false))}>×</button></span>)}</div><div className="list-add"><select aria-label={`加入單字至 ${list.name}`} value={wordId} onChange={event=>setWordId(event.target.value)}><option value="">選擇單字</option>{available.map(word=><option key={word.id} value={word.id}>{word.term}</option>)}</select><button className="secondary" disabled={!wordId} onClick={()=>{void act(()=>setListMembership(list.id,wordId,true));setWordId('')}}>加入清單</button></div><div className="list-actions"><button className="primary" disabled={!ids.length} onClick={()=>onReview(ids)}>翻卡複習</button><button className="secondary" disabled={!ids.length} onClick={()=>onQuiz(ids)}>清單測驗</button></div></article>
}

export default function ListsPanel({words,onReview,onQuiz,onMessage}:{words:Word[];onReview:(ids:string[])=>void;onQuiz:(ids:string[])=>void;onMessage:(message:string)=>void}){
  const lists=useLiveQuery(()=>db.lists.toArray(),[])||[],items=useLiveQuery(()=>db.listItems.toArray(),[])||[]
  const [name,setName]=useState('')
  const create=async()=>{try{await createList(name);setName('');onMessage('清單已建立，離線時會保存在本機')}catch(error){onMessage((error as Error).message)}}
  return <details className="panel lists-panel"><summary>自訂學習清單 <span className="muted">{lists.filter(list=>!list.deletedAt).length} 份</span></summary><p className="muted">將單字加入清單後，可單獨翻卡或測驗。刪除清單不會刪除單字或學習紀錄。</p><div className="list-add"><input aria-label="新清單名稱" placeholder="例如：面試常用詞" value={name} onChange={event=>setName(event.target.value)} maxLength={80} onKeyDown={event=>{if(event.key==='Enter')void create()}}/><button className="primary" disabled={!name.trim()} onClick={create}>建立清單</button></div>{lists.filter(list=>!list.deletedAt).length?<div className="study-list-grid">{lists.filter(list=>!list.deletedAt).map(list=><ListCard key={list.id} list={list} items={items} words={words} onReview={onReview} onQuiz={onQuiz} onMessage={onMessage}/>)}</div>:<p className="muted">尚無自訂清單。建立後可離線管理。</p>}</details>
}
