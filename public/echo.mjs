// Only the current book's sentence index and best scores leave the practice view.
export function sentences(line){
  return line.match(/[^.!?]+[.!?]?/g).map(s=>s.trim()).filter(Boolean)
}
export function prompts(book){
  return book.pages.flatMap(([art,line,alt],page)=>
    sentences(line).map(text=>({art,text,alt,page})))
}

// Accept common spellings of the same sounds in the stories. Keep
// "train" distinct from "trains", for instance, so the ending is worth hearing.
const equivalents=new Map(Object.entries({
  kye:'kai',cai:'kai',ky:'kai',blew:'blue',hear:'here',sea:'see',weights:'waits',
  two:'to',too:'to','2':'to',u:'you',whole:'hole',cannot:'cant'
}))
function tokens(text){
  const normalized=text.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ')
    .replace(/\bi am\b/g,'im').replace(/\bmo mo\b/g,'momo')
    .replace(/\bicecream\b/g,'ice cream').replace(/\bblackhole\b/g,'black hole')
    .replace(/\bcan not\b/g,'cant').trim()
  return normalized?normalized.split(' ').map(w=>equivalents.get(w)||w):[]
}

// A longest common subsequence gives each word at most one match, in order.
// Using the longer length also accounts for extra words and repeated phrases.
export function compareLine(target,heard){
  const wanted=tokens(target),said=tokens(heard.slice(0,300))
  if(!wanted.length||!said.length)return null
  const n=wanted.length,m=said.length
  const grid=Array.from({length:n+1},()=>new Uint16Array(m+1))
  for(let i=n-1;i>=0;i--){
    for(let j=m-1;j>=0;j--){
      grid[i][j]=wanted[i]===said[j]?1+grid[i+1][j+1]:Math.max(grid[i+1][j],grid[i][j+1])
    }
  }
  const matches=Array(n).fill(false)
  for(let i=0,j=0;i<n&&j<m;){
    if(wanted[i]===said[j]){matches[i++]=true;j++}
    else if(grid[i+1][j]>grid[i][j+1])i++
    else j++
  }
  return {score:Math.round(100*grid[0][0]/Math.max(n,m)),matches,count:grid[0][0]}
}
// Only speak words from the book, never repeat the child's transcript.
export function coachingLine(target,match){
  if(match.score===100)return 'Great reading!'
  const first=match.matches.indexOf(false)
  return 'Listen. '+(first<0?target:target.split(' ')[first].replace(/[.,?!]/g,'')+'.')
}
export function newPractice(total){
  return {index:null,voice:Array(total).fill(null),input:Array(total).fill(null)}
}
export function recordScore(practice,source,score){
  const list=practice[source],i=practice.index
  list[i]=Math.max(list[i]??0,score)
}
export function summary(list){
  const scores=list.filter(n=>n!==null)
  const average=scores.length?Math.round(scores.reduce((a,b)=>a+b,0)/scores.length):null
  return {count:scores.length,average}
}
