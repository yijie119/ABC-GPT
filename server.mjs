import {createServer as http} from 'node:http'
import {createServer as https} from 'node:https'
import {readFileSync, mkdirSync, statSync,createReadStream} from 'node:fs'
import {resolve,dirname,extname,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash,randomBytes,randomInt} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {networkInterfaces} from 'node:os'
import {books,fresh,stages} from './public/lesson.mjs'
import {prompts,newPractice} from './public/echo.mjs'

const root=dirname(fileURLToPath(import.meta.url)), pub=resolve(root,'public')
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.mjs':'text/javascript','.webp':'image/webp','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'}
const hash=str=>createHash('sha256').update(str).digest('hex')
const secret=()=>randomBytes(32).toString('hex')
const allowed=(arr,val)=>arr.includes(val)
const validNum=(i,max=999999)=>Number.isSafeInteger(i)&&i>=0&&i<=max
const exact=(data,template)=>data&&typeof data==='object'&&!Array.isArray(data)&&Object.keys(template).sort().join('|')===Object.keys(data).sort().join('|')
const stats=obj=>{
  const required=fresh('train').stats
  return (exact(obj,required)||exact(obj,{...required,repeated:0}))&&Object.values(obj).every(v=>validNum(v))
}
function validPractice(key,data){
  const length=prompts(books[key]).length
  const scores=list=>Array.isArray(list)&&list.length===length&&list.every(n=>n===null||validNum(n,100))
  return exact(data,newPractice(length))&&(data.index===null||validNum(data.index,length-1))
    &&scores(data.voice)&&scores(data.input)
}
export function valid(key,p){
  if(typeof key!=='string'||!Object.hasOwn(books,key))return false
  const shape=fresh(key)
  if(!exact(p,shape)&&!(exact(p,{...shape,echo:null})&&validPractice(key,p.echo)))return false
  return allowed(stages,p.stage)&&validNum(p.page,books[key].pages.length-1)
    &&validNum(p.covered,key==='train'?7:3)
    &&typeof p.clerk==='boolean'&&typeof p.flipped==='boolean'&&allowed(['cake','ice'],p.food)&&allowed([1,2],p.size)
    &&validNum(p.frame,key==='train'?2:1)&&validNum(p.hints,4)&&validNum(p.retry,2)&&validNum(p.rounds)
    &&allowed(key==='train'?['why','color']:p.clerk?['serve','welcome']:['order','ice','cake','thanks'],p.turn)
    &&stats(p.stats)&&(p.previous===null||stats(p.previous))
}
export function makeServer(file=':memory:',tls){
  const db=new DatabaseSync(file)
  db.exec(`
    CREATE TABLE IF NOT EXISTS devices(token TEXT PRIMARY KEY, family TEXT);
    CREATE TABLE IF NOT EXISTS codes(code TEXT PRIMARY KEY,family TEXT UNIQUE,expires INTEGER);
    CREATE TABLE IF NOT EXISTS progress(family TEXT, book TEXT, revision INTEGER, data TEXT, PRIMARY KEY(family,book));
  `)
  const quotas=new Map()
  function permit(ip){
    const now=Date.now()
    if(quotas.size>5000)for(const [k,v] of quotas)if(v.until<now)quotas.delete(k)
    let entry=quotas.get(ip)
    if(!entry||entry.until<now)quotas.set(ip,entry={until:now+60000,count:0})
    return ++entry.count<=20
  }
  const getFamily=token=>db.prepare('SELECT family FROM devices WHERE token=?').get(hash(token))?.family
  function enroll(family){
    const token=secret()
    db.prepare('INSERT INTO devices VALUES(?,?)').run(hash(token),family)
    return token
  }
  function state(family){
    return Object.fromEntries(db.prepare('SELECT book,data,revision FROM progress WHERE family=?').all(family)
      .map(r=>[r.book,{revision:r.revision,value:JSON.parse(r.data)}]))
  }
  async function handle(req,res){
    const send=(code,data={})=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))}
    res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    const path=new URL(req.url,'http://localhost').pathname
    if(!path.startsWith('/api/')){
      if(!['GET','HEAD'].includes(req.method))return send(405)
      const target=resolve(pub,'.'+(path==='/'?'/index.html':path))
      const type=types[extname(target)]
      if(!target.startsWith(pub+sep)||!type||!statSync(target,{throwIfNoEntry:false})?.isFile())return send(404)
      res.writeHead(200,{'Content-Type':type,'Cache-Control':path.startsWith('/art/')?'public, max-age=3600':'no-cache'})
      if(req.method==='HEAD')return res.end()
      if(type===types['.html']&&local?.listening&&req.socket.server===server&&req.socket.remoteAddress===req.socket.localAddress){
        const page=readFileSync(target,'utf8')
        return res.end(page.replace('<head>','<head><meta name="mac-voice" content="'+local.address().port+'">'))
      }
      createReadStream(target).on('error',()=>res.destroy()).pipe(res)
      return
    }
    if(req.method!=='POST'||req.headers['content-type']!=='application/json')return send(405)
    if(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)return send(403)
    let raw=''
    for await(const chunk of req){raw+=chunk;if(raw.length>8192)return send(413)}
    const body=JSON.parse(raw)
    if(!body||typeof body!=='object')return send(400)
    const bearer=req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
    let family=bearer&&getFamily(bearer)
    if(bearer&&!family)return send(401)
    if(['join','pair'].includes(path.slice(5))&&!permit(req.socket.remoteAddress))return send(429)
    if(path==='/api/pair'){
      let token=bearer
      if(!family){
        const initial=body.initial??{}
        if(!Object.entries(initial).every(([k,v])=>valid(k,v)))return send(400)
        family=secret()
        token=enroll(family)
        for(const [k,v]of Object.entries(initial))db.prepare('INSERT INTO progress VALUES(?,?,1,?)').run(family,k,JSON.stringify(v))
      }
      db.prepare('DELETE FROM codes WHERE expires<=? OR family=?').run(Date.now(),family)
      let code
      do{code=String(randomInt(10000000,100000000))}while(db.prepare('SELECT 1 FROM codes WHERE code=?').get(hash(code)))
      db.prepare('INSERT INTO codes VALUES(?,?,?)').run(hash(code),family,Date.now()+600000)
      return send(200,{token,code,records:state(family)})
    }
    if(path==='/api/join'){
      if(typeof body.code!=='string'||!/^\d{8}$/.test(body.code))return send(400)
      const row=db.prepare('DELETE FROM codes WHERE code=? AND expires>? RETURNING family').get(hash(body.code),Date.now())
      if(!row)return send(404)
      return send(200,{token:enroll(row.family),records:state(row.family)})
    }
    if(!family)return send(401)
    if(path==='/api/leave'){
      db.prepare('DELETE FROM devices WHERE token=?').run(hash(bearer))
      db.prepare('DELETE FROM codes WHERE family=?').run(family)
      return send(200)
    }
    if(path==='/api/save'){
      const {key,value,revision}=body
      if(!valid(key,value)||!validNum(revision,1e9))return send(400)
      const prior=state(family)[key]
      if((prior?.revision??0)!==revision)return send(409,{current:prior||null})
      db.prepare('REPLACE INTO progress VALUES(?,?,?,?)').run(family,key,revision+1,JSON.stringify(value))
      return send(200,{revision:revision+1})
    }
    if(path==='/api/read')return send(200,{records:state(family)})
    return send(404)
  }
  const handler=(req,res)=>handle(req,res).catch(e=>{if(!res.headersSent)res.writeHead(e instanceof SyntaxError||e instanceof TypeError?400:500);res.end()})
  const server=tls?https(tls,handler):http(handler)
  // Safari allows speech recognition on the Mac's loopback origin, but may
  // hide it on the HTTP LAN address. Share the same handler and database.
  let local
  server.listenOnMac=(port,callback)=>{
    local=http(handler)
    local.once('error',err=>{
      console.error('本机语音地址启动失败，请检查端口。',err.code)
    })
    return local.listen(port,'127.0.0.1',callback)
  }
  server.on('close',()=>{
    if(local?.listening)local.close(()=>db.close())
    else db.close()
  })
  return server
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const dir=resolve(process.env.DATA_DIR||resolve(root,'data'))
  if(dir===pub||dir.startsWith(pub+sep))throw Error('Data directory cannot be inside public')
  mkdirSync(dir,{recursive:true,mode:0o700})
  const tls=process.env.TLS_CERT&&process.env.TLS_KEY?{cert:readFileSync(process.env.TLS_CERT),key:readFileSync(process.env.TLS_KEY)}:null
  const port=Number(process.env.PORT||4317)
  const home=process.argv.includes('--family')
  const lan=Object.entries(networkInterfaces()).filter(([name])=>/^en\d+$/.test(name)).flatMap(([,ips])=>ips)
    .find(ip=>ip.family==='IPv4'&&/^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)/.test(ip.address))?.address
  if(home&&!lan)throw Error('没有找到家庭网络，请先连上家里 Wi-Fi。')
  const host=home?lan:process.env.HOST||'127.0.0.1'
  const address=(tls?'https':'http')+'://'+host+':'+port+'/'
  const server=makeServer(resolve(dir,'family.sqlite'),tls)
  server.on('error',e=>{
    if(e.code!=='EADDRINUSE')throw e
    console.error('端口正在使用中。如果已启动绘本，请打开 '+address)
    process.exitCode=1
  })
  server.listen(port,host,()=>{
    console.log('小芽绘本 '+address)
    if(home){
      console.log('请在同一家庭 Wi-Fi 下用 Safari 打开。保持电脑唤醒，按 Control+C 可停止。')
      if(!tls)server.listenOnMac(port,()=>console.log('这台 Mac 上请用 Safari 打开 http://127.0.0.1:'+port+'/ 进行语音跟读。'))
    }
  })
}
