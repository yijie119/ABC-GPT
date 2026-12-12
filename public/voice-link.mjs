import {books} from './lesson.mjs'
import {prompts} from './echo.mjs'

// This route contains only a book identifier and a 1-based sentence number.
// Never include connection credentials, transcripts or previous scores.
export function voiceRoute(hash){
  const match=/^#echo\/(train|cake)\/([1-9]\d?)$/.exec(hash)
  if(!match)return null
  const key=match[1],index=Number(match[2])-1
  return index<prompts(books[key]).length?{key,index}:null
}
export function scoreMessage(data,book){
  return data?.type==='sprout-grade'&&data.key===book&&Object.hasOwn(books,book)
    &&Number.isInteger(data.index)&&data.index>=0&&data.index<prompts(books[book]).length
    &&['input','voice'].includes(data.source)&&Number.isInteger(data.score)&&data.score>=0&&data.score<=100
}
export function isFamilyOrigin(origin){
  try{
    const url=new URL(origin)
    return url.origin===origin&&url.protocol==='http:'&&/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|127\.)/.test(url.hostname)
      &&/^\d+\.\d+\.\d+\.\d+$/.test(url.hostname)
  }catch{return false}
}

// Only accept messages from a tab we opened and the exact origin we chose.
// The reply only carries this attempt's numeric score and sentence number.
export function launchPractice(base,key,index,receive){
  const url=new URL(base)
  url.hash='echo/'+key+'/'+(index+1)
  const tab=window.open(url.href,'_blank')
  if(!tab)return null
  function onMessage(event){
    if(event.source!==tab||event.origin!==url.origin)return
    if(event.data?.type==='sprout-ready'){
      tab.postMessage({type:'sprout-connect'},url.origin)
    }else if(scoreMessage(event.data,key)){
      const {source,index,score}=event.data
      receive({source,index,score})
    }
  }
  window.addEventListener('message',onMessage)
  return ()=>window.removeEventListener('message',onMessage)
}
export function connectToFamily(onConnect){
  const parent=window.opener
  if(!parent)return
  function handshake(event){
    if(event.source!==parent||!isFamilyOrigin(event.origin)||event.data?.type!=='sprout-connect')return
    window.removeEventListener('message',handshake)
    onConnect((key,index,source,score)=>{
      if(!parent.closed)parent.postMessage({type:'sprout-grade',key,index,source,score},event.origin)
    })
  }
  window.addEventListener('message',handshake)
  parent.postMessage({type:'sprout-ready'},'*')
}
