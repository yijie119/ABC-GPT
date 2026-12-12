import test from 'node:test'
import assert from 'node:assert/strict'

// Exercise Safari's prefixed API shape without opening a microphone or sending audio.
let latest
class MockRecognition {
  constructor(){latest=this}
  start(){}
  abort(){this.onend?.()}
  stop(){this.onend?.()}
}
let spoken
globalThis.SpeechSynthesisUtterance=class{constructor(text){this.text=text}}
globalThis.window={webkitSpeechRecognition:MockRecognition,SpeechSynthesisUtterance,
 speechSynthesis:{getVoices:()=>[],cancel(){spoken?.onerror?.()},speak(item){spoken=item}}}
const audio=await import('../public/speech.mjs')
test('one final utterance yields one answer, even if end is fired twice',()=>{
 const log=[]
 audio.listen(t=>log.push(t),e=>log.push(e))
 assert.equal(latest.lang,'en-US')
 latest.onresult({results:[[{transcript:'The blue train'}]]})
 latest.onend()
 assert.deepEqual(log,['The blue train'])
})
test('silence, permission failure, and page changes are separate events',()=>{
 const log=[]
 const start=()=>audio.listen(t=>log.push(t),e=>log.push(e))
 start();latest.onend()
 start();latest.onerror({error:'not-allowed'})
 start();audio.stop();latest.onresult({results:[[{transcript:'late'}]]})
 assert.deepEqual(log,['no-speech','not-allowed'])
})
test('cancelled narration does not auto-advance the following page',()=>{
 const log=[]
 audio.speak('Kai waits.',{done:()=>log.push('first'),fail:()=>log.push('failed')})
 const prev=spoken
 audio.speak('Here comes the train!',{slow:true,done:()=>log.push('second')})
 prev.onend();spoken.onend()
 assert.deepEqual(log,['second'])
 assert.ok(spoken.rate<prev.rate)
 audio.speak('你好',{zh:true})
 assert.equal(spoken.lang,'zh-CN')
 audio.stop()
})
test('practice waits for the microphone, skips interim text and ignores cancelled events',()=>{
 const log=[]
 const start=()=>audio.listen(t=>log.push(t),e=>log.push(e),()=>log.push('ready'))
 start()
 const cancelled=latest
 start()
 cancelled.onstart()
 latest.onstart()
 const interim=[{transcript:'He needs'}]
 interim.isFinal=false
 latest.onresult({results:[interim]})
 latest.onresult({results:[[{transcript:'He needs'}],[{transcript:'the blue train.'}]]})
 latest.onerror({error:'aborted'})
 assert.deepEqual(log,['ready','He needs the blue train.'])
})
test('empty speech and nomatch events never send an answer',()=>{
 const log=[]
 const start=()=>audio.listen(()=>assert.fail('unexpected answer'),e=>log.push(e))
 start();latest.onnomatch()
 start();latest.onresult({results:[]})
 start();latest.onresult({results:[[{transcript:'   '}]]})
 start();audio.endListening()
 assert.deepEqual(log,Array(4).fill('no-speech'))
})
test('practice may finish with just an interim transcript, but never grades cancelled or failed speech',()=>{
 const log=[]
 const partial=[{transcript:'Look out the window'}]
 partial.isFinal=false
 const start=()=>{
   audio.listen(t=>log.push(t),e=>log.push(e),()=>log.push('ready'),t=>log.push('preview '+t))
   assert.equal(latest.interimResults,true)
   latest.onaudiostart();latest.onstart()
   latest.onresult({results:[partial]})
 }
 start();audio.endListening()
 assert.deepEqual(log,['ready','preview Look out the window','Look out the window'])
 log.length=0
 start();latest.onerror({error:'not-allowed'})
 assert.deepEqual(log,['ready','preview Look out the window','not-allowed'])
 log.length=0
 start();audio.stop();latest.onresult({results:[partial]});latest.onend()
 assert.deepEqual(log,['ready','preview Look out the window'])
 log.length=0
 start();latest.onresult({results:[[{transcript:'Look out the window, Kai!'}]]});latest.onend()
 assert.deepEqual(log,['ready','preview Look out the window','Look out the window, Kai!'])
})
