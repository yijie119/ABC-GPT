import {books,fresh,stages} from './lesson.mjs'
import {prompts,newPractice} from './echo.mjs'

const allowed=(arr,val)=>arr.includes(val)
export const validNum=(i,max=999999)=>Number.isSafeInteger(i)&&i>=0&&i<=max
const object=data=>!!data&&typeof data==='object'&&!Array.isArray(data)&&Object.getPrototypeOf(data)===Object.prototype
const exact=(data,template)=>object(data)&&Object.keys(template).length===Object.keys(data).length&&Object.keys(template).every(k=>Object.hasOwn(data,k))
const stats=obj=>{
  const required=fresh('train').stats
  return (exact(obj,required)||exact(obj,{...required,repeated:0}))&&Object.values(obj).every(v=>validNum(v))
}
function validPractice(key,data){
  const length=prompts(books[key]).length
  const scores=list=>Array.isArray(list)&&list.length===length&&list.every(n=>n===null||validNum(n,100))
  return exact(data,newPractice(length))&&(data.index===null||validNum(data.index,length-1))
    &&scores(data.voice)&&scores(data.input)
}
export function valid(key,p){
  if(typeof key!=='string'||!Object.hasOwn(books,key)||!object(p))return false
  const shape=fresh(key)
  const turns=key==='train'?['why','color']:p.clerk?['serve','welcome']:['order','ice','cake','thanks']
  if(Object.hasOwn(p,'scores')){
    shape.scores=null
    const items=[...turns,'frame0','frame1',...(key==='train'?['frame2']:[])]
    const validList=list=>object(list)&&Object.entries(list).every(([k,n])=>items.includes(k)&&[0,50,100].includes(n))
    if(!exact(p.scores,{voice:{},input:{}})||!validList(p.scores.voice)||!validList(p.scores.input))return false
  }
  if(Object.hasOwn(p,'echo')){
    shape.echo=null
    if(!validPractice(key,p.echo))return false
  }
  if(!exact(p,shape))return false
  return allowed(stages,p.stage)&&validNum(p.page,books[key].pages.length-1)
    &&validNum(p.covered,key==='train'?7:3)
    &&typeof p.clerk==='boolean'&&typeof p.flipped==='boolean'&&allowed(['cake','ice'],p.food)&&allowed([1,2],p.size)
    &&validNum(p.frame,key==='train'?2:1)&&validNum(p.hints,4)&&validNum(p.retry,2)&&validNum(p.rounds)
    &&allowed(turns,p.turn)
    &&stats(p.stats)&&(p.previous===null||stats(p.previous))
}
