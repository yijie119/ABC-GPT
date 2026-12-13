import {books} from './lesson.mjs'
import {prompts} from './echo.mjs'
import {valid} from './progress.mjs'

// This route contains only a book identifier and a 1-based sentence number.
// Never include connection credentials, transcripts or previous scores.
export function voiceRoute(hash){
  const match=/^#echo\/([a-z]+)\/([1-9]\d?)$/.exec(hash)
  if(!match||!Object.hasOwn(books,match[1]))return null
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

// A temporary voice tab handles the active conversation. The original tab is
// the only one writing progress. No answer text or device tokens are passed.
function talkState(key,value){
  return valid(key,value)&&!value.echo&&value.previous===null&&['talk','tell','done'].includes(value.stage)
}
export function launchTalk(base,key,p,receive){
  if(!valid(key,p)||!['talk','tell'].includes(p.stage)||p.echo?.index!=null)return null
  const url=new URL(base)
  url.hash='answer/'+key
  const tab=window.open(url.href,'_blank')
  if(!tab)return null
  const snapshot={...p,previous:null}
  delete snapshot.echo
  let linked=false
  function onMessage(event){
    if(event.source!==tab||event.origin!==url.origin)return
    const data=event.data
    if(data?.type==='talk-ready'&&!linked){
      linked=true
      tab.postMessage({type:'talk-start',key,value:snapshot},url.origin)
    }else if(linked&&data?.type==='talk-update'&&data.key===key&&talkState(key,data.value)){
      const value={...data.value,previous:p.previous}
      if(p.echo)value.echo=p.echo
      receive(value)
    }
  }
  window.addEventListener('message',onMessage)
  return ()=>window.removeEventListener('message',onMessage)
}
export function connectTalk(key,start){
  const parent=window.opener
  if(!parent)return
  function handshake(event){
    const data=event.data
    if(event.source!==parent||!isFamilyOrigin(event.origin)||data?.type!=='talk-start'||
       data.key!==key||!talkState(key,data.value))return
    window.removeEventListener('message',handshake)
    start(data.value,value=>{
      if(parent.closed||!talkState(key,value))return false
      parent.postMessage({type:'talk-update',key,value},event.origin)
      return true
    })
  }
  window.addEventListener('message',handshake)
  parent.postMessage({type:'talk-ready'},'*')
}
