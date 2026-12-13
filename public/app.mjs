import icons from './icons.mjs'
import {books,stages,fresh,again,question,act,frames} from './lesson.mjs'
import {state,persist,save,watch,refresh,status,pair,leave,resolveConflict} from './store.mjs'
import * as audio from './speech.mjs'
import {sentences,prompts,newPractice,compareLine,coachingLine,recordScore,summary} from './echo.mjs'
import {launchPractice,connectToFamily,voiceRoute,launchTalk,connectTalk} from './voice-link.mjs'
const $=selector=>document.querySelector(selector)
const app=$('#app'), sheet=$('#sheet')
const icon=(name,size=22)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`
const btn=(action,label,cls='',aria='',attrs='')=>`<button type="button" class="${cls}" data-do="${action}" ${aria?`aria-label="${aria}" title="${aria}"`:''} ${attrs}>${label}</button>`
const simple=(action,ico,label,cls='round')=>btn(action,icon(ico),cls,label)
const img=(art,alt='')=>`<img draggable="false" src="/art/${art}.webp" alt="${alt}">`
const stagesCN={read:'听读',talk:'问答',tell:'复述',done:'已完成'}
const guide=()=>simple('guide','ear','听操作提示')
const sound=()=>simple('sound',state.sound?'volume-2':'volume-x',state.sound?'关闭自动朗读':'开启自动朗读')
const header=()=>`<header><div class="brand"><img src="/sprout.svg" alt="">小芽绘本</div><nav>${guide()}${sound()}${btn('parent',icon('users-round',20)+'家长中心','round family')}</nav></header>`
const back=()=>simple('home','chevron-left',sendTalk?'返回家庭版':'回到书架')
const sparkle=`<svg class="spark" viewBox="0 0 54 56" fill="currentColor" aria-hidden="true"><path d="M31 6Q32 25 48 27Q51 29 48 30Q33 31 31 51Q30 54 29 51Q25 31 11 30Q7 29 11 27Q27 23 29 6Q30 3 31 6"/><path d="M9 0Q10 10 18 11Q10 12 9 22Q8 12 0 11Q8 10 9 0"/></svg>`
sheet.addEventListener('close',()=>{if(!listen)audio.stop()})
let key,p,view='home',toastTimer,auto=false,advance,listen=false,zh=false,expanded=false,feedback='',message='',code='',voiceConsent=false
const linesByBook=Object.fromEntries(Object.entries(books).map(([id,b])=>[id,prompts(b)]))
const bookIds=Object.keys(books)
const practicing=()=>view==='book'&&p?.echo?.index!=null
const currentLine=()=>linesByBook[key][p.echo.index]
const macPort=$('meta[name="mac-voice"]')?.content
const voiceSite=!audio.canListen&&macPort?'http://127.0.0.1:'+macPort+'/':''
let result=null,ready=false,grading=false,disconnectVoice,sendGrade
let reply=null,sendTalk=null
function toast(text){
  if(sheet.open&&sheet.querySelector('[role=alert]')){sheet.querySelector('[role=alert]').textContent=text;return}
  $('#toast').textContent=text;$('#toast').classList.add('visible')
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$('#toast').classList.remove('visible');$('#toast').textContent=''},3300)
}
function stop(){
  audio.stop();auto=false;listen=ready=grading=false;clearTimeout(advance)
  document.querySelectorAll('.reading').forEach(el=>el.classList.remove('reading'))
}
function clean(){stop();zh=false;expanded=false;result=reply=null;message=feedback=''}
function commit(){
  if(sendTalk){
    if(!sendTalk(p))toast('家庭页已关闭，这次进度未能传回。')
  }else save(key,p)
}
function showDialog(title,content){
  sheet.innerHTML=`<div class="dialog-head"><h2 id="dialog-title">${title}</h2>${simple('close','x','关闭')}</div>${content}`
  sheet.showModal()
}
function card(id){
  const b=books[id],v=state.books[id]
  const started=v&&(v.echo?.index!=null||v.page>0||v.stage!=='read')
  const flag=v?.echo?.index!=null?icon('mic',16)+' 继续跟读':v?.stage==='done'?icon('circle-check',16)+' 练习完成':started?icon('book-open',16)+' 继续'+stagesCN[v.stage]:''
  return `<button class="book ${id}" data-do="open:${id}" aria-label="${b.name}，${b.cn}，${b.title}，${started?'继续':'开始阅读'}">
    <span class="cover">${img(b.cover)}${flag?`<span class="flag">${flag}</span>`:''}</span>
    <span class="bookfoot"><span class="name"><span class="owner">${b.name}</span>${b.cn}<small lang="en">${b.title}</small></span><span class="go">${icon('arrow-right',29)}</span></span>
    </button>`
}
function home(){
  return `${header()}<div class="welcome"><div class="invite"><h1>${sparkle}今天谁来<span>读故事</span>？${sparkle}</h1>
  <p>选一本绘本，开始你的英语故事时间</p></div><div class="books">${bookIds.map(card).join('')}</div></div>`
}
function steps(){
  const labels=['听绘本','开口说','讲故事']
  const stage=reply?.before.stage||p.stage
  return `<div class="stepper">${labels.map((s,i)=>`<span class="${stages.indexOf(stage)>=i?'reached':''}" ${stage===stages[i]?'aria-current="step"':''}><b>${i<stages.indexOf(stage)?icon('check',14):i+1}</b>${s}</span>`).join('<i></i>')}</div>`
}
function reader(){
  const book=books[key]
  const body=practicing()?practice():steps()+(reply?answerFeedback():p.stage==='read'?reading():p.stage==='done'?finished():conversation())
  return `<header class="inside"><nav>${back()}${guide()}</nav><div class="booktitle"><b lang="en">${book.title}</b><small>${book.name} · ${book.level}${p.clerk?' · 店员':''}</small></div>${sound()}</header>
    <div class="lesson ${practicing()?'practice':reply?'scored':p.stage}">${body}</div>`
}
const labels=[['black hole','黑洞'],['hot gas','高温气体']]
function reading(){
  const pages=books[key].pages, [art,line,cn]=pages[p.page], last=p.page===pages.length-1
  const flip=art==='cake3'
  const explore=art==='space3'?labels.map(([en,cn],i)=>
    btn('label:'+i,icon('volume-2',16)+(zh?cn:en),'wordmark mark'+i,'听单词 '+en)).join(''):''
  return `<div class="spread">
    <div class="picture">${img(art,cn)}${flip?btn('flip',icon('rotate-cw',20)+' 转正菜单','rotate','把菜单转正'):''}${explore}</div>
    <div class="paper">
      <div class="pagebar">${btn('prev',icon('chevron-left',22),'bare','上一页',p.page===0?'disabled':'')}<span class="dots">${pages.map((_,i)=>btn('page:'+i,`<i></i>`,i===p.page?'selected':'','第 '+(i+1)+' 页')).join('')}</span><span>${p.page+1} / ${pages.length}</span></div>
      <div class="copy"><div lang="en" class="sentences">${sentences(line).map((s,i)=>btn('line:'+i,s,'sentence','听一句 '+s)).join(' ')}</div>${zh?`<p class="translation">${cn}</p>`:''}</div>
      <div class="row options">${btn('replay',icon('volume-2',19)+' 重听','small')}${btn('auto',icon(auto?'pause':'headphones',19)+(auto?' 暂停':' 连续听'),'small')}${btn('zh',icon('languages',18)+(zh?' 收起':' 中文'),'small')}</div>
      <div class="duo">${btn('practice',icon('mic',21)+'跟读打分','primary outline')}
      ${btn('next',last?'开始问答 '+icon('messages-square',20):flip?'转正菜单 '+icon('rotate-cw',20):'下一页 '+icon('arrow-right',20),'primary')}</div>
    </div>
  </div>`
}
function practiceReport(id,data){
  const lines=linesByBook[id]
  const voice=summary(data?.voice||[]),input=summary(data?.input||[])
  const stats=(label,s)=>`<div><span>${label} · ${s.count}/${lines.length} 句</span><b>${s.average??'—'}${s.count?' 分':''}</b></div>`
  const weak=voice.count?data.voice.indexOf(Math.min(...data.voice.filter(n=>n!==null))):-1
  return `<div class="echo-report"><h3>${icon('mic',17)}逐句跟读 <small>平均匹配分</small></h3>
    ${stats('麦克风',voice)}${input.count?stats('听写 / 输入',input):''}
    ${weak>=0&&data.voice[weak]<100?`<p>可以再练 <span lang="en">${lines[weak].text}</span></p>`:''}</div>`
}
function practiceFeedback(){
  const {index,voice,input}=p.echo
  const best=voice[index]??input[index]
  if(listen)return `<div class="echo-hint recording">${icon('audio-lines',34)}<div>${grading?'正在打分…':ready?'正在听，请读出上面这句话。':'正在准备麦克风…'}<p id="preview" lang="en"></p></div></div>`
  if(message)return `<div class="echo-hint">${message}</div>`
  if(!result){
    const hint=audio.canListen?'点「开始跟读」，等显示正在听再读。':
      voiceSite?'这里听不到声音，点「打开语音版」跟读。':'当前网页用不了麦克风。用英文键盘听写后点「打分」。'
    const label=best==null?'本句还没打分':(voice[index]!=null?'语音':'听写 / 输入')+'最高 '+best+' 分'
    return `<div class="echo-hint waiting">${icon(best!=null?'star':audio.canListen?'mic':'mic-off',25)}<div><b>${label}</b><p>${hint}</p></div></div>`
  }
  const {count,matches,score,source}=result
  const advice=score===100?'整句都对上啦！':count===matches.length?'词都找到了，试试只读原句。':
    count===0?'慢慢来，先听一个词。':'点橙色的词，再听一遍。'
  return `<div class="echo-feedback">
    <div class="score${score===100?' perfect':''}" style="--score:${score}%"><span>${score}<small>分</small></span></div>
    <div><small>${source==='voice'?'跟读':'输入'}匹配分 · 对上 ${count}/${matches.length} 词</small><b>${advice}</b>
    <p>${source==='voice'?'听到':'输入'} <span id="heard" lang="en"></span></p></div></div>`
}
function practice(){
  const {index,voice,input}=p.echo,lines=linesByBook[key],{text,art,alt}=currentLine()
  const last=index===lines.length-1
  const words=text.split(' ').map((word,i)=>{
    const mark=!result?'':result.matches[i]?' matched':' missed'
    return btn('word:'+i,word,'echo-word'+mark,'听单词 '+word+(mark===' missed'?'，再练练':''))
  })
  const main=listen?(grading?'打分中…':ready?'读完打分':'取消'):voiceSite?'打开语音版':result?'再读一次':'开始跟读'
  const next=last?'结束跟读':voice[index]==null&&input[index]==null?'跳过这句':'下一句'
  const showInput=expanded||(!audio.canListen&&!voiceSite&&!result)
  const hasVoice=audio.canListen||!!voiceSite
  let start=''
  if(hasVoice&&(!listen||ready)){
    start=btn(voiceSite?'voice-site':'echo-mic',icon(listen?'square':'mic',22)+main,'mic'+(listen?' active':''),'',grading?'disabled':'')
  }else if(!hasVoice&&!showInput)start=btn('dictate',icon('keyboard')+'再练一次','primary')
  const controls=listen?btn('echo-cancel','取消','primary outline'):btn('echo-next',next+icon(last?'check':'arrow-right',20),'primary outline')
  return `<div class="echo-head">
    <strong>${icon('audio-lines',22)}跟读打分</strong>
    <span aria-hidden="true">${lines.map((_,i)=>`<i class="${index===i?'current':voice[i]!=null||input[i]!=null?'tried':''}"></i>`).join('')}</span>
    <b>${index+1} / ${lines.length}</b></div>
    <div class="spread">
      <div class="picture">${img(art,alt)}</div>
      <div class="paper echo-panel">
        <div class="row echo-tools">${btn('demo',icon('volume-2',19)+'听示范','small')}${btn('slow',icon('turtle',20)+'慢一点','small')}</div>
        <div class="echo-text" lang="en">${words.join(' ')}</div>
        <div class="echo-response" role="status">${practiceFeedback()}</div>
        ${showInput?`<form id="dictate"><label for="dictation">用英文键盘听写或输入，成绩单独记录。</label>
          <div class="inline"><input id="dictation" lang="en" autocapitalize="off" autocorrect="off" autocomplete="off" spellcheck="false" maxlength="200" placeholder="听写或输入英语" required>
          <button class="primary" type="submit">打分</button></div></form>`:''}
        <div class="duo${start?'':' single'}">${start}${controls}</div>
        <div class="row echo-nav">
          ${btn('echo-prev',icon('chevron-left',17)+'上一句','textbtn','',index?'':'disabled')}
          ${hasVoice&&!listen?btn('dictate',icon('keyboard',17)+(expanded?'收起键盘':'听写打分'),'textbtn'):''}
          ${btn('echo-exit',sendGrade?'返回家庭版':'退出跟读','textbtn')}
        </div>
      </div>
    </div>`
}
function demo(slow=false,word=null){
  const draft=$('#dictation')?.value
  stop();message='';render()
  if(draft)$('#dictation').value=draft
  const el=word==null?$('.echo-text'):document.querySelectorAll('.echo-word')[word]
  el.classList.add('reading')
  say(word==null?currentLine().text:el.textContent.replace(/[.,!?]/g,''),{
    slow,done:()=>el.classList.remove('reading')
  })
}
function openPractice(index,play=true){
  clean()
  const lines=linesByBook[key]
  p.echo??=newPractice(lines.length)
  if(index==null)index=p.stage==='read'?lines.findIndex(l=>l.page===p.page):0
  p.echo.index=index
  if(p.stage==='read')p.page=lines[index].page
  commit();render();window.scrollTo(0,0);if(play)readAloud()
}
function voiceWindow(){
  if(!voiceSite||!practicing())return
  stop()
  disconnectVoice?.()
  const book=key
  disconnectVoice=launchPractice(voiceSite,book,p.echo.index,({source,index,score})=>{
    const progress=state.books[book]
    if(!progress?.echo)return
    const practice=progress.echo
    practice[source][index]=Math.max(practice[source][index]??0,score)
    if(practicing()&&key===book){
      clean()
      practice.index=index
      if(p.stage==='read')p.page=currentLine().page
      render()
    }
    save(book,progress)
  })
  if(!disconnectVoice){
    message='语音页未打开。可允许本站弹出窗口，或用下方听写打分。'
    expanded=true;render()
  }
}
function exitPractice(finished=false){
  clean()
  if(sendGrade){sendGrade=null;window.close()}
  disconnectVoice?.();disconnectVoice=null
  p.echo.index=null;commit();render();window.scrollTo(0,0)
  if(finished){
    const {count,average}=summary(p.echo.voice)
    const inputs=summary(p.echo.input)
    toast(count?'语音跟读已练 '+count+' 句，平均 '+average+' 分':inputs.count?'听写或输入已练 '+inputs.count+' 句，平均 '+inputs.average+' 分':'随时可以再来跟读！')
  }
}
function grade(text,source){
  clean()
  const match=compareLine(currentLine().text,text)
  if(!match)message='没听清，这次不计分。请再读一次。'
  else{
    result={...match,source,text:text.slice(0,200)}
    recordScore(p.echo,source,match.score)
    commit()
    sendGrade?.(key,p.echo.index,source,match.score)
  }
  render()
  $('.echo-response').scrollIntoView({block:'nearest'})
  if(state.sound&&match)say(coachingLine(currentLine().text,match),{slow:match.score<100,fail:()=>{}})
}
function toggleDictation(){
  stop();expanded=!expanded;message=''
  if(expanded)result=null
  render()
  if(expanded)$('#dictation').focus()
}
function echoMic(){
  if(!audio.canListen){toggleDictation();return}
  beginSpeech(true)
}
function beginSpeech(echo){
  if(listen){
    if(ready&&!grading){grading=true;render();audio.endListening()}
    return
  }
  clean()
  if(!state.voice){render();askVoice(echo?'practice':'talk');return}
  listen=true;render()
  audio.listen(text=>echo?grade(text,'voice'):answer(text,'voice'),err=>{
    clean()
    if(err==='no-speech'||err==='aborted'){
      if(!echo){answer('','voice');return}
      message='没听清，这次不计分。点「开始跟读」再试一次。'
    }
    else{
      message=err==='network'?'语音连接中断，试试键盘听写。':
        err==='not-allowed'||err==='service-not-allowed'?'语音未获允许。请检查 Safari 的麦克风、语音识别权限和 Siri。':
        err==='audio-capture'?'没有接收到麦克风声音，试试键盘听写。':'语音暂不可用，试试键盘听写。'
      expanded=true
    }
    render()
  },()=>{ready=true;render()},partial=>{
    if($('#preview'))$('#preview').textContent=partial.slice(0,150)
  })
}
function answerFeedback(){
  const {before,score,reason,source,moved}=reply
  const q=question(key,before)
  const next=p.stage==='done'?'看结果':p.stage==='tell'&&before.stage==='talk'?'讲故事':'下一题'
  return `<div class="spread">
    <div class="picture">${img(q.art,q.zh)}</div>
    <div class="paper response-card">
      <div class="caption">${icon('messages-square',18)}${before.stage==='tell'?'看图讲述':'回答问题'} · ${source==='voice'?'语音':'听写 / 输入'}</div>
      ${btn('answer-prompt',q.en+' '+icon('volume-2',19),'prompt','再听一次 '+q.en)}
      <div class="echo-feedback reply-grade ${score<100?'retry-score':''}" role="status">
        <div class="score${score===100?' perfect':''}" style="--score:${score}%"><span>${score}<small>分</small></span></div>
        <div><small>内容得分</small><b>${reason}</b></div>
      </div>
      <div class="heard-answer">${source==='voice'?'我听到':'你的回答'}<strong lang="en" id="reply-text"></strong></div>
      ${reply.line?btn('answer-feedback',icon('volume-2',17)+reply.line,'example','听反馈'):''}
      <div class="duo">
        ${btn('retry-answer',icon('rotate-ccw',18)+'再答一次','primary'+(moved?' outline':''))}
        ${moved?btn('continue-answer',next+icon('arrow-right',19),'primary'):btn('answer-hint',icon('lightbulb',18)+'看提示','primary outline')}
      </div>
      ${!moved?btn('skip',before.stage==='tell'?'跳过这幅图':'跳过问答','textbtn'):''}
    </div></div>`
}
function conversation(){
  const tell=p.stage==='tell',q=question(key,p),list=frames(key,p)
  const hint=p.hints>=2, showModel=p.hints===4
  const caption=tell?'看图讲故事  ·  '+(p.frame+1)+' / '+list.length:p.clerk?'你是小店员':books[key].talk
  const pics=tell?`<div class="film">${list.map(([art],i)=>`<span class="${i===p.frame?'current':''}">${img(art)}</span>`).join('')}</div>`:''
  const direct=audio.canListen||voiceSite
  const speakingHint=listen?(grading?'正在打分…':ready?'说完打分':'正在准备…'):voiceSite?'打开语音问答':'语音回答'
  const photoChoice=!listen&&!tell&&['order','ice','cake','serve'].includes(p.turn)
  const hotspots=photoChoice?q.choices.map((word,i)=>btn('pick:'+i,icon('check',15),'hotspot spot'+i,'选择图片 '+word)).join(''):''
  const choices=q.choices.map((s,i)=>btn('pick:'+i,s,'choice')).join('')
  return `<div class="spread">
    <div class="visual"><div class="picture ${hint?'highlight':''}">${img(q.art,q.zh)}
    ${hint?`<div class="focusmark ${q.art}"></div>`:''}${hotspots}</div>${pics}</div>
    <div class="paper chat">
    <div class="caption">${icon(tell?'images':'messages-square',18)}${caption}</div>
    ${feedback?`<div class="feedback" lang="en">${feedback}</div>`:''}
    ${btn('replay',q.en+' '+icon('volume-2',20),'prompt','再听一次 '+q.en)}
    ${message?`<div class="guide" role="status">${message}</div>`:''}
    ${p.hints>=3?`<div class="translation">${q.zh}</div>`:''}
    ${hint?btn('model',icon('volume-2',16)+(showModel?q.model:q.starter),'example','听示范'):''}
    ${listen?`<div class="echo-hint recording" role="status">${icon('audio-lines',26)}<div>${grading?'正在核对答案…':ready?'正在听，请用英语回答。':'等待麦克风，请稍候。'}<p id="preview" lang="en"></p></div></div>`:''}
    <div class="say">
      ${direct?btn('mic',icon(listen?'square':'mic',25)+'<span>'+speakingHint+'</span>','mic '+(listen?'active':''),'',listen&&(!ready||grading)?'disabled':''):'<p class="guide">此地址无法直接听到声音。用英文键盘听写，再点「打分」。</p>'}
      ${listen?btn('echo-cancel','取消','small'):`<div class="row options">${btn('help',icon(p.hints===0?'turtle':'lightbulb',18)+['慢一点','看提示','中文帮助','听示范','再听示范'][p.hints],'small')}${direct?btn('input',icon('keyboard',18)+(expanded?'收起':'听写打分'),'small'):''}</div>`}
    </div>
    ${expanded||!direct?`<form id="answer" class="inline"><input aria-label="输入英文回答" autocapitalize="off" maxlength="200" placeholder="听写或输入英语" lang="en" required autocomplete="off"><button aria-label="提交回答并打分" class="primary">打分</button></form>`:''}
    ${listen?'':`
    ${choices?`<div class="row choices" lang="en">${choices}</div><small class="tap-note">点选可继续，只有语音和听写输入会打分。</small>`:''}
    ${tell&&showModel?btn('repeat',icon('check',17)+'我跟读了，继续','small repeated'):''}
    <div class="row utility">${btn('review','回看绘本','textbtn')}${sendTalk?btn('home','返回家庭版','textbtn'):btn('practice','跟读打分','textbtn')}${btn('model','听完整示范','textbtn')}${btn('skip',tell?'跳过这幅图':'跳过问答','textbtn')}</div>`}
    </div></div>`
}
function reportAnswers(scores){
  if(!scores)return ''
  const rows=['voice','input'].map(source=>{
    const {count,average}=summary(Object.values(scores[source]))
    return count?`<div><span>${source==='voice'?'语音回答':'听写 / 输入'} · ${count} 题</span><b>${average} 分</b></div>`:''
  })
  return `<div class="echo-report"><h3>${icon('messages-square',17)}本轮问答和复述 <small>平均内容分</small></h3>${rows.join('')}</div>`
}
function finished(){
  const book=books[key]
  return `<div class="finish"><div class="picture">${img(book.endArt||book.pages.at(-1)[0])}</div>
    <div class="last"><span class="medal">${icon('star',34)}</span><h1>${p.stats.told===frames(key,p).length?'故事讲完啦！':'练习结束啦！'}</h1>
    <p>${p.stats.told?'这次你看图表达了 '+p.stats.told+' 个情节。':'下次再来试试看图讲故事吧。'}</p>
    ${reportAnswers(p.scores)}
    ${sendTalk?btn('home','返回家庭版','primary wide'):`
    ${key==='cake'?btn('role',icon('refresh-cw')+(p.clerk?'换我当顾客':'换我当店员'),'primary wide'):btn('again',icon('repeat-2')+'再读一遍','primary wide')}
    <div class="row">${key==='cake'?btn('same','重读绘本','small'):''}${btn('retell','再讲一次','small')}${btn('practice',icon('mic',17)+'跟读打分','small')}${btn('home','回到书架','small')}</div>`}</div></div>`
}
function resume(id,v){
  if(!v)return '还没开始'
  if(v.echo?.index!=null)return '逐句跟读 · 第 '+(v.echo.index+1)+' / '+linesByBook[id].length+' 句'
  if(v.stage==='read')return '听读 · 第 '+(v.page+1)+' / '+books[id].pages.length+' 页'
  if(v.stage==='tell')return '看图讲述 · 第 '+(v.frame+1)+' 幅'
  return v.stage==='done'?'已结束本轮练习':'开口问答'
}
function report(id){
  const b=books[id],v=state.books[id],s=v?.stats
  const fields={solo:'独立作答',help:'提示后答',taps:'点选',model:'听示范',skip:'跳过',unheard:'未听清'}
  const tip=s?.unheard>1?'试试安静的房间，或用听写输入。未听清的次数不代表答错。':
    v?.stage==='done'&&s.told===frames(id,v).length?(b.clerkTurns?'下次交换角色，让孩子来当店长或顾客。':'下次试试用 first、then 和 finally 把三个画面连起来。'):
    b.tip
  return `<section class="report ${id}"><div class="reporthead">${img(b.cover)}<div><h2>${b.name}</h2>${b.title}</div></div>
    <h3>${resume(id,v)}</h3>
    <div class="stats">${Object.entries(fields).map(([k,label])=>`<div><b>${s?.[k]||0}</b>${label}</div>`).join('')}</div>
    <p>${v?.rounds||0} 轮练习 · 本轮复述 ${s?.told||0} 幅图 · 自报跟读 ${s?.repeated||0} 幅</p>
    ${reportAnswers(v?.scores)}${practiceReport(id,v?.echo)}
    ${v?.previous?`<p>上轮独立作答 ${v.previous.solo} 次，提示后答 ${v.previous.help} 次。</p>`:''}
    <div class="tip">${tip}</div></section>`
}
function conflictBlock(){
  return Object.entries(state.conflict||{}).map(([id,r])=>`<div class="conflict"><h3>${books[id].name}的《${books[id].cn}》有两份进度，请选择保留哪份</h3>
    ${btn('local:'+id,'本机 · '+resume(id,state.books[id]),'choice')}${btn('remote:'+id,'另一台 · '+resume(id,r.value),'choice')}</div>`).join('')
}
function parent(){
  return `<header class="inside">${back()}<h1>家长中心</h1>${simple('refresh','refresh-cw','更新进度')}</header>
    <div class="parents"><div class="reports">${bookIds.map(report).join('')}</div>
    <p class="footnote">问答和复述按故事要点评分，答到要点 100 分、答到部分线索 50 分、未匹配 0 分。本轮每题取最高分。跟读分按单词和顺序匹配，每句取历次最高分。只对已评分的题目或句子求平均，语音和输入分开统计。识别可能有误，分数不能衡量发音和语调。</p>
    <section class="settings"><h2>${icon('tablet-smartphone')}设备同步</h2><p id="status">${status||(state.token?'已关联家庭，联网后自动同步进度。':'进度保存在本机。用配对码把另一台设备连进来。')}</p>
    ${conflictBlock()}
    ${code?`<div class="code">${code.slice(0,4)} ${code.slice(4)}<small>另一台设备打开同一网址，在家长中心输入此码。10 分钟内有效，仅限一次。</small></div>`:''}
    <div class="row">${btn('pair',icon('link-2',18)+(code?'换一个码':'生成配对码'),'primary')}${!state.token?btn('join','输入配对码','small'):btn('leave','断开此设备','small')}</div></section>
    <section class="settings"><h2>${icon('mic')}英语语音识别</h2>
    <p>${state.voice?'家长已同意本机使用语音识别。':'首次使用前需家长同意。'}${!audio.canListen?'当前浏览器未提供识别功能，可以输入或点选作答。':''}</p>
    ${btn('voice',state.voice?'关闭识别':'查看语音设置','small')}</section></div>`
}
function render(){
  app.className=view==='book'?key+' reader':view
  app.innerHTML=view==='home'?home():view==='parent'?parent():reader()
  if($('#heard'))$('#heard').textContent=result.text
  if($('#reply-text'))$('#reply-text').textContent=reply.text
}
function navigate(to,id,push=true){
  disconnectVoice?.();disconnectVoice=sendGrade=sendTalk=null
  clean();view=to;code=''
  if(push){
    const url=to==='home'?location.pathname:'#'+(id||to)
    if(to==='home')history.replaceState({},'',url)
    else history.pushState({},'',url)
  }
  if(to==='book'){
    key=id;p=state.books[key]||fresh(key)
    if(!state.books[key])commit()
    else poll()
  }
  render();window.scrollTo(0,0)
  if(push&&view==='book'&&(practicing()||p.stage!=='done'))readAloud()
}
function fromUrl(){
  const id=location.hash.slice(1)
  if(sheet.open)sheet.close()
  const linked=/^answer\/([a-z]+)$/.exec(id)
  if(linked&&Object.hasOwn(books,linked[1])&&window.opener){
    clean();view='connecting'
    app.innerHTML='<p class="guide">正在接续家庭版的问题…</p>'
    connectTalk(linked[1],(progress,send)=>{
      if(view!=='connecting')return
      clearTimeout(advance)
      sendTalk=send;key=linked[1];p=progress;view='book'
      render()
    })
    advance=setTimeout(()=>{if(view==='connecting'){navigate('home');toast('未能接续，请在原页面重试。')}},6500)
    return
  }
  const direct=/^talk\/([a-z]+)$/.exec(id)
  if(direct&&Object.hasOwn(books,direct[1])){
    const book=direct[1]
    history.replaceState({},'','#'+book)
    navigate('book',book,false)
    if(p.stage==='done')p=again(book,p,p.clerk)
    if(p.echo)p.echo.index=null
    if(p.stage==='read')p.stage='talk'
    commit();render()
    return
  }
  const practice=voiceRoute(location.hash)
  if(practice){
    const {key:book,index}=practice
    history.replaceState({},'','#'+book)
    navigate('book',book,false)
    openPractice(index,false)
    connectToFamily(send=>{
      if(practicing()&&key===book){sendGrade=send;render()}
    })
    return
  }
  navigate(Object.hasOwn(books,id)?'book':id==='parent'?'parent':'home',id,false)
}
function speechFail(){
  stop();render()
  toast('朗读暂不可用，请检查设备语音与音量。')
}
function say(text,options={}){
  if(!text)return
  audio.speak(text,{fail:speechFail,...options})
}
function readAloud(force=false){
  if(!force&&!state.sound)return
  if(reply){say(reply.line);return}
  if(practicing()){demo();return}
  if(p.stage==='read'){
    const lines=Array.from(document.querySelectorAll('.sentence'))
    function play(i){
      lines[i].classList.add('reading')
      say(lines[i].textContent,{done(){
        lines[i].classList.remove('reading')
        if(lines[i+1])play(i+1)
        else if(auto){
          if(p.page===books[key].pages.length-1){auto=false;render()}
          else advance=setTimeout(()=>page(p.page+1,true),1100)
        }
      }})
    }
    play(0)
  }else if(p.stage!=='done'){
    const q=question(key,p)
    say(feedback+' '+q.en)
  }else say(feedback||'Well done!')
}
function page(i,continuous=false){
  if(i<0)return
  clean()
  auto=continuous
  if(i>=books[key].pages.length){p.stage='talk';auto=false}
  else {p.page=i;if(key==='cake'&&i>=3)p.flipped=true}
  commit();render();window.scrollTo(0,0);readAloud(continuous)
}
function answer(text,via){
  const before=JSON.parse(JSON.stringify(p))
  const outcome=act(key,p,text,via)
  clean()
  if(outcome.grade){
    reply={before,...outcome.grade,text:text.slice(0,240),moved:!!outcome.moved,line:outcome.line}
    commit();render();window.scrollTo(0,0)
    if(state.sound)say(reply.line)
    return
  }
  if(outcome.moved)feedback=outcome.line
  message=outcome.message||''
  if(via==='voice'&&!outcome.moved&&!outcome.line)message='没有识别到英文，这次不计分。等显示「正在听」再说。'
  commit();render()
  if(outcome.moved){window.scrollTo(0,0);readAloud()}
  else if(state.sound&&outcome.line)say(outcome.line)
}
function askVoice(start){
  voiceConsent=start
  showDialog('家长确认语音功能',`<p>只有主动开启麦克风时才开始听。系统语音服务可能把声音发送给设备服务商处理，请家长确认后再使用。</p><p>问答和复述按故事要点评分，跟读按原句匹配度评分。家庭同步只保存进度和分数，不接收录音或回答原文。也可以使用键盘。</p>
    ${btn('allow','同意并开启语音','primary wide')}${btn('close','暂不开启','textbtn wide')}`)
}
function microphone(){
  if(audio.canListen){beginSpeech(false);return}
  if(!voiceSite)return
  clean();disconnectVoice?.()
  const book=key
  let expected=JSON.stringify(p)
  disconnectVoice=launchTalk(voiceSite,book,p,updated=>{
    if(view!=='book'||key!==book||JSON.stringify(p)!==expected){
      disconnectVoice?.();toast('家庭页进度已经变化，请重新打开语音问答。')
      return
    }
    expected=JSON.stringify(updated)
    clean();p=updated;commit();render()
  })
  if(!disconnectVoice){
    message='语音页未打开，请允许本站弹出窗口，或使用键盘听写。'
    expanded=true
  }
  render()
}
function retryAnswer(){
  const saved=reply
  clean()
  if(saved.moved){
    p={...saved.before,scores:p.scores}
    commit()
  }
  expanded=saved.source==='input'
  render()
  if(expanded)$('#answer input').focus()
  else microphone()
}
function help(model=false){
  stop()
  p.hints=model?4:Math.min(4,p.hints+1)
  message=['','慢一点，再听一次。','看看图片里圈出的线索。','听听中文意思。','听听示范，再试着自己说。'][p.hints]
  const q=question(key,p)
  if(p.hints===4)p.stats.model++
  commit();render()
  if(p.hints===4)document.querySelector('.repeated')?.scrollIntoView({block:'nearest'})
  say(p.hints===4?q.model:p.hints===3?q.zh:q.en,{zh:p.hints===3,slow:p.hints!==3})
}
function setBusy(wait){document.querySelectorAll('.settings button,dialog button[type=submit]').forEach(b=>b.disabled=wait)}
async function pairing(pin){
  if(!window.isSecureContext&&!/^(192\\.168\\.|10\\.|172\\.(1[6-9]|2\\d|3[01])\\.|.*\\.local$)/.test(location.hostname)){
    toast('请使用 HTTPS 地址配对');return
  }
  setBusy(true)
  try{
    const result=await pair(pin)
    if(sheet.open)sheet.close()
    if(view==='parent'){code=result||'';render()}
    if(pin)toast('已关联家庭')
  }catch(e){toast(e.message.includes('配对')||e.message.includes('频繁')?e.message:'暂时无法连接，请检查同步服务。')}
  finally{setBusy(false)}
}
document.addEventListener('click',async e=>{
  const target=e.target.closest('[data-do]')
  if(!target)return
  const [action,arg]=target.dataset.do.split(':')
  switch(action){
    case 'sound':
      state.sound=!state.sound;persist();stop();render()
      if(state.sound&&view==='book')readAloud()
      else toast(state.sound?'已开启自动朗读':'已关闭自动朗读，仍可手动点读')
      break
    case 'open':navigate('book',arg);break
    case 'parent':navigate('parent');refresh().catch(()=>{});break
    case 'home':
      if(sendTalk){stop();window.close();break}
      navigate('home');refresh().catch(()=>{});break
    case 'close':stop();sheet.close();break
    case 'review':
      stop();p.hints=Math.max(1,p.hints);commit();render()
      showDialog('回看绘本','<div class="review">'+books[key].pages.map(([art,line],i)=>btn('reviewpage:'+i,img(art)+line,'reviewpage')).join('')+'</div>'+btn('close','继续练习','primary wide'))
      break
    case 'reviewpage':say(books[key].pages[+arg][1]);break
    case 'guide':
      stop();render()
      say(view==='home'?'哥哥，可以选蓝色电车，或者去太空看黑洞。妹妹，点小猫店长。':reply?
        ('这次得了'+reply.score+'分。'+reply.reason+(reply.moved?'可以继续，也可以再答一次。':'可以再答一次，或者看提示。')):practicing()?
        (audio.canListen?'点开始跟读，看到正在听，就大声读这句话。读完，点读完打分。':voiceSite?'点打开语音版，再点开始跟读。':'点输入框，用英文键盘上的麦克风读这句话，再点打分。'):
        p.stage==='read'?
        (key==='space'&&p.page===2?'点图里的小喇叭，听听黑洞和高温气体用英语怎么说。':key==='cake'&&p.page===2?'点一下转正菜单，看看有什么好吃的。':'点英文听一听。想自己读吗？点跟读打分，试一试。'):
        p.stage==='done'?'想再读一次吗？点下面的大按钮吧。':
        audio.canListen?'点语音回答，等显示正在听，用英语回答问题。说完点说完打分。':voiceSite?'点打开语音问答，再点语音回答。':'用英文键盘听写答案，再点打分。',{zh:true})
      break
    case 'prev':page(p.page-1);break
    case 'page':page(+arg);break
    case 'next':case 'flip':
      if(key==='cake'&&p.page===2){
        stop()
        const picture=$('.picture')
        const menu=document.createElement('span')
        menu.className='flipmenu'
        menu.innerHTML=img('cake4')
        picture.append(menu)
        advance=setTimeout(()=>page(3),640)
      }else page(p.page+1)
      break
    case 'zh':
      stop();zh=!zh;render()
      if(zh)say(books[key].pages[p.page][2],{zh:true})
      break
    case 'label':
      stop();render();say(labels[+arg][0],{slow:true})
      break
    case 'line':{
      stop();render()
      const el=document.querySelectorAll('.sentence')[+arg]
      el.classList.add('reading')
      say(el.textContent,{done:()=>el.classList.remove('reading')})
      break
    }
    case 'auto':{
      const play=!auto
      stop();auto=play
      if(auto&&p.page===books[key].pages.length-1){p.page=0;commit()}
      render();if(play)readAloud(true)
      break
    }
    case 'replay':stop();render();readAloud(true);break
    case 'practice':openPractice();break
    case 'demo':demo();break
    case 'slow':demo(true);break
    case 'word':demo(true,+arg);break
    case 'echo-mic':echoMic();break
    case 'voice-site':voiceWindow();break
    case 'echo-cancel':clean();render();break
    case 'dictate':toggleDictation();break
    case 'echo-prev':if(p.echo.index>0)openPractice(p.echo.index-1);break
    case 'echo-next':
      if(p.echo.index+1<linesByBook[key].length)openPractice(p.echo.index+1)
      else exitPractice(true)
      break
    case 'echo-exit':exitPractice();break
    case 'mic':microphone();break
    case 'answer-prompt':say(reply.question);break
    case 'answer-feedback':say(reply.line);break
    case 'retry-answer':retryAnswer();break
    case 'continue-answer':clean();render();window.scrollTo(0,0);readAloud();break
    case 'answer-hint':clean();render();readAloud();break
    case 'pick':answer(question(key,p).choices[+arg],'tap');break
    case 'skip':answer('','skip');break
    case 'repeat':answer('','repeat');break
    case 'help':help();break
    case 'model':help(true);break
    case 'input':
      stop();expanded=!expanded;render()
      if(expanded)$('#answer input').focus()
      break
    case 'again':case 'same':case 'role':
      clean();p=again(key,p,action==='role'?!p.clerk:p.clerk);commit();render();readAloud()
      break
    case 'retell':{
      const prior=p
      clean();p=again(key,p,prior.clerk)
      Object.assign(p,{stage:'tell',page:prior.page,food:prior.food,size:prior.size})
      commit();render();readAloud()
      break
    }
    case 'voice':
      if(state.voice){state.voice=false;persist();render()}
      else askVoice(false)
      break
    case 'allow':
      state.voice=true;persist();sheet.close();render()
      if(voiceConsent==='practice'&&practicing())echoMic()
      else if(voiceConsent==='talk'&&!practicing()&&view==='book')microphone()
      break
    case 'refresh':
      try{await refresh();render();toast(status||'进度已更新')}catch{toast('等待重新连接')}
      break
    case 'pair':await pairing();break
    case 'join':
      showDialog('输入配对码',`<p>在已保存进度的设备上点“生成配对码”，再填入这里。两台设备要使用同一个服务地址。</p>
        <form id="join"><input type="text" autofocus required aria-label="配对码" placeholder="8 位数字" maxlength="8" inputmode="numeric" pattern="[0-9]{8}" autocomplete="off"><button type="submit" class="primary wide">关联家庭</button><p role="alert"></p></form>`)
      break
    case 'leave':showDialog('断开此设备？',`<p>已同步的进度会留在本机。断开后本机不再接收或发送更新。</p>${btn('confirm-leave','断开同步','primary wide')}`);break
    case 'confirm-leave':
      try{await leave();code='';sheet.close();render()}catch{sheet.close();toast('请联网后断开同步')}
      break
    case 'remote':case 'local':
      try{await resolveConflict(arg,action==='remote');render()}catch{toast('等待重新连接')}
      break
  }
})
document.addEventListener('submit',e=>{
  e.preventDefault()
  const value=e.target.querySelector('input').value.trim()
  if(!value)return
  if(e.target.id==='answer')answer(value,'typed')
  if(e.target.id==='dictate'&&practicing())grade(value,'input')
  if(e.target.id==='join')pairing(value)
})
let touch
app.addEventListener('touchstart',e=>{touch=e.target.closest('.picture')&&e.touches[0]},{passive:true})
app.addEventListener('touchend',e=>{
  if(!touch||view!=='book'||p.stage!=='read'||practicing())return
  const next=e.changedTouches[0],dx=touch.clientX-next.clientX
  if(Math.abs(dx)>65&&Math.abs(touch.clientY-next.clientY)<42)page(p.page+(dx>0?1:-1))
  touch=null
},{passive:true})
window.addEventListener('popstate',fromUrl)
watch(changed=>{
  if(sendTalk||view==='connecting')return
  if(changed&&view==='book'&&p!==state.books[key]){
    clean();if(sheet.open)sheet.close();p=state.books[key];render();toast('已接续另一台设备的进度')
  }else if(changed&&view!=='book'&&!sheet.open)render()
  if($('#status'))$('#status').textContent=status||'已关联家庭，联网后自动同步进度。'
  if(view==='parent'&&!sheet.open&&!!$('.conflict')!==!!Object.keys(state.conflict||{}).length)render()
})
function poll(){if(!sendTalk&&view!=='connecting'&&!document.hidden&&!listen&&!sheet.open)refresh().catch(()=>{})}
setInterval(poll,9000)
window.addEventListener('online',poll)
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
    if(listen)message='切换页面后麦克风已关闭，请再试一次。'
    stop();if(view==='book')render()
  }
  else poll()
})
fromUrl();poll()
