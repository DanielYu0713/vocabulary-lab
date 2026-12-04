export const noteLines=(value:string)=>value.split('\u000b').join('\n').split(/\r\n|[\r\n]/).map(line=>line.trim()).filter(Boolean)

export type MeaningGroup={label?:string;items:string[]}
const posName='(?:及物動詞|不及物動詞|可數名詞|不可數名詞|名詞片語|動詞片語|形容詞片語|副詞片語|名詞|動詞|形容詞|副詞|片語|介系詞)'
const posHeading=new RegExp(`^(?:詞性(?:[／/]片語)?[：:]\\s*)?(${posName}(?:\\s*[（(][^）)]*[）)])?)(?:[：:]\\s*(.*))?$`,'u')
const stripNumber=(line:string)=>line.replace(/^\s*\d+[.)、．]\s*/u,'').trim()

export function meaningGroups(value:string,pos=''):MeaningGroup[]{
  const groups:MeaningGroup[]=[]
  const fallback=posHeading.exec(stripNumber(pos))?.[1]
  let current:MeaningGroup|null=null
  for(const raw of noteLines(value)){
    let line=stripNumber(raw)
    const meaningLabel=/^中文意思\s*[：:]\s*(.*)$/u.exec(line)
    if(meaningLabel){line=meaningLabel[1].trim();if(!line)continue}
    const heading=posHeading.exec(line)
    if(heading){current={label:heading[1],items:[]};groups.push(current);if(heading[2])current.items.push(heading[2].trim());continue}
    if(!current){current={label:fallback,items:[]};groups.push(current)}
    current.items.push(line)
  }
  return groups.filter(group=>group.items.length)
}

export const collocationItems=(value:string)=>noteLines(value).map(stripNumber).map(line=>line.replace(/^常見搭配\s*[：:]\s*/u,'').trim()).filter(Boolean)

export type ExampleBlock={english?:string;translation?:string}

export function highlightedParts(text:string,term:string):{text:string;match:boolean}[]{
  if(!term.trim())return [{text,match:false}]
  const escaped=term.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
  const pattern=new RegExp(`\\b(${escaped})\\b`,'giu')
  const pieces=text.split(pattern)
  return pieces.filter(Boolean).map(piece=>({text:piece,match:piece.toLocaleLowerCase()===term.toLocaleLowerCase()}))
}

export function exampleBlocks(value:string):ExampleBlock[]{
  const lines=noteLines(value)
  const blocks:ExampleBlock[]=[]
  for(let i=0;i<lines.length;i++){
    const line=lines[i]
    if(!/[\u3400-\u9fff]/u.test(line)&&i+1<lines.length&&/[\u3400-\u9fff]/u.test(lines[i+1])){
      blocks.push({english:line,translation:lines[++i]})
    }else if(/[\u3400-\u9fff]/u.test(line)){
      blocks.push({translation:line})
    }else{
      blocks.push({english:line})
    }
  }
  return blocks
}
