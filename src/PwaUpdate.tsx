import {useEffect,useState} from 'react'
import {registerSW} from 'virtual:pwa-register'
import {db} from './db'

export default function PwaUpdate(){
  const [ready,setReady]=useState(false),[error,setError]=useState('')
  const [install,setInstall]=useState<((reloadPage?:boolean)=>Promise<void>)|null>(null)
  useEffect(()=>{const update=registerSW({onNeedRefresh(){setReady(true)},onOfflineReady(){},onRegisterError(reason){setError(String(reason))}});setInstall(()=>update)},[])
  const apply=async()=>{try{await db.open();await db.transaction('r',[db.events,db.sessions],async()=>{await db.events.count();await db.sessions.count()});await install?.(true)}catch(reason){setError((reason as Error).message)}}
  if(!ready&&!error)return null
  return <div className="pwa-update" role="status">{error?<span>更新檢查失敗：{error}</span>:<><span>有新版可用；本機複習紀錄與進行中的每日計畫已儲存在此裝置。</span><button className="primary" onClick={apply}>更新網站</button><button className="secondary" onClick={()=>setReady(false)}>稍後</button></>}</div>
}
