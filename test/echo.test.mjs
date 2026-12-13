import test from 'node:test'
import assert from 'node:assert/strict'
import {books,again,fresh} from '../public/lesson.mjs'
import {prompts,newPractice,compareLine,coachingLine,recordScore,summary} from '../public/echo.mjs'
import {valid} from '../server.mjs'

test('every practice line maps to the picture and a tappable word per token',()=>{
  for(const [key,book] of Object.entries(books)){
    const lines=prompts(book)
    assert.equal(lines.length,{train:10,space:10,cake:7}[key])
    book.pages.forEach(([art,copy],i)=>{
      const page=lines.filter(l=>l.page===i)
      assert.equal(page.map(l=>l.text).join(' '),copy)
      for(const line of page){
        assert.equal(line.art,art)
        const match=compareLine(line.text,line.text)
        assert.equal(match.score,100)
        assert.deepEqual(match.matches,line.text.split(' ').map(()=>true))
      }
    })
  }
})
test('common speech spellings, punctuation, spacing and contractions',()=>{
  for(const [text,heard] of [
    ['I’m Momo.',"I'm Momo!"],['I’m Momo.','I am Mo Mo'],
    ['Kai waits.','Kye weights'],['I have ice cream.',' I HAVE  icecream'],
    ['Can you see the sea?','can you see the see'],
    ['Here comes the blue train!', 'hear comes the blew train'],
    ['Look at the black hole!', 'look at the black whole'],
    ['Light can’t get out.', 'light cannot get out']
  ])assert.equal(compareLine(text,heard).score,100,heard)
})
test('word order, missing endings, extra words and duplicates affect the feedback',()=>{
  const q='He has a blue ticket.'
  assert.deepEqual(compareLine(q,'He has a ticket'),{score:80,matches:[true,true,true,false,true],count:4})
  assert.equal(compareLine(q,'He has a red ticket').score,80)
  assert.equal(compareLine(q,'He has a a blue ticket').score,83)
  assert.equal(compareLine(q,'He has a ticket blue').score,80)
  assert.equal(compareLine(q,'He has a blue ticket. He has a blue ticket.').score,50)
  assert.deepEqual(compareLine('Kai loves trains.','Kai loves train').matches,[true,true,false])
  assert.equal(compareLine('Can you see the sea?','Can you see the').count,4)
  assert.equal(compareLine('Hello!', 'goodbye').score,0)
})
test('unintelligible or empty responses have no grade',()=>{
  for(const text of ['','  ', '……', '你好'])assert.equal(compareLine('Hello!',text),null)
})
test('spoken feedback uses only the original sentence and encourages retries',()=>{
  const line='He has a blue ticket.'
  const feedback=heard=>coachingLine(line,compareLine(line,heard))
  assert.equal(feedback('He has a green ticket'),'Listen. blue.')
  assert.equal(feedback(line),'Great reading!')
  assert.equal(feedback(line+' '+line),'Listen. '+line)
})
test('keep only best scores for each source, independently from answer stats and across rounds',()=>{
  const p=fresh('train')
  assert.ok(valid('train',p))
  const data=p.echo=newPractice(10)
  assert.deepEqual(summary(data.voice),{count:0,average:null})
  data.index=2
  const result=compareLine('He needs the blue train.','He needs the green train')
  recordScore(data,'voice',result.score)
  recordScore(data,'input',100)
  recordScore(data,'voice',60)
  data.index=4
  recordScore(data,'voice',0)
  assert.deepEqual(summary(data.input),{count:1,average:100})
  assert.deepEqual(summary(data.voice),{count:2,average:40})
  assert.equal(data.voice[2],80)
  assert.equal(p.stats.solo,0)
  assert.ok(!JSON.stringify(p).includes('green'))
  const next=again('train',p)
  assert.equal(next.echo.index,null)
  assert.deepEqual(next.echo.voice,data.voice)
  assert.ok(valid('train',next))
})
test('legacy progress works and practice fields reject arbitrary data',()=>{
  const p=fresh('cake')
  assert.equal(valid('cake',p),true)
  const data=newPractice(7)
  assert.equal(valid('cake',{...p,echo:data}),true)
  for(const invalid of [{index:-1},{index:7},{index:2.2},{voice:Array(7).fill(101)},
    {voice:Array(7).fill('text')},{voice:Array(7).fill(-1)},{input:[77]},
    {input:Array(7).fill({answer:'Hello'})},{transcript:'test'},{audio:'recording'}]){
    assert.equal(valid('cake',{...p,echo:{...data,...invalid}}),false)
  }
})
