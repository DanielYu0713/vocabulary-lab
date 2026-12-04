/** Schema v2 migration. Run dryRunSchemaMigration first. No trigger calls these functions. */
const VL2_VERSION = 2;
const VL2_HEADERS = {
  Vocabulary: [...COLUMNS, 'Created At (ISO)', 'Updated At (ISO)'],
  'Review Logs': ['Event ID','Vocabulary ID','Reviewed At (ISO)','Mode','Rating','Correct','Device ID','Algorithm Version','Question Type','Question ID','Response Time (ms)','Selected Answer','Correct Answer','Session ID'],
  'Learning Settings': ['Schema Version','Algorithm','Daily New Limit','Desired Retention','Updated At (ISO)','Revision'],
  Favorites: ['Vocabulary ID','Favorite','Updated At (ISO)','Revision'],
  'Study Lists': ['List ID','Name','Created At (ISO)','Updated At (ISO)','Revision','Deleted At (ISO)'],
  'Study List Items': ['List ID','Vocabulary ID','Added At (ISO)','Revision','Removed At (ISO)'],
};

function vl2Rows_(sheet) {return sheet ? sheet.getDataRange().getValues().map(row=>row.map(value=>String(value==null?'':value))) : [];}
function vl2Filled_(rows) {return rows.slice(1).filter(row=>row.some(value=>value.trim()));}
function vl2Duplicates_(rows,column) {const seen=new Map(),out=[];rows.slice(1).forEach((row,index)=>{const id=(row[column]||'').trim();if(!id)return;if(seen.has(id))out.push({id,firstRow:seen.get(id),row:index+2});else seen.set(id,index+2)});return out;}
function vl2Digest_(value) {return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,JSON.stringify(value)).map(byte=>('0'+((byte+256)%256).toString(16)).slice(-2)).join('').slice(0,16);}

function vl2Plan_(book) {
  const current=[],plannedColumns=[],plannedSheets=[],conflicts=[];
  const data={};
  for(const name of ['Vocabulary','Review Logs','Review Progress','Learning Settings','Favorites','Study Lists','Study List Items']){
    const sheet=book.getSheetByName(name);if(sheet)data[name]=vl2Rows_(sheet);
    current.push({sheet:name,exists:!!sheet,headers:sheet?(data[name][0]||[]):[],dataRows:sheet?vl2Filled_(data[name]).length:0});
  }
  if(!data.Vocabulary)conflicts.push('缺少 Vocabulary 工作表');
  if(!data['Review Logs'])conflicts.push('缺少 Review Logs 工作表');
  if(!data['Review Progress'])conflicts.push('缺少 Review Progress 工作表');
  for(const [name,expected] of Object.entries(VL2_HEADERS)){
    const rows=data[name];if(!rows){if(name!=='Vocabulary'&&name!=='Review Logs')plannedSheets.push(name);continue}
    const header=rows[0]||[],prefix=name==='Vocabulary'?17:name==='Review Logs'?7:expected.length,missing=[],emptyNewSheet=name!=='Vocabulary'&&name!=='Review Logs'&&vl2Filled_(rows).length===0;
    for(let i=0;i<prefix;i++)if(header[i]!==expected[i]){if(emptyNewSheet&&!header[i])missing.push(expected[i]);else conflicts.push(`${name} 第 ${i+1} 欄標題不符`)}
    for(let i=prefix;i<expected.length;i++)if(header[i]&&header[i]!==expected[i])conflicts.push(`${name} 第 ${i+1} 欄已有其他資料`);else if(!header[i])missing.push(expected[i]);
    if(header.slice(expected.length).some(Boolean))conflicts.push(`${name} 有未規劃的尾端欄位`);
    if(missing.length)plannedColumns.push({sheet:name,columns:missing});
  }
  const settings=data['Learning Settings']||[],version=settings[1]?.[0]?Number(settings[1][0]):1;
  if(!Number.isInteger(version)||version<1||version>VL2_VERSION)conflicts.push('不支援的 Schema Version');
  const duplicateVocabularyIds=vl2Duplicates_(data.Vocabulary||[],0),duplicateEventIds=vl2Duplicates_(data['Review Logs']||[],0);
  const idConflicts=[...duplicateVocabularyIds.map(x=>({sheet:'Vocabulary',...x})),...duplicateEventIds.map(x=>({sheet:'Review Logs',...x})),...vl2Duplicates_(data['Review Progress']||[],0).map(x=>({sheet:'Review Progress',...x})),...vl2Duplicates_(data.Favorites||[],0).map(x=>({sheet:'Favorites',...x})),...vl2Duplicates_(data['Study Lists']||[],0).map(x=>({sheet:'Study Lists',...x}))];
  const wordIds=new Set(vl2Filled_(data.Vocabulary||[]).map(row=>row[0])),listIds=new Set(vl2Filled_(data['Study Lists']||[]).map(row=>row[0]));
  if(vl2Filled_(settings).length>1)conflicts.push('Learning Settings 必須只有一筆設定列');
  for(const row of vl2Filled_(data['Review Logs']||[]))if(row[1]&&!wordIds.has(row[1]))conflicts.push(`Review Logs 無效 Vocabulary ID：${row[1]}`);
  for(const row of vl2Filled_(data.Favorites||[]))if(row[0]&&!wordIds.has(row[0]))conflicts.push(`Favorites 無效 Vocabulary ID：${row[0]}`);
  const pairIds=new Set();for(const row of vl2Filled_(data['Study List Items']||[])){const pair=`${row[0]} / ${row[1]}`;if(pairIds.has(pair))conflicts.push(`Study List Items 重複關聯：${pair}`);pairIds.add(pair);if(row[0]&&!listIds.has(row[0]))conflicts.push(`Study List Items 無效 List ID：${row[0]}`);if(row[1]&&!wordIds.has(row[1]))conflicts.push(`Study List Items 無效 Vocabulary ID：${row[1]}`)}
  const createdIndex=(data.Vocabulary?.[0]||[]).indexOf('Created At (ISO)');
  const report={dryRun:true,currentVersion:version,targetVersion:VL2_VERSION,current,plannedColumns,plannedSheets,conflicts,idConflicts,defaults:{schemaVersion:2,algorithm:'fsrs-v1',dailyNewLimit:15,desiredRetention:0.9,revision:1},rowsWithoutCreatedAt:vl2Filled_(data.Vocabulary||[]).filter(row=>createdIndex<0||!row[createdIndex]).length,backupSheets:['Vocabulary','Review Logs','Review Progress'],sourceFingerprint:vl2Digest_(data),canApply:conflicts.length===0&&idConflicts.length===0};
  return {...report,confirmationCode:'VL2-'+vl2Digest_(report)};
}

function dryRunSchemaMigration() {if(!SHEET_ID)throw Error('缺少 SHEET_ID 指令碼屬性');const report=vl2Plan_(SpreadsheetApp.openById(SHEET_ID));console.log(JSON.stringify(report));return report;}

/** Manual only: set Script Property SCHEMA_MIGRATION_CONFIRMATION to the current Dry Run code. */
function runSchemaMigration() {
  const lock=LockService.getScriptLock();if(!lock.tryLock(30000))throw Error('已有資料表作業執行中');
  try{
    const book=SpreadsheetApp.openById(SHEET_ID),plan=vl2Plan_(book),properties=PropertiesService.getScriptProperties();
    if(!plan.canApply)throw Error('Dry Run 有衝突，停止遷移');
    if(plan.currentVersion===VL2_VERSION&&!plan.plannedColumns.length&&!plan.plannedSheets.length)return {changed:false,version:VL2_VERSION};
    if(properties.getProperty('SCHEMA_MIGRATION_CONFIRMATION')!==plan.confirmationCode)throw Error('確認碼不符；請重新執行 dryRunSchemaMigration');
    const stamp=Utilities.formatDate(new Date(),'UTC','yyyyMMddHHmmss'),prefix='__VL_v2_'+stamp;
    for(const name of plan.backupSheets){const sheet=book.getSheetByName(name);if(sheet)sheet.copyTo(book).setName(prefix+'_'+name)}
    if(vl2Plan_(book).confirmationCode!==plan.confirmationCode)throw Error('備份期間資料已變動；請重新執行 Dry Run');
    for(const item of plan.plannedColumns){const sheet=book.getSheetByName(item.sheet),expected=VL2_HEADERS[item.sheet];if(sheet.getMaxColumns()<expected.length)sheet.insertColumnsAfter(sheet.getMaxColumns(),expected.length-sheet.getMaxColumns());for(const header of item.columns){const index=expected.indexOf(header)+1;const cell=sheet.getRange(1,index);if(cell.getValue()&&cell.getValue()!==header)throw Error(`遷移時欄位衝突：${item.sheet} ${index}`);cell.setValue(header)}}
    for(const name of plan.plannedSheets){const sheet=book.insertSheet(name);sheet.getRange(1,1,1,VL2_HEADERS[name].length).setValues([VL2_HEADERS[name]])}
    const settings=book.getSheetByName('Learning Settings');
    if(!settings.getRange(2,1).getValue())settings.getRange(2,1,1,6).setValues([[2,'fsrs-v1',15,0.9,new Date().toISOString(),1]]);
    properties.deleteProperty('SCHEMA_MIGRATION_CONFIRMATION');
    return {changed:true,version:VL2_VERSION,backupPrefix:prefix};
  }finally{lock.releaseLock()}
}

/** Copies backups into preview tabs. Never overwrites current production tabs. */
function prepareSchemaRestore() {
  const prefix=PropertiesService.getScriptProperties().getProperty('SCHEMA_RESTORE_BACKUP_PREFIX');if(!/^__VL_v2_\d{14}$/.test(prefix||''))throw Error('先設定有效的 SCHEMA_RESTORE_BACKUP_PREFIX');
  const book=SpreadsheetApp.openById(SHEET_ID),stamp=Utilities.formatDate(new Date(),'UTC','yyyyMMddHHmmss'),created=[];
  for(const name of ['Vocabulary','Review Logs','Review Progress']){const backup=book.getSheetByName(prefix+'_'+name);if(!backup)throw Error(`找不到備份：${name}`)}
  for(const name of ['Vocabulary','Review Logs','Review Progress'])created.push(book.getSheetByName(prefix+'_'+name).copyTo(book).setName('__VL_restore_preview_'+stamp+'_'+name).getName());
  return {previewSheets:created,productionUnchanged:true};
}
