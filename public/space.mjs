// The glowing gas is outside the black hole. A fictional trip, with the
// science based on https://science.nasa.gov/universe/black-holes/anatomy/
export const spaceQuestions={
  glow:['space3','What glows around the black hole?','黑洞周围是什么在发光？','Hot…','Hot gas glows around it.',['A bright ring.','Hot gas.']],
  gas:['space3','What is the ring made of?','这个光环是由什么组成的？','It’s made of…','It’s made of hot gas.',['Hot gas.','Ice.']],
  dark:['space4','Why is the black hole dark?','黑洞为什么是黑的？','Light…','Light can’t get out.',['Light can get out.','Light can’t get out.']],
  escape:['space4','Can light get out of a black hole?','光能从黑洞里跑出来吗？','No…','No, it can’t.',['No, it can’t.','Yes, it can.']]
}

export const space={
  name:'哥哥',title:'The Black Hole',cn:'太空黑洞',level:'分级阅读 C–D',time:'8 分钟',cover:'space2',
  pages:[
    ['space1','Kai flies into space. He has a red camera.','凯飞向太空。他带着一台红相机。'],
    ['space2','He sees a bright ring.','他看见了一个明亮的光环。'],
    ['space3','Look at the black hole! Hot gas glows around it.','看那个黑洞！它周围的高温气体在发光。'],
    ['space4','Why is it so dark? Light can’t get out.','里面为什么这么黑？因为光也逃不出来。'],
    ['space5','Click! Kai takes a photo.','咔嚓！凯拍了一张照片。'],
    ['space6','Back home, he shows his sister the photo.','回到家，凯把照片给妹妹看。']
  ],
  turns:Object.keys(spaceQuestions),
  frames:[
    ['space2','What does Kai see?','凯看到了什么？','He sees…','He sees a black hole.','see'],
    ['space5','What does Kai do next?','接着凯做了什么？','He takes…','He takes a photo.','photo'],
    ['space6','Who sees the photo at home?','回家后，谁看到了照片？','His sister…','His sister sees the photo.','share']
  ],
  talk:'黑洞小问答',tell:'用三幅图讲讲凯的太空之旅',
  tip:'指着光环问 “What glows?”，再指着中间问 “Can light get out?”'
}

// A short answer is sufficient when the question supplies the context.
export function spaceAnswer(turn,w){
  if(turn==='glow'||turn==='gas'){
    if(w('cold gas|gas (is |feels )?cold|no gas|not (the |a )?(hot )?gas|isnt (the |a )?(hot )?gas|gas (doesnt|does not|cant|cannot) glow'))
      return {tryAgain:'Look at the bright ring.'}
    if(w('gas|gases|plasma'))return {
      turn:'dark',line:'Yes! Hot gas makes the bright ring.',reason:'找到了发光的气体！'
    }
    if(turn==='glow'&&w('ring|circle|halo|disk|disc')&&!w('no ring|not (a |the )?(bright )?ring'))
      return {turn:'gas',partial:true,line:'You found the ring!',reason:'找到了光环！再说说它是由什么组成的。'}
    return {tryAgain:'Look at the bright ring.'}
  }
  const light=w('light|sunlight|light rays|photons?')
  const leave='(escape|get out|come out|go out|leave|break free|make it out|shine out)'
  const blocked=w('(cant|cannot|can not|wont|doesnt|does not|unable to|isnt able to|never) (even )?'+leave)
    ||w('(nothing|no light|not even light) (can )?('+leave+'|escapes|gets out|comes out|leaves)')
    ||w('(doesnt|does not|wont|will not) let (the )?light '+leave)
  const escapes=w('lets? (the )?light '+leave+'|can (still )?'+leave+'|escapes|gets out|comes out|it can$')
  const wrong=w('(not|isnt) (trapped|stuck)|doesnt trap|does not trap')||(!blocked&&escapes)
  const trapped=blocked||(light&&w('trapped|stuck|traps|holds|keeps|blocks|pulls in|cant get back out'))
  const shortNo=w('^(no|nope|it cant|it cannot|it can not|cant|cannot)$|^(no )?(it|light) (cant|cannot|can not)$')
  if(!wrong&&(trapped||(turn==='escape'&&shortNo)))
    return {end:true,line:'Right! Even light can’t get out.',reason:'说对了，连光也逃不出黑洞！'}
  if(turn==='dark'&&!wrong&&(light||w('gravity|strong pull|too strong'))&&!w('yes'))
    return {turn:'escape',partial:true,line:'Think about light.',reason:'有线索了！想想光能不能从黑洞里出来。'}
  return {tryAgain:'Think about the dark middle.'}
}

export function spaceConcepts(w){
  const see=w('black ?hole|black whole|ring|circle|hot gas')&&!w('not (a |the )?(black hole|ring)|doesnt see|didnt see|does not see|did not see')
  const photo=w('(takes?|took|taking|snaps?|snapped|snapping|get|gets|got) (a |the |one |his |some )?(photos?|pictures?|pics?|shot)|uses? (his |a |the )?(red )?camera|photographs|photographed|clicks?|^(a )?(photo|picture)$')&&
    !w('doesnt take|didnt take|does not take|did not take|not taking')
  const share=w('sister|sis|girl|shows? (it|her|the photo|the picture)|showed (it|her|the photo|the picture)')&&
    !w('not (his |the |her )?(little )?(sister|girl)|doesnt show|didnt show|does not show|did not show')
  return {see,photo,share}
}
