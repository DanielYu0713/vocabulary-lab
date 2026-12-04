export type SettingsSyncDecision='adopt'|'upload'|'conflict'
export function planSettingsSync(remoteVersion:number,remoteRevision:number,localRevision:number,dirty:boolean):SettingsSyncDecision{
  if(remoteVersion!==2||!Number.isInteger(remoteRevision)||remoteRevision<1)return 'conflict'
  if(!dirty)return 'adopt'
  if(localRevision===remoteRevision||localRevision===0&&remoteRevision===1)return 'upload'
  return 'conflict'
}
