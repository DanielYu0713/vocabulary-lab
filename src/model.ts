export const HEADERS = ['Vocabulary ID','Vocabulary','Normalized Key','Base Form','Aliases','Part of Speech','Chinese Meaning','Examples (EN / ZH)','TOEIC Priority','Context','Collocations','Word Family','Notes','Source Article','Source Date Heading','Source URL','Raw Note'] as const
export type Word = { id:string; term:string; key:string; base:string; aliases:string; pos:string; meaning:string; examples:string; priority:string; context:string; collocations:string; family:string; notes:string; article:string; dateHeading:string; sourceUrl:string; rawNote:string; favorite?:boolean; createdAt?:string; updatedAt?:string }
export type Rating = 'Again'|'Hard'|'Good'|'Easy'
export type Mode = 'flashcard'|'quiz'
export type ReviewEvent = { eventId:string; wordId:string; at:string; mode:Mode; rating:Rating; correct:boolean; deviceId:string; algorithm:'srs-v1'|'fsrs-v1'; quizType?:string; questionId?:string; responseTimeMs?:number; selectedAnswer?:string; correctAnswer?:string; sessionId?:string }
export type Progress = { wordId:string; status:'New'|'Learning'|'Familiar'; reviewCount:number; correctCount:number; incorrectCount:number; lastReviewed?:string; nextReview?:string; intervalDays:number }
export const emptyProgress = (wordId:string):Progress => ({wordId,status:'New',reviewCount:0,correctCount:0,incorrectCount:0,intervalDays:0})
export function fromRow(row:(string|null|undefined)[]):Word { const c=(i:number)=>String(row[i]??''); return {id:c(0),term:c(1),key:c(2),base:c(3),aliases:c(4),pos:c(5),meaning:c(6),examples:c(7),priority:c(8),context:c(9),collocations:c(10),family:c(11),notes:c(12),article:c(13),dateHeading:c(14),sourceUrl:c(15),rawNote:c(16),createdAt:c(17)||undefined,updatedAt:c(18)||undefined} }
export const toRow=(w:Word)=>[w.id,w.term,w.key,w.base,w.aliases,w.pos,w.meaning,w.examples,w.priority,w.context,w.collocations,w.family,w.notes,w.article,w.dateHeading,w.sourceUrl,w.rawNote]
export const TAIPEI='Asia/Taipei'
export const dayKey=(date:string|Date)=>new Intl.DateTimeFormat('en-CA',{timeZone:TAIPEI,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(date))
