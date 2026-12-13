import test from 'node:test'
import assert from 'node:assert/strict'
import {voiceRoute,scoreMessage,isFamilyOrigin,launchPractice,connectToFamily} from '../public/voice-link.mjs'

test('only known sentence numbers may be opened',()=>{
  assert.deepEqual(voiceRoute('#echo/train/9'),{key:'train',index:8})
  assert.deepEqual(voiceRoute('#echo/cake/7'),{key:'cake',index:6})
  assert.deepEqual(voiceRoute('#echo/space/10'),{key:'space',index:9})
  assert.equal(voiceRoute('#echo/space/11'),null)
  assert.equal(voiceRoute('#echo/constructor/1'),null)
  for(const s of ['#echo/train/0','#echo/cake/8','#echo/train/11','#echo/__proto__/1','#echo/train/8?text=secret'])assert.equal(voiceRoute(s),null)
})
test('accept only an expected book, numeric score and a private family origin',()=>{
  const data={type:'sprout-grade',key:'cake',index:4,source:'voice',score:0}
  assert.ok(scoreMessage(data,'cake'))
  for(const change of [{score:-1},{score:101},{source:'stats'},{index:7},{score:0.5},{key:'train'}]){
    assert.equal(scoreMessage({...data,...change},'cake'),false)
  }
  for(const origin of ['http://127.0.0.1:4317','http://192.168.1.22:4317','http://172.31.25.2'])assert.ok(isFamilyOrigin(origin))
  for(const origin of ['null','file:','http://example.com','https://192.168.1.1.evil.example','http://10.example.org','http://8.8.8.8'])assert.ok(!isFamilyOrigin(origin))
})
test('return only fresh grades to the exact tab that opened the voice page',()=>{
  const handlers=new Set(),messages=[]
  const parentOrigin='http://192.168.1.22:4317',childOrigin='http://127.0.0.1:4317'
  const deliver=event=>[...handlers].forEach(fn=>fn(event))
  const child={postMessage(data,origin){
    assert.equal(origin,childOrigin);deliver({source:parent,origin:parentOrigin,data})
  }}
  const parent={postMessage(data,origin){
    if(data.type==='sprout-grade')assert.equal(origin,parentOrigin)
    deliver({source:child,origin:childOrigin,data})
  }}
  globalThis.window={open(url){assert.equal(url,childOrigin+'/#echo/train/9');return child},
    opener:parent,addEventListener(_,fn){handlers.add(fn)},removeEventListener(_,fn){handlers.delete(fn)}}
  const close=launchPractice(childOrigin,'train',8,d=>messages.push(d))
  let send
  connectToFamily(fn=>{send=fn})
  const data={key:'train',index:8,score:100,type:'sprout-grade',source:'voice'}
  deliver({source:{},origin:childOrigin,data})
  deliver({source:child,origin:'https://example.org',data})
  send('train',8,'voice',80)
  close()
  send('train',8,'voice',100)
  assert.deepEqual(messages,[{index:8,source:'voice',score:80}])
  delete globalThis.window
})
