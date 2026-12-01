import {describe,expect,it} from 'vitest'
import {googleErrorMessage,valuesUrl} from './sheets-api'

const id='1Ig9Vii6M9ODY22CH1OJyGTm1lTEJjK3ht5uDNQQWHsI'

describe('Google Sheets values API URL',()=>{
  it('encodes the A1 range while keeping append as a literal method suffix',()=>{
    const url=valuesUrl(id,"'Review Logs'!A1:H10000",{valueInputOption:'RAW',insertDataOption:'INSERT_ROWS'},'append')
    expect(url).toContain('/values/%27Review%20Logs%27!A1%3AH10000:append?')
    expect(url).not.toContain('%3Aappend')
    expect(new URL(url).searchParams.get('valueInputOption')).toBe('RAW')
  })
  it('keeps read and update routes free of an action suffix',()=>{
    expect(valuesUrl(id,'Vocabulary!A1:Q1000',{majorDimension:'ROWS'})).toContain('/values/Vocabulary!A1%3AQ1000?majorDimension=ROWS')
    expect(valuesUrl(id,"'Review Progress'!A2:H103",{valueInputOption:'RAW'})).not.toContain(':append')
  })
  it('rejects a pasted spreadsheet URL in place of the ID',()=>{
    expect(()=>valuesUrl('https://docs.google.com/spreadsheets/d/example/edit','A1')).toThrow('試算表 ID')
  })
})

describe('Google Sheets errors',()=>{
  it('shows a short actionable message for an HTML 400 page',async()=>{
    const response=new Response('<!doctype html><html><body>private page</body></html>',{status:400,headers:{'content-type':'text/html; charset=utf-8'}})
    const message=await googleErrorMessage(response)
    expect(message).toContain('API 路徑無效')
    expect(message).not.toContain('<html>')
  })
  it('extracts the actual message from a JSON API error',async()=>{
    const response=new Response(JSON.stringify({error:{message:'The caller does not have permission'}}),{status:403,headers:{'content-type':'application/json'}})
    expect(await googleErrorMessage(response)).toBe('The caller does not have permission')
  })
})
