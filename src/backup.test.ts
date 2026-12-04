import {describe,expect,it} from 'vitest'
import {parseBackup} from './backup'

describe('JSON backup compatibility',()=>{
  it('accepts old v1 and v2 backups with their original fields',()=>{
    expect(parseBackup(JSON.stringify({version:1,words:[],events:[]})).version).toBe(1)
    expect(parseBackup(JSON.stringify({version:2,words:[],events:[],sessions:[]})).version).toBe(2)
  })
  it('requires all collection tables for v3 backups',()=>{
    expect(()=>parseBackup(JSON.stringify({version:3,words:[],events:[],sessions:[]}))).toThrow()
    expect(parseBackup(JSON.stringify({version:3,words:[],events:[],sessions:[],favorites:[],lists:[],listItems:[]})).version).toBe(3)
  })
})
