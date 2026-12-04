import 'fake-indexeddb/auto'
import {beforeEach,describe,expect,it} from 'vitest'
import {db} from './db'
import {createList,setFavorite,setListMembership} from './collections'
import {syncCollections,validateCollectionsSchema,type CollectionApi} from './collection-sync'
import {FAVORITES_HEADERS,STUDY_LISTS_HEADERS,STUDY_LIST_ITEMS_HEADERS} from './schema'

const sheet=()=>{
  const data:Record<string,string[][]>={Favorites:[[...FAVORITES_HEADERS]],'Study Lists':[[...STUDY_LISTS_HEADERS]],'Study List Items':[[...STUDY_LIST_ITEMS_HEADERS]]}
  const name=(range:string)=>range.split('!')[0].split("'").join('')
  const api:CollectionApi={read:async range=>data[name(range)].map(row=>[...row]),append:async(range,row)=>{data[name(range)].push([...row])},put:async(range,row)=>{const index=Number(range.match(/![A-Z]+(\d+)/)?.[1])-1;data[name(range)][index]=[...row]}}
  return {data,api}
}

beforeEach(async()=>{await db.open();await db.transaction('rw',[db.words,db.favorites,db.lists,db.listItems],async()=>{await db.words.clear();await db.favorites.clear();await db.lists.clear();await db.listItems.clear()})})

describe('v2 collection sync',()=>{
  it('appends once and confirms retries without duplicate rows',async()=>{
    const cloud=sheet();await setFavorite('word-1',true);const list=await createList('Practice');await setListMembership(list.id,'word-1',true)
    expect((await syncCollections(cloud.api)).written).toBe(3)
    expect((await syncCollections(cloud.api)).written).toBe(0)
    expect(cloud.data.Favorites).toHaveLength(2)
    expect(cloud.data['Study Lists']).toHaveLength(2)
    expect(cloud.data['Study List Items']).toHaveLength(2)
    expect((await db.favorites.get('word-1'))?.dirty).toBe(false)
  })
  it('preserves a local edit on revision conflict',async()=>{
    const cloud=sheet();await setFavorite('word-1',true);await syncCollections(cloud.api)
    await setFavorite('word-1',false)
    cloud.data.Favorites[1]=['word-1','TRUE','2026-12-04T00:00:00Z','2']
    const result=await syncCollections(cloud.api)
    expect(result.conflicts.length).toBe(1)
    expect(cloud.data.Favorites[1][1]).toBe('TRUE')
    expect((await db.favorites.get('word-1'))?.favorite).toBe(false)
    expect((await db.favorites.get('word-1'))?.dirty).toBe(true)
  })
  it('rejects a partial v2 migration before cloud writes',async()=>{
    const cloud=sheet();cloud.data['Study Lists'][0]=['List ID']
    await expect(validateCollectionsSchema(cloud.api)).rejects.toThrow('schema mismatch')
  })
})
