import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {fresh,act} from '../public/lesson.mjs'
import {newPractice,recordScore} from '../public/echo.mjs'
import {makeServer} from '../server.mjs'

test('device pairing, revisions, privacy and independent readers', async t=>{
 const server=makeServer()
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 t.after(()=>server.close())
 const root='http://127.0.0.1:'+server.address().port
 async function api(endpoint,body={},token='',expected=200){
   const res=await fetch(root+'/api/'+endpoint,{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body)})
   assert.equal(res.status,expected,endpoint)
   return res.json()
 }
 assert.equal((await fetch(root+'/')).status,200)
 for(const privatePath of ['/data/family.sqlite','/server.mjs','/.env','/需求梳理.md'])assert.equal((await fetch(root+privatePath)).status,404)
 const p={...fresh('cake'),stage:'talk',page:3}
 act('cake',p,'ice cream')
 await api('read',{},'',401)
 const a=await api('pair',{initial:{cake:p}})
 const b=await api('join',{code:a.code})
 assert.notEqual(a.token,b.token)
 await api('join',{code:a.code},'',404)
 assert.deepEqual(b.records.cake.value,p)
 const train={...fresh('train'),page:4}
 train.echo=newPractice(10)
 train.echo.index=6
 recordScore(train.echo,'voice',80)
 recordScore(train.echo,'input',100)
 const write=(key,value,revision,token,expected)=>api('save',{key,value,revision},token,expected)
 await write('train',train,0,b.token)
 const space={...fresh('space'),page:5,stage:'talk'}
 act('space',space,'a ring')
 space.echo=newPractice(10)
 space.echo.index=9
 recordScore(space.echo,'voice',100)
 await write('space',space,0,a.token)
 act('cake',p,'two')
 await write('cake',p,1,a.token)
 const other=await api('read',{},b.token)
 assert.deepEqual(other.records.space.value,space)
 assert.equal(other.records.space.value.turn,'gas')
 assert.equal(other.records.space.value.scores.voice.glow,50)
 await write('space',train,1,b.token,400)
 assert.deepEqual(other.records.cake.value,p)
 assert.deepEqual(other.records.cake.value.scores,{voice:{order:100,ice:100},input:{}})
 await write('cake',{...p,scores:{...p.scores,answer:'private'}},2,a.token,400)
 assert.equal(other.records.train.value.page,4)
 assert.deepEqual(other.records.train.value.echo,train.echo)
 await write('train',{...train,echo:{...train.echo,transcript:'private'}},1,a.token,400)
 const conflict=await write('cake',fresh('cake'),1,b.token,409)
 assert.equal(conflict.current.revision,2);assert.equal(conflict.current.value.food,'ice')
 await write('cake',{...p,transcript:'private'},2,b.token,400)
 const c=await api('pair')
 assert.deepEqual(c.records,{})
 const d=await api('pair',{},a.token)
 const e=await api('pair',{},a.token)
 await api('join',{code:d.code},'',404)
 assert.ok((await api('join',{code:e.code})).token)
 await api('leave',{},a.token);await api('read',{},a.token,401)
 assert.equal((await api('read',{},b.token)).records.cake.revision,2)
})
test('Mac voice and home addresses use one server and close together',async t=>{
 const server=makeServer()
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 t.after(()=>server.close())
 const local=server.listenOnMac(0)
 await once(local,'listening')
 const homeUrl='http://127.0.0.1:'+server.address().port
 const voiceUrl='http://127.0.0.1:'+local.address().port
 const page=await (await fetch(homeUrl+'/')).text()
 assert.ok(page.includes('name="mac-voice" content="'+local.address().port+'"'))
 assert.ok(!(await (await fetch(voiceUrl+'/')).text()).includes('mac-voice'))
 const p=fresh('train')
 p.echo=newPractice(10);p.echo.index=8;recordScore(p.echo,'voice',80)
 const call=async(url,body)=>await (await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})).json()
 const family=await call(homeUrl+'/api/pair',{initial:{train:p}})
 const copy=await call(voiceUrl+'/api/join',{code:family.code})
 assert.deepEqual(copy.records.train.value,p)
})
