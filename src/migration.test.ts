import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {runInNewContext} from 'node:vm'
import {describe,expect,it} from 'vitest'
import {planSchemaMigration} from './migration'
import {HEADERS} from './model'
import {REVIEW_LOG_HEADERS,STUDY_LISTS_HEADERS,STUDY_LIST_ITEMS_HEADERS} from './schema'

const legacy={Vocabulary:[[...HEADERS],['word-1','invoice']], 'Review Logs':[[...REVIEW_LOG_HEADERS.slice(0,8)],['event-1']], 'Review Progress':[['Vocabulary ID'],['word-1']]}

describe('schema v2 planning',()=>{
  it('preserves legacy data and lists only additive schema work',()=>{
    const before=JSON.stringify(legacy)
    const report=planSchemaMigration(legacy)
    expect(report).toMatchObject({dryRun:true,currentVersion:1,targetVersion:2,canApply:true,vocabularyRows:1,reviewLogRows:1,rowsWithoutCreatedAt:1})
    expect(report.plannedSheets).toEqual(['Learning Settings','Favorites','Study Lists','Study List Items'])
    expect(report.plannedColumns).toEqual([
      {sheet:'Vocabulary',columns:['Created At (ISO)','Updated At (ISO)']},
      {sheet:'Review Logs',columns:['Question Type','Question ID','Response Time (ms)','Selected Answer','Correct Answer','Session ID']},
    ])
    expect(JSON.stringify(legacy)).toBe(before)
  })
  it('is idempotent for a matching v2 schema and rejects occupied columns',()=>{
    const v2={...legacy,Vocabulary:[[...HEADERS,'Created At (ISO)','Updated At (ISO)'],['word-1','invoice']], 'Review Logs':[[...REVIEW_LOG_HEADERS],['event-1']], 'Learning Settings':[['Schema Version','Algorithm','Daily New Limit','Desired Retention','Updated At (ISO)','Revision'],['2','fsrs-v1','15','0.9','','1']],Favorites:[['Vocabulary ID','Favorite','Updated At (ISO)','Revision']], 'Study Lists':[[...STUDY_LISTS_HEADERS]], 'Study List Items':[[...STUDY_LIST_ITEMS_HEADERS]]}
    expect(planSchemaMigration(v2)).toMatchObject({currentVersion:2,plannedColumns:[],plannedSheets:[],canApply:true})
    const occupied={...legacy,Vocabulary:[[...HEADERS,'Private Notes'],['word-1','invoice']]}
    expect(planSchemaMigration(occupied).canApply).toBe(false)
  })
  it('reports duplicate favorite IDs, orphan events, and multiple settings rows',()=>{
    const snapshot={...legacy,'Review Logs':[[...REVIEW_LOG_HEADERS.slice(0,8)],['event-1','missing-word']],Favorites:[['Vocabulary ID','Favorite','Updated At (ISO)','Revision'],['word-1','TRUE'],['word-1','FALSE']],'Learning Settings':[['Schema Version','Algorithm','Daily New Limit','Desired Retention','Updated At (ISO)','Revision'],['2','fsrs-v1','15','0.9','','1'],['2','fsrs-v1','20','0.85','','2']]}
    const report=planSchemaMigration(snapshot)
    expect(report.idConflicts.some(item=>item.sheet==='Favorites'&&item.id==='word-1')).toBe(true)
    expect(report.conflicts.some(message=>message.includes('Review Logs')&&message.includes('missing-word'))).toBe(true)
    expect(report.conflicts.some(message=>message.includes('Learning Settings'))).toBe(true)
    expect(report.canApply).toBe(false)
  })
  it('can resume a failed migration with an empty newly created sheet',()=>{
    const snapshot={...legacy,Favorites:[[]]}
    const report=planSchemaMigration(snapshot)
    expect(report.canApply).toBe(true)
    expect(report.plannedColumns.find(item=>item.sheet==='Favorites')?.columns).toEqual(['Vocabulary ID','Favorite','Updated At (ISO)','Revision'])
  })
})

describe('Apps Script migration dry run',()=>{
  it('reads the legacy spreadsheet without writing',()=>{
    const source=readFileSync(new URL('../apps-script/Code.gs',import.meta.url),'utf8')+'\n'+readFileSync(new URL('../apps-script/Migration.gs',import.meta.url),'utf8')
    let writes=0
    const sheet=(data:string[][])=>({getDataRange:()=>({getValues:()=>data}),getRange:()=>{writes++;throw Error('unexpected write')},copyTo:()=>{writes++;throw Error('unexpected copy')}})
    const vocabData=legacy.Vocabulary.map(row=>[...row])
    const tables:Record<string,ReturnType<typeof sheet>>={Vocabulary:sheet(vocabData), 'Review Logs':sheet(legacy['Review Logs'].map(row=>[...row])), 'Review Progress':sheet(legacy['Review Progress'].map(row=>[...row]))}
    const runtime=runInNewContext(source+'\n;({dryRunSchemaMigration})',{
      PropertiesService:{getScriptProperties:()=>({getProperty:(key:string)=>key==='SHEET_ID'?'test-id':''})},
      SpreadsheetApp:{openById:()=>({getSheetByName:(name:string)=>tables[name]})},
      Utilities:{DigestAlgorithm:{SHA_256:'sha256'},computeDigest:(_algorithm:string,value:string)=>[...createHash('sha256').update(value).digest()]},
      console:{log:()=>{}},
    }) as {dryRunSchemaMigration:()=>{canApply:boolean;plannedSheets:string[];confirmationCode:string}}
    const result=runtime.dryRunSchemaMigration()
    expect(result.canApply).toBe(true)
    expect(result.plannedSheets).toContain('Learning Settings')
    expect(result.confirmationCode).toMatch(/^VL2-/)
    vocabData[1][1]='changed without adding a row'
    expect(runtime.dryRunSchemaMigration().confirmationCode).not.toBe(result.confirmationCode)
    expect(writes).toBe(0)
  })
  it('keeps existing Created At and writes timestamps only after real import changes',()=>{
    const source=readFileSync(new URL('../apps-script/Code.gs',import.meta.url),'utf8')
    const writes:{row:number;column:number;values:unknown[][]}[]=[]
    const vocabulary={getMaxColumns:()=>19,getLastRow:()=>2,getRange:(row:number,column:number,count=1,width=1)=>({
      getValues:()=>row===1&&column===18?[['Created At (ISO)','Updated At (ISO)']]:[['']],
      setValue:(value:unknown)=>writes.push({row,column,values:[[value]]}),
      setValues:(values:unknown[][])=>{expect(values).toHaveLength(count);expect(values[0]).toHaveLength(width);writes.push({row,column,values})},
    })}
    const progress={getLastRow:()=>1,getRange:(row:number,column:number,count=1,width=1)=>({setValues:(values:unknown[][])=>{expect(values).toHaveLength(count);expect(values[0]).toHaveLength(width);writes.push({row,column,values})}})}
    const report={parsed:2,uniqueTerms:2,matchedExisting:1,added:1,updated:1,skipped:0,reviewCount:0,failedCount:0,duplicateCount:0,review:[],failed:[],updates:[{term:'invoice',position:'p2',row:2,changes:[{column:6,value:'new meaning'}],rawNotes:[],fields:[]}],additions:[{term:'new',position:'p3',row:Array.from({length:17},(_,i)=>i===0?'word-new':'')} ]}
    const runner=runInNewContext(source+'\nloadPlan_=()=>({sheet:__sheet,report:__report});runImport',{
      LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock:()=>{}})},
      SpreadsheetApp:{openById:()=>({getSheetByName:()=>progress})},
      PropertiesService:{getScriptProperties:()=>({getProperty:()=>''})},
      console:{log:()=>{}},__sheet:vocabulary,__report:report,
    }) as ()=>unknown
    runner()
    expect(writes.some(write=>write.row===2&&write.column===18)).toBe(false)
    expect(writes.some(write=>write.row===2&&write.column===19)).toBe(true)
    expect(writes.find(write=>write.row===3&&write.column===18)?.values[0]).toHaveLength(2)
  })
})
