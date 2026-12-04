import type {Word} from './model'
import {normalize} from './match'
import {collocationItems,exampleBlocks,meaningGroups} from './word-notes'

export type QuestionType='en-zh'|'zh-en'|'spelling'|'listening'|'dictation'|'blank'|'collocation'|'pos'|'family'
export type Question={id:string;word:Word;type:QuestionType;prompt:string;options:string[];answer:string;accepted:string[];example:string;translation:string;audioText?:string}
export const questionLabels:Record<QuestionType,string>={'en-zh':'英文選中文','zh-en':'中文選英文',spelling:'中文提示拼寫',listening:'聽力辨識',dictation:'英文聽寫',blank:'例句填空',collocation:'常見搭配',pos:'詞性辨析',family:'衍生字辨析'}
export const ALL_QUESTION_TYPES=Object.keys(questionLabels) as QuestionType[]
export const OFFLINE_QUESTION_TYPES=ALL_QUESTION_TYPES.filter(type=>type!=='listening'&&type!=='dictation')
const shuffle=<T,>(items:T[])=>{const result=[...items];for(let i=result.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[result[i],result[j]]=[result[j],result[i]]}return result}
const labels=/^(?:詞性|中文意思|意思|例句|多益出現可能(?:性)?|多益優先記憶順序|名詞|動詞|形容詞|副詞|片語|介系詞|連接詞|冠詞|代名詞|助動詞|n\.?|v\.?|adj\.?|adv\.?)\s*[:：]?(?:\s*\([^)]*\))?$/iu
const invalidPrefix=/^(?:詞性|例句|多益出現可能(?:性)?|多益優先記憶順序|常見搭配|補充|衍生字|名詞|動詞|形容詞|副詞|片語|介系詞|連接詞|冠詞|代名詞|助動詞)\s*[:：]/u
const validMeanings=(value:string)=>meaningGroups(value).flatMap(group=>group.items).map(line=>line.replace(/^\d+[.、)]\s*/u,'').replace(/^(?:中文意思|意思)\s*[:：]\s*/u,'').trim()).filter(cleaned=>cleaned&&/[\u3400-\u9fff]/u.test(cleaned)&&!labels.test(cleaned)&&!invalidPrefix.test(cleaned))
export const validMeaning=(value:string)=>validMeanings(value)[0]||''
const idFor=(wordId:string,type:QuestionType,answer:string,source:string)=>{let hash=2166136261;for(const char of `${wordId}|${type}|${answer}|${source}`){hash^=char.charCodeAt(0);hash=Math.imul(hash,16777619)}return `q-${(hash>>>0).toString(36)}`}
const aliases=(word:Word)=>word.aliases.split(/[,;\n/]+/).map(s=>s.trim()).filter(s=>s&&/^[A-Za-z][A-Za-z ' -]*$/u.test(s))
const parsePair=(line:string)=>{const match=/^([^=＝：:]+)\s*[=＝：:]\s*(.+)$/u.exec(line);return match?{english:match[1].trim(),chinese:match[2].trim()}:null}
const firstExample=(word:Word)=>exampleBlocks(word.examples).find(block=>block.english)||{}
const baseQuestion=(word:Word,type:QuestionType,prompt:string,answer:string,options:string[]=[],accepted:string[]=[],source=word.examples):Question=>{const example=firstExample(word);return {id:idFor(word.id,type,answer,source),word,type,prompt,options,answer,accepted,example:example.english||'',translation:example.translation||''}}
const sameMeaning=(a:Word,b:Word)=>validMeanings(a.meaning).some(x=>validMeanings(b.meaning).some(y=>normalize(x)===normalize(y)))
const uniqueMeaning=(word:Word,words:Word[])=>{const meaning=validMeaning(word.meaning);return Boolean(meaning)&&words.filter(other=>validMeanings(other.meaning).some(value=>normalize(value)===normalize(meaning))).length===1}
const posCategory=(word:Word)=>{const found=['名詞','動詞','形容詞','副詞'].filter(label=>word.pos.includes(label));return found.length===1?found[0]:''}
const wordForms=(term:string)=>{if(!/^[A-Za-z]+$/u.test(term))return [term];const forms=new Set([term,term+'s',term+'es',term+'ed',term+'ing']);if(term.endsWith('e')){forms.add(term+'d');forms.add(term.slice(0,-1)+'ing')}if(term.endsWith('y')){forms.add(term.slice(0,-1)+'ies');forms.add(term.slice(0,-1)+'ied')}return [...forms].sort((a,b)=>b.length-a.length)}
export function blankFromExample(word:Word):Question|null{
  const forms=wordForms(word.term),escaped=forms.map(form=>form.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')
  if(!escaped)return null
  const pattern=new RegExp(`(^|[^A-Za-z])(${escaped})(?=$|[^A-Za-z])`,'giu')
  for(const block of exampleBlocks(word.examples)){
    if(!block.english)continue
    const matches=[...block.english.matchAll(pattern)]
    if(matches.length!==1)continue
    const surface=matches[0][2],prompt=block.english.replace(pattern,(_all,prefix:string)=>`${prefix}_____`)
    const result=baseQuestion(word,'blank',`還原筆記例句中的原詞形：${prompt}`,surface,[],[],block.english)
    result.example=block.english;result.translation=block.translation||''
    return result
  }
  return null
}
export const answerMatches=(question:Question,input:string)=>[question.answer,...question.accepted].some(answer=>normalize(answer)===normalize(input))

function variants(word:Word,words:Word[],types:ReadonlySet<QuestionType>):Question[]{
  const result:Question[]=[]
  const needsMeaning=types.has('en-zh')||types.has('zh-en')||types.has('spelling')
  const meaning=needsMeaning?validMeaning(word.meaning):''
  const needsChoices=types.has('en-zh')||types.has('zh-en')||types.has('listening')
  const candidates=needsChoices?words.filter(other=>other.id!==word.id&&normalize(other.term)!==normalize(word.term)&&validMeaning(other.meaning)&&!sameMeaning(word,other)):[]
  const byMeaning=types.has('en-zh')?shuffle(candidates).filter((item,index,array)=>array.findIndex(other=>normalize(validMeaning(other.meaning))===normalize(validMeaning(item.meaning)))===index).slice(0,3):[]
  const byTerm=types.has('zh-en')||types.has('listening')?shuffle(candidates).filter((item,index,array)=>array.findIndex(other=>normalize(other.term)===normalize(item.term))===index).slice(0,3):[]
  if(types.has('en-zh')&&meaning&&byMeaning.length===3)result.push(baseQuestion(word,'en-zh',word.term,meaning,shuffle([meaning,...byMeaning.map(item=>validMeaning(item.meaning))])))
  if((types.has('zh-en')||types.has('spelling'))&&meaning&&uniqueMeaning(word,words)){
    if(types.has('zh-en')&&byTerm.length===3)result.push(baseQuestion(word,'zh-en',meaning,word.term,shuffle([word.term,...byTerm.map(item=>item.term)])))
    if(types.has('spelling'))result.push(baseQuestion(word,'spelling',`請依中文提示拼寫英文：${meaning}`,word.term,[],aliases(word)))
  }
  if(types.has('listening')&&byTerm.length===3)result.push({...baseQuestion(word,'listening','聆聽發音，選出對應的英文單字',word.term,shuffle([word.term,...byTerm.map(item=>item.term)])),audioText:word.term})
  if(types.has('dictation'))result.push({...baseQuestion(word,'dictation','聆聽發音並寫出英文',word.term,[],aliases(word)),audioText:word.term})
  if(types.has('blank')){const blank=blankFromExample(word);if(blank)result.push(blank)}
  if(types.has('collocation')){
    const pairs=collocationItems(word.collocations).map(parsePair).filter((pair):pair is NonNullable<typeof pair>=>Boolean(pair)&&Boolean(pair?.english)&&Boolean(pair?.chinese))
    const otherPairs=words.filter(other=>other.id!==word.id).flatMap(other=>collocationItems(other.collocations).map(parsePair).filter((pair):pair is NonNullable<typeof pair>=>Boolean(pair)))
    for(const pair of pairs.slice(0,1)){
      if(pairs.filter(item=>normalize(item.chinese)===normalize(pair.chinese)).length!==1)continue
      const distractors=shuffle(otherPairs.filter(item=>normalize(item.english)!==normalize(pair.english)&&normalize(item.chinese)!==normalize(pair.chinese))).filter((item,index,array)=>array.findIndex(other=>normalize(other.english)===normalize(item.english))===index).slice(0,3)
      if(distractors.length===3)result.push(baseQuestion(word,'collocation',`「${pair.chinese}」的英文搭配是？`,pair.english,shuffle([pair.english,...distractors.map(item=>item.english)]),[],pair.english))
    }
  }
  if(types.has('pos')){const category=posCategory(word);if(category)result.push(baseQuestion(word,'pos',`依照筆記，${word.term} 的詞性是？`,category,shuffle(['名詞','動詞','形容詞','副詞'])))}
  if(types.has('family')){
    const family=word.family.split('\u000b').join('\n').split(/\r\n|[\r\n]/u).map(parsePair).filter((pair):pair is NonNullable<typeof pair>=>Boolean(pair)&&Boolean(pair?.chinese)&&/^[A-Za-z][A-Za-z ' -]*$/u.test(pair!.english))
    if(family.length&&family.filter(item=>normalize(item.chinese)===normalize(family[0].chinese)).length===1)result.push(baseQuestion(word,'family',`依照 ${word.term} 的衍生字筆記，請寫出「${family[0].chinese}」的英文`,family[0].english,[],[],family[0].english))
  }
  return result.filter(question=>!question.options.length||new Set(question.options.map(normalize)).size===4&&question.options.filter(value=>normalize(value)===normalize(question.answer)).length===1)
}

export function makeQuestions(words:Word[],limit=10,types:QuestionType[]=['en-zh','zh-en']):Question[]{
  const result:Question[]=[],used=new Set<string>(),requested=new Set(types)
  if(limit<=0||!requested.size)return result
  for(const word of shuffle(words)){
    const available=shuffle(variants(word,words,requested)).filter(question=>!used.has(`${question.type}:${normalize(question.prompt)}`))
    if(!available.length)continue
    const chosen=available[0];used.add(`${chosen.type}:${normalize(chosen.prompt)}`);result.push(chosen)
    if(result.length>=limit)break
  }
  return result
}
