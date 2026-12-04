import {DEFAULT_LEARNING_SETTINGS,SCHEMA_SHEETS,SCHEMA_VERSION} from './schema'

export type SheetSnapshot=Record<string,string[][]>
export type IdConflict={sheet:string;id:string;rows:number[]}
export type SettingsMigrationReport={
  dryRun:true
  currentVersion:number
  targetVersion:number
  currentStructures:{sheet:string;headers:string[];dataRows:number}[]
  plannedColumns:{sheet:string;columns:string[]}[]
  plannedSheets:string[]
  conflicts:string[]
  idConflicts:IdConflict[]
  defaults:typeof DEFAULT_LEARNING_SETTINGS
  backupSheets:string[]
  vocabularyRows:number
  reviewLogRows:number
  duplicateVocabularyIds:number
  duplicateEventIds:number
  missingVocabularyColumns:string[]
  settingsSheetExists:boolean
  settingsHeaders:string[]
  rowsWithoutCreatedAt:number
  canApply:boolean
}

const rows=(data:string[][])=>data.slice(1).filter(row=>row.some(value=>String(value||'').trim()))
const conflictsFor=(sheet:string,data:string[][],column:number):IdConflict[]=>{
  const positions=new Map<string,number[]>()
  data.slice(1).forEach((row,index)=>{const id=String(row[column]||'').trim();if(id)positions.set(id,[...(positions.get(id)||[]),index+2])})
  return [...positions].filter(([,matches])=>matches.length>1).map(([id,matches])=>({sheet,id,rows:matches}))
}

export function planSchemaMigration(snapshot:SheetSnapshot):SettingsMigrationReport{
  const currentStructures=Object.entries(snapshot).map(([sheet,data])=>({sheet,headers:data[0]||[],dataRows:rows(data).length}))
  const conflicts:string[]=[]
  const plannedColumns:{sheet:string;columns:string[]}[]=[]
  const plannedSheets:string[]=[]
  const vocabulary=snapshot.Vocabulary||[]
  const logs=snapshot['Review Logs']||[]
  if(!vocabulary.length)conflicts.push('缺少 Vocabulary 工作表')
  if(!logs.length)conflicts.push('缺少 Review Logs 工作表')
  if(!snapshot['Review Progress'])conflicts.push('缺少 Review Progress 工作表')
  for(const [sheet,expected] of Object.entries(SCHEMA_SHEETS)){
    const data=snapshot[sheet]
    if(!data){if(sheet!=='Vocabulary'&&sheet!=='Review Logs')plannedSheets.push(sheet);continue}
    const actual=data[0]||[]
    const existingPrefix=sheet==='Vocabulary'?17:sheet==='Review Logs'?7:expected.length
    const emptyNewSheet=sheet!=='Vocabulary'&&sheet!=='Review Logs'&&rows(data).length===0
    const missing:string[]=[]
    for(let index=0;index<Math.min(existingPrefix,expected.length);index++)if(actual[index]!==expected[index]){
      if(emptyNewSheet&&!actual[index])missing.push(expected[index])
      else conflicts.push(`${sheet} 第 ${index+1} 欄標題不符：預期 ${expected[index]}，目前 ${actual[index]||'空白'}`)
    }
    for(let index=existingPrefix;index<expected.length;index++){
      const value=actual[index]||''
      if(value&&value!==expected[index])conflicts.push(`${sheet} 第 ${index+1} 欄已有其他標題：${value}`)
      else if(!value)missing.push(expected[index])
    }
    if(missing.length)plannedColumns.push({sheet,columns:missing})
    if(actual.length>expected.length&&actual.slice(expected.length).some(Boolean))conflicts.push(`${sheet} 存在未納入遷移規格的尾端欄位`)
  }
  const settings=snapshot['Learning Settings']||[]
  const versionCell=settings[1]?.[0]
  const currentVersion=versionCell?Number(versionCell):1
  if(!Number.isInteger(currentVersion)||currentVersion<1||currentVersion>SCHEMA_VERSION)conflicts.push(`不支援的 Schema Version：${versionCell}`)
  const idConflicts=[...conflictsFor('Vocabulary',vocabulary,0),...conflictsFor('Review Logs',logs,0),...conflictsFor('Review Progress',snapshot['Review Progress']||[],0),...conflictsFor('Favorites',snapshot.Favorites||[],0),...conflictsFor('Study Lists',snapshot['Study Lists']||[],0)]
  const listItems=snapshot['Study List Items']||[]
  const composite=new Map<string,number[]>()
  listItems.slice(1).forEach((row,index)=>{if(row[0]&&row[1]){const key=`${row[0]} / ${row[1]}`;composite.set(key,[...(composite.get(key)||[]),index+2])}})
  for(const [id,matches] of composite)if(matches.length>1)idConflicts.push({sheet:'Study List Items',id,rows:matches})
  const knownWords=new Set(rows(vocabulary).map(row=>row[0]))
  const knownLists=new Set(rows(snapshot['Study Lists']||[]).map(row=>row[0]))
  if(rows(settings).length>1)conflicts.push('Learning Settings 必須只有一筆設定列')
  for(const row of rows(logs))if(row[1]&&!knownWords.has(row[1]))conflicts.push(`Review Logs 找不到 Vocabulary ID：${row[1]}`)
  for(const row of rows(snapshot.Favorites||[]))if(row[0]&&!knownWords.has(row[0]))conflicts.push(`Favorites 指向不存在的 Vocabulary ID：${row[0]}`)
  for(const row of rows(listItems))if(row[1]&&!knownWords.has(row[1]))conflicts.push(`Study List Items 指向不存在的 Vocabulary ID：${row[1]}`)
  else if(row[0]&&!knownLists.has(row[0]))conflicts.push(`Study List Items 指向不存在的 List ID：${row[0]}`)
  const createdIndex=(vocabulary[0]||[]).indexOf('Created At (ISO)')
  const vocabularyRows=rows(vocabulary).filter(row=>row[0])
  const reviewLogRows=rows(logs).filter(row=>row[0])
  const missingVocabularyColumns=plannedColumns.find(item=>item.sheet==='Vocabulary')?.columns||[]
  return {
    dryRun:true,currentVersion,targetVersion:SCHEMA_VERSION,currentStructures,plannedColumns,plannedSheets,conflicts,idConflicts,
    defaults:DEFAULT_LEARNING_SETTINGS,backupSheets:['Vocabulary','Review Logs','Review Progress'],
    vocabularyRows:vocabularyRows.length,reviewLogRows:reviewLogRows.length,
    duplicateVocabularyIds:idConflicts.filter(item=>item.sheet==='Vocabulary').length,
    duplicateEventIds:idConflicts.filter(item=>item.sheet==='Review Logs').length,
    missingVocabularyColumns,settingsSheetExists:Boolean(snapshot['Learning Settings']),settingsHeaders:settings[0]||[],
    rowsWithoutCreatedAt:vocabularyRows.filter(row=>createdIndex<0||!row[createdIndex]).length,
    canApply:conflicts.length===0&&idConflicts.length===0,
  }
}
