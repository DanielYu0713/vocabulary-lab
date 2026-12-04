import {db} from './db'
import {listItemId,reconcileRows,type CloudRecord,type FavoriteRecord,type LocalRecord,type StudyList,type StudyListItem} from './collections'
import {FAVORITES_HEADERS,STUDY_LISTS_HEADERS,STUDY_LIST_ITEMS_HEADERS} from './schema'

export type CollectionApi={read:(range:string)=>Promise<string[][]>;put:(range:string,row:string[])=>Promise<void>;append:(range:string,row:string[])=>Promise<void>}
type CollectionName='Favorites'|'Study Lists'|'Study List Items'
type CollectionValue=FavoriteRecord|StudyList|StudyListItem
type Spec<T extends CollectionValue>={name:CollectionName;range:string;headers:readonly string[];key:(row:string[])=>string;decode:(row:string[])=>T;encode:(value:T,revision:number)=>string[];table:{toArray:()=>Promise<T[]>;get:(key:string)=>Promise<T|undefined>;put:(value:T)=>Promise<unknown>}}
const revision=(row:string[],index:number)=>{const value=Number(row[index]);if(!Number.isInteger(value)||value<1)throw Error('雲端收藏或清單的 revision 無效');return value}
const bool=(value:string)=>value==='TRUE'||value==='true'
const favoriteSpec:Spec<FavoriteRecord>={name:'Favorites',range:'Favorites!A:D',headers:FAVORITES_HEADERS,key:row=>row[0],decode:row=>({wordId:row[0],favorite:bool(row[1]),updatedAt:row[2]||'',revision:revision(row,3),dirty:false}),encode:(v,r)=>[v.wordId,v.favorite?'TRUE':'FALSE',v.updatedAt,String(r)],table:db.favorites}
const listSpec:Spec<StudyList>={name:'Study Lists',range:"'Study Lists'!A:F",headers:STUDY_LISTS_HEADERS,key:row=>row[0],decode:row=>({id:row[0],name:row[1],createdAt:row[2]||'',updatedAt:row[3]||'',revision:revision(row,4),deletedAt:row[5]||undefined,dirty:false}),encode:(v,r)=>[v.id,v.name,v.createdAt,v.updatedAt,String(r),v.deletedAt||''],table:db.lists}
const itemSpec:Spec<StudyListItem>={name:'Study List Items',range:"'Study List Items'!A:E",headers:STUDY_LIST_ITEMS_HEADERS,key:row=>listItemId(row[0],row[1]),decode:row=>({id:listItemId(row[0],row[1]),listId:row[0],wordId:row[1],addedAt:row[2]||'',revision:revision(row,3),removedAt:row[4]||undefined,dirty:false}),encode:(v,r)=>[v.listId,v.wordId,v.addedAt,String(r),v.removedAt||''],table:db.listItems}
const payload=(name:CollectionName,row:string[])=>name==='Favorites'?[row[1]||'',row[2]||'']:name==='Study Lists'?[row[1]||'',row[2]||'',row[3]||'',row[5]||'']:[row[2]||'',row[4]||'']
const rowRevision=(name:CollectionName,row:string[])=>revision(row,name==='Favorites'?3:name==='Study Lists'?4:3)
const keyOf=(value:CollectionValue)=>'wordId' in value&&!('listId' in value)?value.wordId:'listId' in value?value.id:value.id
const rowAddress=(name:CollectionName,row:number)=>name==='Favorites'?`Favorites!A${row}:D${row}`:name==='Study Lists'?`'Study Lists'!A${row}:F${row}`:`'Study List Items'!A${row}:E${row}`

async function syncTable<T extends CollectionValue>(spec:Spec<T>,api:CollectionApi,conflicts:string[]){
  const readCloud=async()=>{const rows=await api.read(spec.range);if(rows[0]?.join('|')!==spec.headers.join('|'))throw Error(`${spec.name} 欄位與 Schema v2 不符`);return rows}
  const rows=await readCloud(),remote:CloudRecord[]=rows.slice(1).map((row,index)=>({row,index:index+2})).filter(item=>spec.key(item.row)).map(item=>({key:spec.key(item.row),revision:rowRevision(spec.name,item.row),payload:payload(spec.name,item.row),row:item.index}))
  const local=await spec.table.toArray(),localRows:LocalRecord[]=local.map(value=>({key:keyOf(value),revision:value.revision,dirty:value.dirty,payload:payload(spec.name,spec.encode(value,value.revision))}))
  const plan=reconcileRows(localRows,remote)
  let written=0
  for(const action of plan){
    if(action.kind==='conflict'){conflicts.push(`${spec.name}：${action.key}`);continue}
    if(action.kind==='keep')continue
    const current=await spec.table.get(action.key)
    if(action.kind==='adopt'){
      const cloud=rows[action.row? action.row-1:remote.find(row=>row.key===action.key)!.row-1]
      if(current?.dirty){conflicts.push(`${spec.name}：${action.key}`);continue}
      const adopted=spec.decode(cloud);await spec.table.put(adopted)
      if(spec.name==='Favorites')await db.words.update(action.key,{favorite:(adopted as FavoriteRecord).favorite})
      continue
    }
    if(!current)continue
    if(action.kind==='confirm'){
      if(current.dirty){const cloud=remote.find(row=>row.key===action.key)!;current.revision=action.revision!;current.dirty=payload(spec.name,spec.encode(current,current.revision)).join('\u0000')!==cloud.payload.join('\u0000');await spec.table.put(current)}
      continue
    }
    if(!current.dirty){conflicts.push(`${spec.name}：${action.key}`);continue}
    const fresh=await readCloud(),matches=fresh.slice(1).map((row,index)=>({row,index:index+2})).filter(item=>spec.key(item.row)===action.key)
    if(matches.length>1||action.kind==='append'&&matches.length||action.kind==='update'&&(matches.length!==1||rowRevision(spec.name,matches[0].row)!==current.revision||payload(spec.name,matches[0].row).join('\u0000')!==remote.find(row=>row.key===action.key)?.payload.join('\u0000'))){conflicts.push(`${spec.name}：${action.key}`);continue}
    const prepared={...current} as T
    if(spec.name==='Favorites'&&!(prepared as FavoriteRecord).updatedAt)(prepared as FavoriteRecord).updatedAt=new Date().toISOString()
    const nextRevision=action.kind==='append'?1:current.revision+1,nextRow=spec.encode(prepared,nextRevision)
    await spec.table.put(prepared)
    if(action.kind==='append')await api.append(spec.range,nextRow)
    else await api.put(rowAddress(spec.name,matches[0].index),nextRow)
    written++
    const latest=await spec.table.get(action.key)
    if(latest){latest.dirty=payload(spec.name,spec.encode(latest,latest.revision)).join('\u0000')!==payload(spec.name,nextRow).join('\u0000');latest.revision=nextRevision;await spec.table.put(latest)}
  }
  return written
}

export async function syncCollections(api:CollectionApi){const conflicts:string[]=[];const written=await syncTable(favoriteSpec,api,conflicts)+await syncTable(listSpec,api,conflicts)+await syncTable(itemSpec,api,conflicts);return {written,conflicts:[...new Set(conflicts)]}}
export async function pendingCollections(){const [favorites,lists,items]=await Promise.all([db.favorites.toArray(),db.lists.toArray(),db.listItems.toArray()]);return [...favorites,...lists,...items].filter(item=>item.dirty).length}
export async function validateCollectionsSchema(api:Pick<CollectionApi,'read'>){for(const spec of [favoriteSpec,listSpec,itemSpec]){const rows=await api.read(spec.range);if(rows[0]?.join('|')!==spec.headers.join('|'))throw Error(`${spec.name} schema mismatch; sync stopped`)} }
