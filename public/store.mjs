const key='sprout.books.1'
function restore(){
  try{return JSON.parse(localStorage.getItem(key))}catch{return null}
}
export const state=restore()||{books:{},revs:{},changed:{},sound:true,voice:false}
for(const data of Object.values(state.books))data.covered??=(1<<data.frame)-1
export let status=''
let queue=Promise.resolve()
let onChange=()=>{}
export function watch(fn){onChange=fn}
export function persist(){
  try{localStorage.setItem(key,JSON.stringify(state))}
  catch{status='无法保存，请检查设备存储空间';onChange(false)}
}
async function api(endpoint,body,token=state.token){
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),8000)
  try{
    const res=await fetch('/api/'+endpoint,{method:'POST',headers:{'Content-Type':'application/json',...(token?{'Authorization':'Bearer '+token}:{})},body:JSON.stringify(body),signal:controller.signal})
    if(!res.ok&&res.status!==409)throw Error(({404:'配对码无效或已过期',401:'当前设备需要重新配对',429:'操作太频繁，请稍后再试'})[res.status]||'无法连接家庭服务')
    return await res.json()
  }finally{clearTimeout(timer)}
}
function schedule(task){
  const result=queue.then(task)
  queue=result.catch(e=>{status=e.message.includes('配对')?e.message:'已存在本机，等待同步';onChange(false)})
  return result
}
function applyRemote(records){
  let changed=false
  for(const [k,r] of Object.entries(records)){
    if(!state.changed[k]&&r.revision>(state.revs[k]||0)){
      state.revs[k]=r.revision;state.books[k]=r.value;changed=true
    }
  }
  return changed
}
async function flush(){
  for(const k of Object.keys(state.changed)){
    if(state.conflict?.[k])continue
    const value=JSON.parse(JSON.stringify(state.books[k]))
    const result=await api('save',{key:k,value,revision:state.revs[k]||0})
    if(result.current){
      if(JSON.stringify(value)!==JSON.stringify(result.current.value)){
        state.conflict??={};state.conflict[k]=result.current
        persist();onChange(false);continue
      }
    }
    state.revs[k]=result.revision||result.current.revision
    if(JSON.stringify(value)===JSON.stringify(state.books[k]))delete state.changed[k]
    persist()
  }
  status=Object.keys(state.conflict||{}).length?'两台设备进度不同，请在家长中心选择':''
}
export function resolveConflict(k,remote){
  const r=state.conflict[k]
  state.revs[k]=r.revision
  if(remote){state.books[k]=r.value;delete state.changed[k]}
  delete state.conflict[k];persist();return refresh()
}
export function save(k,p){
  state.books[k]=p
  if(state.token)state.changed[k]=true
  persist()
  if(state.token)schedule(async()=>{await flush();onChange(false)})
}
export function refresh(){
  if(!state.token)return Promise.resolve()
  return schedule(async()=>{
    await flush()
    const {records}=await api('read',{})
    const updated=applyRemote(records)
    persist();onChange(updated)
  })
}
export function pair(code){
  return schedule(async()=>{
    if(state.token)await flush()
    const r=code?await api('join',{code},null):await api('pair',{initial:state.books})
    if(code){
      const local=state.books
      state.books={};state.revs={};state.conflict={};state.changed={}
      for(const [k,v] of Object.entries(local)){
        if(!r.records[k]||JSON.stringify(v)!==JSON.stringify(r.records[k].value)){
          state.books[k]=v;state.changed[k]=true
          if(r.records[k])state.conflict[k]=r.records[k]
        }
      }
    }
    state.token=r.token;applyRemote(r.records);persist()
    await flush()
    return r.code
  })
}
export function leave(){
  return schedule(async()=>{
    await api('leave',{})
    delete state.token
    state.revs={};state.conflict={};state.changed={};status=''
    persist()
  })
}
