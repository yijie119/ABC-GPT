import {space,spaceQuestions,spaceAnswer,spaceConcepts} from './space.mjs'

// No transcripts, audio, or arbitrary user strings belong in saved progress.
export const books = {
  train: {
    name:'哥哥', title:'The Blue Train', cn:'蓝色电车', level:'分级阅读 C–D', time:'8 分钟', cover:'train1',
    turns:['why','color'], tip:'看看车票，问问他 “Why does Kai wait?”',
    pages:[
      ['train1', 'Kai loves trains.', '凯喜欢电车。'],
      ['train2', 'He has a blue ticket. He needs the blue train.', '他有一张蓝色的票。他要坐蓝色电车。'],
      ['train3', 'Here comes a red train!', '一辆红色电车来了！'],
      ['train4', 'The red train goes away. Kai waits.', '红色电车开走了。凯还在等。'],
      ['train5', 'Here comes the blue train! Kai gets on.', '蓝色电车来了！凯上车了。'],
      ['train6', 'Look out the window, Kai! Can you see the sea?', '凯，快看窗外！你能看见大海吗？']
    ],
    talk:'想想凯为什么要等车', tell:'用三幅图讲讲凯的旅程',
  },
  space,
  cake: {
    name:'妹妹', title:'Cake, Please!', cn:'甜品小店', level:'英语启蒙', time:'5 分钟', cover:'cake1',
    turns:['order','ice','cake','thanks'], clerkTurns:['serve','welcome'], endArt:'cake6',
    tip:'一起开甜品店，轮流说 “Here you go!” 和 “Thank you!”',
    pages:[
      ['cake2', 'Hello! I’m Momo.', '你好！我是小猫店长莫莫。'],
      ['cake1', 'Welcome to my shop!', '欢迎来我的甜品店！'],
      ['cake3', 'Oops! My menu is upside down!', '哎呀！我的菜单拿倒了！'],
      ['cake4', 'I have cake. I have ice cream.', '我有蛋糕。我还有冰淇淋。'],
    ],
    talk:'跟小猫店长点甜品', tell:'看两幅图，说说你点了什么',
  }
}
export const stages=['read','talk','tell','done']
export function turnsFor(key,clerk){
  return clerk?books[key].clerkTurns:books[key].turns
}
export function fresh(key, clerk=false) {
  clerk=!!(clerk&&books[key].clerkTurns)
  return {stage:'read',page:0,turn:turnsFor(key,clerk)[0],clerk,food:clerk?'ice':'cake',size:clerk?1:2,
    frame:0, covered:0, hints:0, retry:0, flipped:false, stats:counts(), previous:null, rounds:0}
}
function counts(){return {solo:0, help:0, model:0, skip:0, unheard:0, taps:0, told:0}}
export function again(key,p,clerk=false){
  const next={...fresh(key,clerk),previous:p.stage==='done'?p.stats:p.previous,rounds:p.rounds}
  if(p.echo)next.echo={...p.echo,index:null}
  return next
}
export function serving(p){
  if(p.food==='ice')return p.size===2?'two scoops of ice cream':'one scoop of ice cream'
  return p.size===2?'a big piece of cake':'a little piece of cake'
}
export function resultArt(p){return p.food==='ice'?'ice'+p.size:'portion'+p.size}
export function frames(key,p){
  if(key==='space')return space.frames
  if(key==='train')return [
    ['train3','What comes first?', '什么车先到了？','A red…','A red train comes.','red'],
    ['train4','What does Kai do on the platform?', '凯在站台上做什么？','Kai…','Kai waits for the blue train.','wait'],
    ['train5','What happens next?', '接下来呢？','He gets…','He gets on the blue train.','on']
  ]
  return p.clerk?[
    ['cake4','What does Momo want?', '莫莫想要什么？','Ice…','Ice cream, please!','ice'],
    [resultArt(p),'What can you say to Momo?', '把冰淇淋递给莫莫时，你会怎么说？','Here…','Here you go!','give']
  ]:[
    ['cake4','What do you want?', '你想要什么？',p.food==='ice'?'Ice…':'Cake…',p.food==='ice'?'Ice cream, please!':'Cake, please!',p.food],
    [resultArt(p),'What did you get?', '你拿到了什么？',p.food==='ice'?'I got…':'A…','I got '+serving(p)+'!','portion']
  ]
}
// Questions are grounded in the pictured choices. Only these identifiers can be synced.
export function question(key,p){
  if(p.stage==='tell'){
    const [art,en,zh,starter,model,concept]=frames(key,p)[p.frame]
    return {art,en,zh,starter,model,concept,choices:[]}
  }
  const q={
    ...spaceQuestions,
    why:['train3','Why does Kai wait?','凯为什么要等车？','He needs…','He needs the blue train.',['The train is red.','He needs the blue train.']],
    color:['train2','Which train does Kai need?','凯要坐什么颜色的车？','The blue…','The blue train.',['The blue train.','The red train.']],
    order:['cake4','Cake or ice cream?','想要蛋糕还是冰淇淋？','I want…','Cake, please!',['Cake','Ice cream']],
    cake:['cakeChoices','A big piece or a little piece?','想要一大块还是一小块？','A big…','A big piece, please!',['Big','Little']],
    ice:['iceChoices','One scoop or two?','要一球还是两球？','Two…','Two scoops, please!',['One','Two']],
    thanks:[resultArt(p),'What can you say?','收到甜点时可以说什么？','Thank…','Thank you!',['Thank you!','Thanks!']],
    serve:['cake4','Ice cream, please!','莫莫想要冰淇淋，递给它吧。','Here…','Here you go!',['Cake','Ice cream']],
    welcome:[resultArt(p),'Thank you!','莫莫说谢谢，你可以怎么回答？','You’re…','You’re welcome!',['You’re welcome!','No problem!']]
  }[p.turn]
  const [art,en,zh,starter,model,choices]=q
  return {art,en,zh,starter,model,choices}
}
function words(input){
  const s=input.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim()
  return reg=>new RegExp('(?:^| )('+reg+')(?: |$)').test(s)
}
function insights(text){
  const w=words(text)
  return {w,ice:w('ice ?cream|ice|scoops?|i scream'), cake:w('cakes?|shortcake|piece|slice'),
    big:w('big|bigger|large|huge|giant'),little:w('small|little|tiny|smaller'),one:w('1|one|a scoop|single'),two:w('2|two|double'),
    blue:w('blue|blew'),red:w('red|read'),wait:w('wait|waits|waited|waiting|sits|sat|sitting|stays|stayed|stay|on a bench|on the bench|lets it go|stayed behind'),
    on:w('get on|gets on|got on|getting on|boards?|boarded|boarding|hops? on|jumps? on|goes on|in the train|takes|rides?|riding|rode|gets in|got in'),
    give:w('here (you )?(go|are|it is)|there you go|here|enjoy|take it')}
}
export function evaluate(key,p,text){
  const c=insights(text), {w}=c
  if(!/[a-z0-9]/i.test(text))return {unheard:true}
  if(w('i dont know|i do not know|im not sure|help|say again|no idea|i dont understand'))return {tryAgain:'Let’s look together.',askedHelp:true}
  if(p.stage==='tell'){
    const list=frames(key,p)
    const spaceStory=key==='space'?spaceConcepts(w):null
    let covered=p.covered||0, gained=0
    const matches=concept=>spaceStory?spaceStory[concept]:concept==='portion'?
      p.food==='ice'?(p.size===2?c.two:c.one)&&!c.cake:(p.size===2?c.big:c.little)&&!c.ice
      :concept==='on'?c.on&&!w('doesnt get on|didnt get on|not get on|on the red train|boards the red train')
      :concept==='red'?c.red&&!w('not red|not a red|not the red')
      :concept==='wait'?c.wait&&!w('doesnt wait|does not wait|didnt wait|did not wait|not waiting')
      :concept==='ice'?c.ice&&!w('not ice|no ice|not the ice')
      :concept==='cake'?c.cake&&!w('not cake|no cake|not the cake'):c[concept]
    for(let i=p.frame;i<list.length;i++){
      if(!(covered&(1<<i))&&matches(list[i][5])){covered|=1<<i;gained++}
    }
    if(!gained)return {tryAgain:'Look at this picture.'}
    const next=list.findIndex((_,i)=>!(covered&(1<<i)))
    return {frame:next,covered,gained,line:next<0?'Well done!':next===p.frame?'Let’s go back a little.':'Yes! '+list[p.frame][4],end:next<0}
  }
  if(key==='space')return spaceAnswer(p.turn,w)
  const dessert=w('not cake|no cake')?'ice':w('not ice|no ice')?'cake':c.ice&&!c.cake?'ice':c.cake&&!c.ice?'cake':null
  function portion(food){
    const size=food==='ice'?(c.two?2:c.one?1:0):(c.little?1:c.big?2:0)
    if(!size)return {tryAgain:food==='ice'?'Count the scoops.':'Look at the two pieces.'}
    const phrase=serving({food,size})
    return {food,size,turn:'thanks',line:phrase[0].toUpperCase()+phrase.slice(1)+'! Here you go.'}
  }
  switch(p.turn){
    case 'why':
    case 'color':{
      const blue=c.blue&&!w('not (blue|blew)|not the (blue|blew)|doesnt want (the )?blue|doesnt need (the )?blue|isnt blue|isnt the blue|not a blue|does not (need|want) (the )?blue')
      const reason=w('wrong train|not his train|not the right train|isnt his train|his train hasnt come|his train is late|the wrong one|not the one|not his|the other train|his train is not here|his train isnt here|not the red train')
      if(w('(wants|needs|takes) (a |the )?red train')&&!w('doesnt|does not|not the red'))return {tryAgain:'Look at his ticket.'}
      if(blue||(p.turn==='why'&&reason))
        return {end:true,line:'Right! He’s waiting for the blue train.'}
      if(p.turn==='why'&&(c.red||c.wait||w('not blue|not the blue|isnt blue|isnt the blue')))return {turn:'color',partial:true,line:c.red?'Yes, the red train is here.':'Look at his ticket.'}
      return {tryAgain:'Look at the color of his ticket.'}
    }
    case 'order':
      if(dessert)return (dessert==='ice'?c.one||c.two:c.big||c.little)?portion(dessert):{turn:dessert,food:dessert,line:dessert==='ice'?'Ice cream!':'Cake!'}
      return {tryAgain:'Pick your favorite.'}
    case 'ice':case 'cake':
      if(dessert&&dessert!==p.turn)return {turn:dessert,food:dessert,line:'Let’s switch!'}
      return portion(p.turn)
    case 'thanks':
      if(w('thank|thanks|thankyou|thankful'))return {end:true,line:'You’re welcome!'}
      return {tryAgain:'You can say thank you.'}
    case 'serve':
      if(c.give||dessert==='ice')return {turn:'welcome',line:'Yum!'}
      return {tryAgain:'I’d like ice cream.'}
    case 'welcome':
      if(w('welcome|no problem|of course|sure|anytime|pleasure|thats ok|thats okay'))return {end:true,line:'What a lovely shop!'}
      return {tryAgain:'You’re welcome.'}
  }
}
// Judge the question asked, not similarity to one model sentence. An explicit
// request for help, an empty result, and non-speaking actions are ungraded.
function scoreAnswer(p,q,r,via){
  if(!['voice','typed'].includes(via)||r.unheard||r.askedHelp)return
  const source=via==='voice'?'voice':'input',tell=p.stage==='tell'
  const item=tell?'frame'+p.frame:p.turn
  const partial=r.partial||(tell&&r.gained&&!(r.covered&(1<<p.frame)))
  const score=r.tryAgain?0:partial?50:100
  let reason
  if(score===0)reason=tell?'还没听到这幅图的关键情节。':'还没听到这道题的要点。'
  else if(r.reason)reason=r.reason
  else if(partial)reason=tell?'讲到了后面的情节，再补一补这幅图。':'有线索了，再说说凯要坐哪辆车。'
  else if(tell)reason=r.gained>1?'一次讲出了 '+r.gained+' 个情节！':'讲到了这幅图的关键情节！'
  else reason={
    why:'答到了凯等车的原因！',color:'答对了电车的颜色！',order:'说清楚了想要的甜点！',
    ice:r.food==='cake'?'说清楚了要换甜点！':'说清楚了要几球！',
    cake:r.food==='ice'?'说清楚了要换甜点！':'说清楚了要多大一块！',
    thanks:'会用英语道谢了！',serve:'听懂了顾客的要求！',welcome:'会回应别人的感谢了！'
  }[item]
  p.scores??={voice:{},input:{}}
  const list=p.scores[source]
  list[item]=Math.max(list[item]??0,score)
  return {score,reason,source,question:q.en}
}
// Advance only after a successful attempt or an explicit skip. The app never stores the answer.
export function act(key,p,text,via='voice'){
  const retell=p.stage==='tell', q=question(key,p)
  const repeat=retell&&via==='repeat'
  const skip=via==='skip'||repeat, r=skip?{end:true,line:''}:evaluate(key,p,text)
  const grade=scoreAnswer(p,q,r,via)
  if(r.unheard){p.stats.unheard++;return {message:'没有听清，再试一次或点下方的帮助。'}}
  if(r.tryAgain){
    p.retry=Math.min(2,p.retry+1)
    if(p.retry>=2){p.hints=4;p.stats.model++;return {grade,line:q.model,model:true,message:'听听示范，可以跟着说，也可以跳过。'}}
    p.hints=Math.max(2,p.hints)
    return {grade,line:r.tryAgain+' '+q.en,message:'看看图，再试一次。'}
  }
  if(repeat)p.stats.repeated=(p.stats.repeated||0)+1
  else if(skip)p.stats.skip++
  else if(via==='tap')p.stats.taps++
  else if(!r.partial){
    if(p.hints)p.stats.help++
    else p.stats.solo++
  }
  if(r.food)p.food=r.food
  if(r.size)p.size=r.size
  p.retry=0
  p.hints=r.partial?1:0
  if(retell){
    p.covered=skip?(p.covered||0)|(1<<p.frame):r.covered
    const next=frames(key,p).findIndex((_,i)=>!(p.covered&(1<<i)))
    if(!skip)p.stats.told+=r.gained
    if(next<0){p.stage='done';p.rounds++}
    else p.frame=next
  }else if(r.end){p.stage='tell';p.frame=0}
  else p.turn=r.turn
  return {grade,line:r.line,moved:true}
}
