import {describe,expect,it} from 'vitest'
import {collocationItems,exampleBlocks,highlightedParts,meaningGroups,noteLines} from './word-notes'

describe('word note formatting',()=>{
  it('keeps every line across Google Docs newline forms',()=>{
    expect(noteLines('第一義\r第二義\n第三義\u000b第四義')).toEqual(['第一義','第二義','第三義','第四義'])
  })

  it('pairs English examples with their translations without losing unmatched lines',()=>{
    expect(exampleBlocks('First example.\r第一句翻譯。\nSecond example.\u000b第二句翻譯。\nUntranslated example.')).toEqual([
      {english:'First example.',translation:'第一句翻譯。'},
      {english:'Second example.',translation:'第二句翻譯。'},
      {english:'Untranslated example.'},
    ])
  })
  it('highlights a whole target word without changing other English text',()=>{
    expect(highlightedParts('Stakeholders hold a stake.', 'stake')).toEqual([{text:'Stakeholders hold a ',match:false},{text:'stake',match:true},{text:'.',match:false}])
  })
  it('groups multiple meanings beneath their own part of speech without dropping lines',()=>{
    expect(meaningGroups('1. 動詞\r暴跌、急劇下降\n跌倒、滾落\u000b2. 名詞\n暴跌、下跌\n跌倒')).toEqual([
      {label:'動詞',items:['暴跌、急劇下降','跌倒、滾落']},
      {label:'名詞',items:['暴跌、下跌','跌倒']},
    ])
    expect(meaningGroups('中文意思：\n便利設施\n附屬設施','名詞')).toEqual([{label:'名詞',items:['便利設施','附屬設施']}])
    expect(meaningGroups('動詞：取得\n名詞：所得')).toEqual([{label:'動詞',items:['取得']},{label:'名詞',items:['所得']}])
    expect(meaningGroups('1. 詞性/片語：動詞\n中文意思：取得')).toEqual([{label:'動詞',items:['取得']}])
  })
  it('renders collocations as individual items without repeated field labels',()=>{
    expect(collocationItems('常見搭配：\r1. take a tumble = 跌倒\u000b2. prices tumble = 價格下跌')).toEqual(['take a tumble = 跌倒','prices tumble = 價格下跌'])
  })
})
