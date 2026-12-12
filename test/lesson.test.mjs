import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fresh,act,question,frames,again,books} from '../public/lesson.mjs'
import {valid} from '../server.mjs'
const start=(key,clerk=false)=>({...fresh(key,clerk),stage:'talk'})
function answer(key,p,s,via='voice'){
 const r=act(key,p,s,via)
 assert.equal(valid(key,p),true,JSON.stringify(p))
 return r
}
function art(name){
 const data=readFileSync(new URL('../public/art/'+name+'.webp',import.meta.url))
 assert.equal(data.toString('ascii',8,12),'WEBP')
}
test('all page images and backgrounds are packaged',()=>{
 for(const b of Object.values(books))for(const [name] of b.pages)art(name)
 for(const name of ['meadow','cake6','cakeChoices','iceChoices'])art(name)
})
for(const [request,amount,result] of [
 ['Some ice cream, please','two','ice2'],['Ice cream','one scoop','ice1'],['Cake','Little','portion1'],
 ['Cake','Big','portion2'],['A large piece of cake',null,'portion2'],['Two scoops of ice cream please',null,'ice2']
]){
 test('order and retelling agree: '+request+' '+amount,()=>{
  const p=start('cake')
  const tell=text=>answer('cake',p,text)
  tell(request)
  if(amount){assert.equal(question('cake',p).art,result.startsWith('ice')?'iceChoices':'cakeChoices');tell(amount)}
  assert.equal(question('cake',p).art,result);art(result)
  tell('Thank you!')
  assert.equal(p.stage,'tell')
  assert.equal(frames('cake',p)[1][0],result)
  tell(question('cake',p).model)
  tell(question('cake',p).model)
  assert.equal(p.stage,'done');assert.equal(p.stats.told,2)
 })
}
test('a wrong dessert does not end the role-play',()=>{
 const p=start('cake',true)
 answer('cake',p,'cake','tap');assert.equal(p.turn,'serve')
 answer('cake',p,'Here you go!');assert.equal(p.turn,'welcome')
 answer('cake',p,"You're welcome");assert.equal(p.stage,'tell')
 answer('cake',p,'Ice cream');answer('cake',p,'Here you are!')
 assert.equal(p.stage,'done');assert.equal(p.stats.help,1)
})
test('answers in different words, ask only about missing information',()=>{
 const p=start('train')
 answer('train',p,'The train is red.');assert.equal(p.turn,'color')
 answer('train',p,'Blue');assert.equal(p.stage,'tell')
 answer('train',p,'A red train came and he got on the blue train.')
 assert.equal(p.frame,1);assert.equal(p.stats.told,2)
 answer('train',p,'He sat on the bench.')
 assert.equal(p.stage,'done');assert.equal(p.stats.told,3)
 assert.equal(again('train',p).previous.told,3)
})
test('a full answer and retelling need no extra questions',()=>{
 for(const why of ['That is not his train.','He needs a blue train.','The wrong train came.']){
  const p=start('train');answer('train',p,why)
  assert.equal(p.stage,'tell')
  answer('train',p,'A red train comes. Kai waits. Then he gets on a blue train.')
  assert.equal(p.stage,'done');assert.equal(p.stats.solo,2)
 }
})
test('silence, rejected matches, skips, model and tap are distinct',()=>{
 const p=start('train')
 answer('train',p,'');assert.equal(p.stats.unheard,1);assert.equal(p.retry,0)
 answer('train',p,'Not the blue train');assert.equal(p.stage,'talk')
 answer('train',p,'orange');answer('train',p,'orange')
 assert.equal(p.hints,4);assert.equal(p.stats.solo,0)
 answer('train',p,'The blue train.','tap')
 assert.equal(p.stats.taps,1)
 for(let i=0;i<3;i++)answer('train',p,'','skip')
 assert.equal(p.stats.told,0);assert.equal(p.stage,'done')
})
test('unrecognized attempts never persist user input or arbitrary properties',()=>{
 const p=start('train')
 for(let i=0;i<8;i++)answer('train',p,'unrelated diary')
 assert.ok(!JSON.stringify(p).includes('diary'))
 for(const invalid of [{audio:'clip'},{page:6},{stats:{...p.stats,raw:'speech'}},{turn:'arbitrary'},{frame:-2}])assert.equal(valid('train',{...p,...invalid}),false)
})
test('reported repetition never gives independent or retold credit',()=>{
 const p=start('cake')
 answer('cake',p,'two scoops of ice cream')
 answer('cake',p,'thanks')
 const before=p.stats.solo
 for(let i=0;i<2;i++)answer('cake',p,'','repeat')
 assert.equal(p.stage,'done')
 assert.equal(p.stats.told,0)
 assert.equal(p.stats.solo,before)
 assert.equal(p.stats.repeated,2)
 assert.equal(p.stats.skip,0)
})
test('partial answer and subsequent confirmation count once with support',()=>{
 const p=start('train')
 answer('train',p,'Red')
 assert.equal(p.stats.solo,0)
 answer('train',p,'Blue')
 assert.equal(p.stats.help,1)
 assert.equal(p.stage,'tell')
})
