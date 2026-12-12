import test from 'node:test'
import assert from 'node:assert/strict'
import {act,fresh,again,question} from '../public/lesson.mjs'
import {valid} from '../public/progress.mjs'
import {launchTalk,connectTalk} from '../public/voice-link.mjs'
import {newPractice} from '../public/echo.mjs'

const start=(key,clerk=false)=>({...fresh(key,clerk),stage:'talk'})
const grade=(k,p,text,via='voice')=>{
  const original=question(k,p).en
  const result=act(k,p,text,via)
  assert.ok(valid(k,p))
  if(result.grade)assert.equal(result.grade.question,original)
  return result.grade?.score
}
test('a clue earns partial credit, then a natural answer to the follow-up earns full credit',()=>{
  const p=start('train')
  assert.equal(grade('train',p,'The train is red.'),50)
  assert.equal(p.turn,'color')
  assert.equal(grade('train',p,'The wrong one'),0)
  assert.equal(grade('train',p,'He does not need the blue train.'),0)
  assert.equal(grade('train',p,'It is the blue one.'),100)
  assert.deepEqual(p.scores.voice,{why:50,color:100})
  assert.equal(p.stage,'tell')
  assert.equal(grade('train',p,'A red train comes, Kai waits, then he gets on the blue train.'),100)
  assert.equal(p.stage,'done')
  assert.equal(p.stats.told,3)
  assert.ok(!again('train',p).scores)
})
test('story meaning works with different wording and rejects contradictory details',()=>{
  for(const s of ['He wants the blue train.','It is not his train.','The wrong train came.','His train is late.'])
    assert.equal(grade('train',start('train'),s),100,s)
  assert.equal(grade('train',start('train'),'He needs a red train'),0)
  const p={...start('train'),stage:'tell'}
  assert.equal(grade('train',p,'He is sitting on a bench.'),50)
  assert.equal(p.frame,0)
  assert.equal(grade('train',p,'A red train comes.'),100)
  assert.equal(p.frame,2)
  assert.equal(grade('train',p,'He gets on the train.'),100)
  assert.equal(p.stage,'done')
})
test('short answers, serving and customer roles receive content scores',()=>{
  const p=start('cake')
  assert.equal(grade('cake',p,'Ice cream!'),100)
  assert.equal(grade('cake',p,'two'),100)
  assert.equal(grade('cake',p,'Thanks','typed'),100)
  assert.deepEqual(p.scores,{voice:{order:100,ice:100},input:{thanks:100}})
  assert.equal(grade('cake',p,'ice cream'),100)
  assert.equal(grade('cake',p,'two scoops'),100)
  const clerk=again('cake',p,true)
  clerk.stage='talk'
  assert.equal(grade('cake',clerk,'Cake!'),0)
  assert.equal(grade('cake',clerk,'Here you go!'),100)
  assert.equal(grade('cake',clerk,'You are welcome'),100)
  assert.deepEqual(clerk.scores.voice,{serve:100,welcome:100})
})
test('help, silence, tapping, skipping and self-reported repetition are not scored',()=>{
  for(const [text,via] of [['','voice'],['...','voice'],['我没听到','voice'],['I do not know','voice'],['Please say again','typed'],['Cake','tap'],['','skip']]){
    const p=start('cake')
    assert.equal(grade('cake',p,text,via),undefined)
    assert.equal(p.scores,undefined)
  }
  const p={...start('cake'),stage:'tell'}
  assert.equal(grade('cake',p,'','repeat'),undefined)
})
test('score validation accepts legacy progress and rejects arbitrary fields and stored transcripts',()=>{
  const p=start('train')
  p.echo=newPractice(10)
  assert.ok(valid('train',p))
  assert.equal(grade('train',p,'He really wants the blue train, Jessica!'),100)
  assert.ok(!JSON.stringify(p).includes('Jessica'))
  assert.ok(valid('train',p))
  for(const voice of [{why:-1},{why:123},{why:0.5},{order:100},{frame3:100},{why:'blue'},{answer:100},[]])
    assert.equal(valid('train',{...p,scores:{voice,input:{}}}),false)
  assert.equal(valid('train',{...p,scores:{...p.scores,text:'He really wants the blue train'}}),false)
})
test('linked talk tab retains the question, returns only valid progress and leaves echo scores alone',()=>{
  const handlers=new Set(),received=[]
  const origin='http://192.168.1.11:4317',host='http://127.0.0.1:4317'
  const deliver=e=>[...handlers].forEach(h=>h(e))
  const child={postMessage(data,target){
    assert.equal(target,host);deliver({source:parent,origin,data})
  }}
  const parent={postMessage(data,target){
    if(data.type==='talk-update')assert.equal(target,origin)
    deliver({source:child,origin:host,data})
  }}
  globalThis.window={open(url){assert.equal(url,host+'/#answer/train');return child},
    opener:parent,addEventListener(_,fn){handlers.add(fn)},removeEventListener(_,fn){handlers.delete(fn)}}
  const p=start('train')
  p.echo=newPractice(10)
  p.echo.voice[1]=80
  grade('train',p,'red')
  const close=launchTalk(host,'train',p,value=>received.push(value))
  connectTalk('train',(value,send)=>{
    assert.equal(value.turn,'color')
    assert.ok(!value.echo)
    const updated=structuredClone(value)
    grade('train',updated,'the blue one')
    assert.equal(send({...updated,transcript:'private'}),false)
    assert.ok(send(updated))
    close()
    send(updated)
  })
  assert.equal(received.length,1)
  assert.equal(received[0].scores.voice.color,100)
  assert.equal(received[0].stage,'tell')
  assert.equal(received[0].echo.voice[1],80)
  delete globalThis.window
})
