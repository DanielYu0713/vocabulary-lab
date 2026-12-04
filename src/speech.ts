export type SpeechResult='completed'|'cancelled'|'unavailable'|'error'|'timeout'
let cancelActive:(()=>void)|null=null

const engine=()=>typeof window!=='undefined'&&'speechSynthesis' in window&&typeof SpeechSynthesisUtterance!=='undefined'?window.speechSynthesis:null
const englishVoices=(synthesis:SpeechSynthesis)=>{try{return synthesis.getVoices().filter(voice=>voice.lang.toLowerCase().startsWith('en'))}catch{return []}}
const safelyCancel=(synthesis:SpeechSynthesis)=>{try{synthesis.cancel()}catch{/* A failed engine must not block the quiz. */}}

export function canSpeakEnglish(){const synthesis=engine();return Boolean(synthesis&&(navigator.onLine||englishVoices(synthesis).length))}

export function stopSpeech(){const cancel=cancelActive;cancelActive=null;cancel?.();const synthesis=engine();if(synthesis)safelyCancel(synthesis)}

export function playEnglish(text:string,onStart?:()=>void):Promise<SpeechResult>{
  stopSpeech()
  const synthesis=engine()
  if(!synthesis||!text.trim())return Promise.resolve('unavailable')
  const voices=englishVoices(synthesis)
  if(!navigator.onLine&&!voices.length)return Promise.resolve('unavailable')
  return new Promise(resolve=>{
    let finished=false,started=false
    let startTimer:ReturnType<typeof setTimeout>|undefined,endTimer:ReturnType<typeof setTimeout>|undefined
    const finish=(result:SpeechResult)=>{if(finished)return;finished=true;clearTimeout(startTimer);clearTimeout(endTimer);if(cancelActive===cancel)cancelActive=null;resolve(result)}
    const cancel=()=>finish('cancelled')
    cancelActive=cancel
    try{
      const utterance=new SpeechSynthesisUtterance(text)
      utterance.lang='en-US'
      utterance.rate=.92
      utterance.voice=voices.find(voice=>voice.localService)||voices[0]||null
      utterance.onstart=()=>{if(finished)return;started=true;clearTimeout(startTimer);onStart?.()}
      utterance.onend=()=>finish('completed')
      utterance.onerror=()=>finish('error')
      startTimer=setTimeout(()=>{if(!started){safelyCancel(synthesis);finish('timeout')}},3500)
      endTimer=setTimeout(()=>{safelyCancel(synthesis);finish('timeout')},12000)
      synthesis.speak(utterance)
    }catch{finish('error')}
  })
}

export function speak(text:string){void playEnglish(text)}
