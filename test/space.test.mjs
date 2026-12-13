import test from 'node:test'
import assert from 'node:assert/strict'
import {books,fresh,act,again,question} from '../public/lesson.mjs'
import {valid} from '../public/progress.mjs'

const start=(turn='glow')=>({...fresh('space'),stage:'talk',turn})
function answer(p,s,expected,source='voice'){
  const {grade}=act('space',p,s,source)
  assert.equal(grade?.score,expected,s)
  assert.ok(valid('space',p))
  assert.ok(!/车|甜点/.test(grade?.reason||''))
}

test('the black hole story follows all five model answers through to completion',()=>{
  const p=start()
  for(const art of ['space3','space4','space2','space5','space6']){
    const q=question('space',p)
    assert.equal(q.art,art)
    answer(p,q.model,100)
  }
  assert.equal(p.stats.told,3)
  assert.equal(p.stage,'done')
  assert.deepEqual(p.scores.voice,{glow:100,dark:100,frame0:100,frame1:100,frame2:100})
  assert.equal(again('space',p).turn,'glow')
  assert.equal(books.space.name,books.train.name)
})

test('the two science questions have independent clues and follow-ups',()=>{
  const p=start()
  answer(p,'A glowing ring.',50)
  assert.equal(p.turn,'gas')
  answer(p,'Ice',0)
  answer(p,'Very hot gas!',100,'typed')
  assert.equal(p.turn,'dark')
  answer(p,'The gravity is very strong.',50)
  assert.equal(p.turn,'escape')
  answer(p,'Yes, it can.',0)
  answer(p,'No.',100)
  assert.equal(p.stage,'tell')
  assert.deepEqual(p.scores,{voice:{glow:50,gas:0,dark:50,escape:100},input:{gas:100}})
  assert.equal(p.stats.help,2)
})

test('the dark center does not accept claims that light can escape',()=>{
  for(const s of ['Light cannot escape.','No light comes out.','The light is trapped.','Nothing can get out.','Even light can’t leave.','It doesn’t let light escape.'])
    answer(start('dark'),s,100)
  for(const s of ['Light can get out.','It lets light escape.','The light escapes.','Yes, it can.','Light can escape.','Light is not trapped.'])
    answer(start('dark'),s,0)
  for(const s of ['No gas','Cold gas','It is not hot gas','The black hole itself','Hot gas does not glow.'])
    answer(start(),s,0)
})

test('sharing a picture does not automatically count as taking it',()=>{
  const p={...start(),stage:'tell'}
  answer(p,'He shows the photo to his sister.',50)
  assert.equal(p.covered,4)
  answer(p,'A bright ring!',100)
  assert.equal(p.frame,1)
  answer(p,'He took a picture.',100)
  assert.equal(p.stage,'done')
  const all={...start(),stage:'tell'}
  answer(all,'Kai sees a black hole. He takes a photo and shows it to his little sister.',100)
  assert.equal(all.stage,'done')
  assert.equal(all.stats.told,3)
})

test('help, silence, and choice buttons are ungraded. Only story-specific progress is allowed',()=>{
  const p=start()
  answer(p,'I don’t know',undefined)
  answer(p,'',undefined)
  answer(p,'Hot gas.',undefined,'tap')
  assert.equal(p.turn,'dark')
  assert.equal(p.scores,undefined)
  for(const change of [{clerk:true},{frame:3},{turn:'color'},{covered:8},{scores:{voice:{why:100},input:{}}}]){
    assert.equal(valid('space',{...p,...change}),false)
  }
  assert.equal(valid('train',p),false)
  assert.equal(valid('cake',p),false)
})
