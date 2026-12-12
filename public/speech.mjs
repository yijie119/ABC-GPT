const synth=window.speechSynthesis
let ticket=0, recognition, timer, speech
export const canListen=!!(window.SpeechRecognition||window.webkitSpeechRecognition)
export function stop(){
  ++ticket
  clearTimeout(timer)
  if(recognition){const active=recognition;recognition=null;active.abort()}
  if(synth)synth.cancel()
  speech=null
}
export function speaking(){return !!speech}
export function speak(text,{slow=false,zh=false,done,fail}={}){
  stop()
  const t=ticket
  if(!synth||!window.SpeechSynthesisUtterance){fail?.();return}
  const s=speech=new SpeechSynthesisUtterance(text)
  const lang=zh?'zh-CN':'en-US'
  const voices=synth.getVoices().filter(v=>v.lang.replace('_','-').toLowerCase()===lang.toLowerCase())
  const voice=voices.find(v=>v.localService&&/samantha|tingting|meijia/i.test(v.name))||voices.find(v=>v.localService)||voices[0]
  if(voice)s.voice=voice
  s.lang=lang;s.rate=slow?0.62:zh?0.98:0.86;s.pitch=1.04
  function finish(cb){if(ticket===t&&speech===s){clearTimeout(timer);speech=null;cb?.()}}
  s.onend=()=>finish(done)
  s.onerror=()=>finish(fail)
  timer=setTimeout(()=>finish(fail),Math.max(9000,text.length*230))
  try{synth.speak(s)}catch{finish(fail)}
}
export function listen(onAnswer,onError){
  stop()
  const t=ticket
  try{
    const rec=recognition=new (window.SpeechRecognition||window.webkitSpeechRecognition)()
    rec.lang='en-US';rec.continuous=false;rec.interimResults=false
    const finish=(fn,val)=>{
      if(ticket!==t||rec!==recognition)return
      recognition=null;clearTimeout(timer);rec.abort();fn(val)
    }
    rec.onresult=e=>finish(onAnswer,e.results[0][0].transcript)
    rec.onerror=e=>finish(onError,e.error)
    rec.onend=()=>finish(onError,'no-speech')
    timer=setTimeout(()=>finish(onError,'no-speech'),16000)
    rec.start()
  }catch{recognition=null;clearTimeout(timer);onError('not-allowed')}
}
export function endListening(){recognition?.stop()}
