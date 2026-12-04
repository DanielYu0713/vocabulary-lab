export function syncTimeLabel(iso:string,now=new Date()):string{
  if(!iso)return '尚未同步'
  const date=new Date(iso)
  if(Number.isNaN(date.getTime()))return '同步時間不明'
  const absolute=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(date)
  const minutes=Math.max(0,Math.floor((now.getTime()-date.getTime())/60000))
  const relative=minutes<1?'剛剛':minutes<60?`${minutes} 分鐘前`:minutes<1440?`${Math.floor(minutes/60)} 小時前`:`${Math.floor(minutes/1440)} 天前`
  return `${absolute}（${relative}）`
}
