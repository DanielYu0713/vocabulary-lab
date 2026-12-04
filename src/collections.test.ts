import {describe,expect,it} from 'vitest'
import {listItemId,reconcileRows} from './collections'

describe('offline collection reconciliation',()=>{
  it('preserves offline edits when a second device changed the same row',()=>{
    expect(reconcileRows([{key:'word-1',revision:2,dirty:true,payload:['FALSE','later']}],[{key:'word-1',revision:3,payload:['TRUE','remote'],row:2}])[0].kind).toBe('conflict')
  })
  it('recognizes confirmed retry after an interrupted response',()=>{
    expect(reconcileRows([{key:'word-1',revision:0,dirty:true,payload:['TRUE','2026-12-04']}],[{key:'word-1',revision:1,payload:['TRUE','2026-12-04'],row:2}])[0]).toMatchObject({kind:'confirm',revision:1})
  })
  it('keeps tombstones and detects duplicate cloud IDs',()=>{
    expect(reconcileRows([{key:'list-1',revision:1,dirty:true,payload:['name','','','deleted']}],[{key:'list-1',revision:1,payload:['name','','',''],row:2}])[0].kind).toBe('update')
    expect(reconcileRows([],[{key:'list-1',revision:1,payload:[],row:2},{key:'list-1',revision:2,payload:[],row:3}]).every(action=>action.kind==='conflict')).toBe(true)
    expect(listItemId('list-1','word:2')).not.toBe(listItemId('list-1:word','2'))
  })
})
