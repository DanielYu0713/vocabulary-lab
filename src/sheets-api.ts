export type ValuesAction = 'append'
export const VOCAB_RANGE='Vocabulary!A:Q'
export const REVIEW_LOGS_RANGE="'Review Logs'!A:H"

/** Google Sheets uses a literal `:append` after the encoded A1 range. */
export function valuesUrl(spreadsheetId:string,range:string,query:Record<string,string>={},action?:ValuesAction):string {
  const id=spreadsheetId.trim()
  if(!/^[A-Za-z0-9_-]{20,}$/.test(id))throw new Error('VITE_SPREADSHEET_ID 必須是試算表 ID，不能填完整網址')
  const encodedRange=encodeURIComponent(range).replace(/'/g,'%27')
  const url=new URL(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values/${encodedRange}${action?':'+action:''}`)
  for(const [key,value] of Object.entries(query))url.searchParams.set(key,value)
  return url.toString()
}

export async function googleErrorMessage(response:Response):Promise<string> {
  const contentType=response.headers.get('content-type')||''
  if(contentType.includes('application/json')){
    try{const payload=await response.json() as {error?:{message?:string;status?:string}};return payload.error?.message||payload.error?.status||'Google API 回傳未知錯誤'}catch{return 'Google API 回傳無法解析的 JSON 錯誤'}
  }
  // Google can return a full HTML error page for an invalid REST route.
  if(contentType.includes('text/html'))return 'Google Sheets API 路徑無效；請重新整理網站，確認已載入最新版程式'
  return (await response.text()).slice(0,300)||'Google API 回傳空白錯誤'
}
