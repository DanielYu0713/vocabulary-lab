import {db} from './db'

export type FavoriteRecord={wordId:string;favorite:boolean;updatedAt:string;revision:number;dirty:boolean}
export type StudyList={id:string;name:string;createdAt:string;updatedAt:string;revision:number;deletedAt?:string;dirty:boolean}
export type StudyListItem={id:string;listId:string;wordId:string;addedAt:string;revision:number;removedAt?:string;dirty:boolean}
export const listItemId=(listId:string,wordId:string)=>JSON.stringify([listId,wordId])
const stamp=()=>new Date().toISOString()

export async function setFavorite(wordId:string,favorite:boolean){await db.transaction('rw',db.words,db.favorites,async()=>{const old=await db.favorites.get(wordId);await db.favorites.put({wordId,favorite,updatedAt:stamp(),revision:old?.revision||0,dirty:true});await db.words.update(wordId,{favorite})})}
export async function createList(name:string){const clean=name.trim();if(!clean)throw Error('請輸入清單名稱');const now=stamp(),item:StudyList={id:crypto.randomUUID(),name:clean,createdAt:now,updatedAt:now,revision:0,dirty:true};await db.lists.add(item);return item}
export async function renameList(id:string,name:string){const clean=name.trim();if(!clean)throw Error('請輸入清單名稱');await db.lists.where('id').equals(id).modify(item=>{item.name=clean;item.updatedAt=stamp();item.dirty=true})}
export async function deleteList(id:string){const now=stamp();await db.transaction('rw',db.lists,db.listItems,async()=>{await db.lists.where('id').equals(id).modify(item=>{item.deletedAt=now;item.updatedAt=now;item.dirty=true});await db.listItems.where('listId').equals(id).modify(item=>{item.removedAt=now;item.dirty=true})})}
export async function setListMembership(listId:string,wordId:string,active:boolean){const id=listItemId(listId,wordId);await db.transaction('rw',db.lists,db.listItems,async()=>{const list=await db.lists.get(listId);if(!list||list.deletedAt)throw Error('清單不存在或已刪除');const old=await db.listItems.get(id);if(active&&old&&!old.removedAt)return;if(!active&&!old)return;const now=stamp();await db.listItems.put({id,listId,wordId,addedAt:active?now:old!.addedAt,revision:old?.revision||0,removedAt:active?undefined:now,dirty:true})})}

export type CloudRecord={key:string;revision:number;payload:string[];row:number}
export type LocalRecord={key:string;revision:number;dirty:boolean;payload:string[]}
export type ReconcileAction={key:string;kind:'adopt'|'confirm'|'append'|'update'|'keep'|'conflict';row?:number;revision?:number}
export function reconcileRows(local:LocalRecord[],remote:CloudRecord[]):ReconcileAction[]{
  const remoteMap=new Map<string,CloudRecord>(),duplicates=new Set<string>()
  for(const row of remote){if(remoteMap.has(row.key))duplicates.add(row.key);else remoteMap.set(row.key,row)}
  const localMap=new Map(local.map(row=>[row.key,row]))
  const result:ReconcileAction[]=[]
  for(const item of local){const cloud=remoteMap.get(item.key);if(duplicates.has(item.key)){result.push({key:item.key,kind:'conflict'});continue}if(!cloud){result.push({key:item.key,kind:item.revision===0?(item.dirty?'append':'keep'):'conflict'});continue}
    if(item.payload.join('\u0000')===cloud.payload.join('\u0000')&&cloud.revision>=item.revision){result.push({key:item.key,kind:'confirm',revision:cloud.revision});continue}
    if(item.dirty){result.push({key:item.key,kind:item.revision===cloud.revision?'update':'conflict',row:cloud.row,revision:cloud.revision});continue}
    result.push({key:item.key,kind:cloud.revision>item.revision?'adopt':'conflict',revision:cloud.revision})
  }
  for(const cloud of remote)if(!localMap.has(cloud.key))result.push({key:cloud.key,kind:duplicates.has(cloud.key)?'conflict':'adopt',revision:cloud.revision})
  return result
}
