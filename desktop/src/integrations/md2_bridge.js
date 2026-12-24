// One local broker per canonical working directory, shared by independent stdio clients.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),net=require('node:net')
const {randomUUID,createHash}=require('node:crypto')
const exec=require('node:util').promisify(require('node:child_process').execFile)
const dir=()=>path.join(process.env.LOCALAPPDATA||os.homedir(),'RSBIM','MD2-Bridge')
const digest=s=>createHash('sha256').update(s).digest('hex').slice(0,32)
const canonical=p=>{const r=fs.realpathSync.native(p);return process.platform==='win32'?r.toLowerCase():r}
const git=async(root,...args)=>(await exec('git',['-C',root,...args],{windowsHide:true,timeout:60000})).stdout.trim()
function check(b,msg){if(!b)throw Error(msg)}
function field(s,n=180){check(typeof s==='string'&&s.trim()&&s.length<=n&&!s.includes('\0'),'Invalid text field');return s}
function start(state,call,notice){
    const base=canonical(state.root), id=randomUUID(), token=randomUUID()+randomUUID()
    const folder=dir(), key=digest(folder+'|'+base)
    fs.mkdirSync(folder,{recursive:true,mode:0o700})
    const endpoint=process.platform==='win32'?'\\\\.\\pipe\\rsbim-md2-'+key:path.join(os.tmpdir(),'md2-'+key+'.sock')
    const file=path.join(folder,id+'.json')
    const leases=new Map()
    let closed=false,queue=Promise.resolve()
    const show=()=>notice([...leases.values()].map(l=>l.agent+' · '+l.id+' · '+l.progress+(l.worktree?' · '+l.worktree:'')))
    function sweep(){for(const [uid,l] of leases)if(l.until<=Date.now()){leases.delete(uid);show()}}
    const timer=setInterval(sweep,30000)
    async function handle({op,args:a={},client,agent}){
        check(!closed,'Disconnected')
        field(client);field(agent)
        const branch=await git(base,'branch','--show-current')
        check(branch===state.branch&&canonical(await git(base,'rev-parse','--show-toplevel'))===base,'Git checkout changed, reopen project')
        const head=await git(base,'rev-parse','HEAD')
        sweep()
        const info={session:id,root:state.root,branch,head,mode:state.mode}
        if(op==='info')return info
        check(a.session===id&&a.branch===branch,'Session/branch mismatch')
        if(op==='diagrams')return call(op,{})
        if(op==='diagram')return call(op,{diagramId:field(a.diagramId)})
        if(op==='architecture'){
            check(state.mode==='write'&&a.allowEffects===true,'Creating a diagram needs write and allowEffects=true')
            return call(op,{json:field(a.json,92000)})
        }
        const board=await call('board',{})
        check(!closed,'Session changed')
        if(op==='board')return {...info,...board,rows:board.rows.filter(r=>!a.column||a.column===r.column).map(r=>{
            const l=leases.get(r.uid)
            return {...r,assigned:l?{agent:l.agent,progress:l.progress,until:new Date(l.until),worktree:l.worktree}:null}
        })}
        if(op==='create'){
            check(state.mode==='write'&&a.allowEffects===true,'Enable write and acknowledge MD² Git/automation effects')
            field(a.title);field(a.type);field(a.column)
            if(a.body)field(a.body,64000)
            return call('create',a)
        }
        const row=board.rows.find(r=>r.uid===field(a.uid))
        check(row,'Unknown card')
        if(op==='read')return call('read',{uid:a.uid})
        const prev=leases.get(a.uid)
        if(op==='claim'){
            check(!prev,'Already claimed')
            check(!board.internalAgents,'Internal MD² agent active')
            const l={client,agent,id:row.id,lease:randomUUID(),until:Date.now()+3600000,progress:'In corso'}
            if(a.isolate===true){
                check(state.mode==='write','Enable write for worktrees')
                const suffix='md2-'+l.lease.slice(0,12)
                const target=path.join(path.dirname(base),path.basename(base)+'-'+suffix)
                await git(base,'worktree','add','-b',suffix,target,head)
                l.worktree=target
            } else check(![...leases.values()].some(x=>!x.worktree),'Shared tree occupied. Use isolate=true')
            check(!closed,'Project changed. Check git worktree list')
            leases.set(a.uid,l); show()
            return {lease:l.lease,root:l.worktree||state.root,head,expires:new Date(l.until),isolated:!!l.worktree}
        }
        check(prev&&prev.client===client&&prev.lease===a.lease,'Missing, expired or foreign lease')
        if(op==='release'){leases.delete(a.uid);show();return {released:true,retainedWorktree:prev.worktree}}
        if(op==='progress'){
            prev.progress=field(a.text,240);prev.until=Date.now()+3600000;show()
            return {expires:new Date(prev.until)}
        }
        check(op==='move'&&state.mode==='write'&&a.allowEffects===true,'Move requires write and allowEffects=true')
        check(row.column===a.from,'Column changed')
        return call('move',a)
    }
    const server=net.createServer(sock=>{
        sock.setTimeout(8000,()=>sock.destroy());sock.on('error',()=>{})
        let buf=''
        sock.setEncoding('utf8')
        function read(chunk){
            buf+=chunk
            if(buf.length>128000)return sock.destroy()
            if(!buf.includes('\n'))return
            sock.off('data',read);sock.setTimeout(0)
            let msg
            try{msg=JSON.parse(buf)}catch{return sock.destroy()}
            if(msg?.token!==token)return sock.destroy()
            const job=queue.then(()=>handle(msg))
            queue=job.catch(()=>{})
            job.then(result=>sock.end(JSON.stringify({result})+'\n'),err=>sock.end(JSON.stringify({error:err.message})+'\n'))
        }
        sock.on('data',read)
    })
    function close(){
        closed=true;clearInterval(timer);leases.clear()
        if(server.listening)server.close()
        fs.rmSync(file,{force:true})
    }
    server.on('error',e=>{close();notice([e.code==='EADDRINUSE'?'Cartella già collegata in un’altra finestra':e.message])})
    server.listen(endpoint,()=>{
        if(closed)return close()
        try{
            if(process.platform!=='win32')fs.chmodSync(endpoint,0o600)
            fs.writeFileSync(file,JSON.stringify({endpoint,token,pid:process.pid}),{mode:0o600})
            show()
        }catch(e){close();notice([e.message])}
    })
    return {close}
}
function attach(win,ipc,trusted){
    const {isTrustedRendererLocation}=require('../shell/renderer_security')
    const wc=win.webContents,pending=new Map()
    let broker
    const valid=e=>e.sender===wc&&e.senderFrame===wc.mainFrame&&isTrustedRendererLocation(e.senderFrame.url,trusted)
    function stop(){
        broker?.close();broker=null
        for(const done of [...pending.values()])done({error:'Disconnected'})
    }
    function onState(e,s){
        if(!valid(e))return
        stop()
        if(!['read','write'].includes(s.mode))return
        const send=(op,args)=>new Promise((resolve,reject)=>{
            const id=randomUUID()
            const timer=setTimeout(()=>done({error:'MD² timeout. Check board before retry'}),15000)
            function done(r){pending.delete(id);clearTimeout(timer);if(r.error)reject(Error(r.error));else resolve(r.result)}
            pending.set(id,done)
            wc.send('rsbim:call',id,{...s,op,args})
        })
        const notify=lines=>{if(!wc.isDestroyed())wc.send('rsbim:call','notice',{op:'notice',lines})}
        try{broker=start(s,send,notify)}catch(err){notify([err.message])}
    }
    function reply(e,id,r){if(valid(e))pending.get(id)?.(r)}
    ipc.on('rsbim:state',onState);ipc.on('rsbim:reply',reply)
    wc.on('did-start-loading',stop)
    wc.once('destroyed',()=>{stop();ipc.off('rsbim:state',onState);ipc.off('rsbim:reply',reply)})
}
module.exports={start,attach}
