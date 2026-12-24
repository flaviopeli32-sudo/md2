const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawn,execFileSync}=require('node:child_process')
const {start}=require('../desktop/src/integrations/md2_bridge.js')
function client(name,t){
    const child=spawn(process.execPath,[path.join(__dirname,'server.cjs'),name],{stdio:['pipe','pipe','inherit']})
    t.after(()=>child.kill())
    let id=0
    const requests=new Map()
    require('node:readline').createInterface({input:child.stdout}).on('line',line=>{
        const msg=JSON.parse(line)
        requests.get(msg.id)(msg.result);requests.delete(msg.id)
    })
    function send(method,params){
        return new Promise(resolve=>{
            requests.set(++id,resolve)
            child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n')
        })
    }
    return async (op,args={})=>{
        if(op==='initialize')return send(op,{protocolVersion:'2025-06-18'})
        if(op==='tools/list')return send(op,{})
        const r=await send('tools/call',{name:'md2_'+op,arguments:args})
        if(r.isError)throw Error(r.content[0].text)
        return JSON.parse(r.content[0].text)
    }
}
test('two stdio clients, two windows, competing leases and isolated Git branches',{timeout:30000},async t=>{
    const temp=fs.mkdtempSync(path.join(os.tmpdir(),'md2-test-'))
    process.env.LOCALAPPDATA=temp
    const brokers=[],progress=[]
    t.after(()=>{brokers.forEach(b=>b.close());fs.rmSync(temp,{recursive:true,force:true})})
    for(const name of ['DDD demo','Tracker']){
        const root=path.join(temp,name)
        fs.mkdirSync(root)
        execFileSync('git',['init','-q','-b','dev',root])
        execFileSync('git',['-C',root,'-c','user.name=Test','-c','user.email=test@example.org','commit','-qm','Initial','--allow-empty'])
        const rows=['1','2'].map(uid=>({uid,id:'F_'+uid,column:'to fix',selected:uid==='1'}))
        brokers.push(start({root,branch:'dev',mode:name==='Tracker'?'read':'write'},async(op,a)=>{
            if(op==='board')return {rows,internalAgents:0}
            if(op==='diagrams')return {current:'a'}
            if(op==='diagram')return {id:a.diagramId}
            if(op==='architecture')return {created:JSON.parse(a.json).title}
            if(op==='read')return {content:name}
            if(op==='create'){rows.push(a);return {created:true}}
            if(op==='move'){rows.find(r=>r.uid===a.uid).column=a.column;return {moved:a.uid}}
            throw Error(op)
        },lines=>progress.push(lines)))
    }
    const c=client('Codex',t),g=client('Antigravity',t)
    assert.equal((await c('initialize')).serverInfo.name,'rsbim-md2')
    assert.equal((await g('tools/list')).tools.length,11)
    let list=await c("sessions")
    for(let i=0;i<20&&list.length<2;i++){await new Promise(r=>setTimeout(r,100));list=await c("sessions")}
    assert.equal(list.length,2)
    const args=(name)=>({session:list.find(r=>r.root.endsWith(name)).session,branch:'dev'})
    const d=args('DDD demo'),b=args('Tracker'),one={...d,uid:'1'},two={...d,uid:'2'}
    assert.equal((await g('diagrams',d)).current,'a')
    assert.equal((await c('diagram',{...d,diagramId:'a'})).id,'a')
    const diagram={allowEffects:true,json:JSON.stringify({title:'System'})}
    await assert.rejects(c('architecture',{...b,...diagram}),/write/)
    assert.equal((await c('architecture',{...d,...diagram})).created,'System')
    assert.equal((await g('board',d)).rows[0].selected,true)
    assert.equal((await c('read',{...b,uid:'1'})).content,'Tracker')
    await assert.rejects(c('board',{...d,branch:'beta'}),/mismatch/)
    const lease=await c('claim',one)
    const key={...one,lease:lease.lease}
    await assert.rejects(g('claim',one),/claimed/)
    await assert.rejects(g('release',key),/foreign/)
    await assert.rejects(g('claim',two),/occupied/)
    const isolated=await g('claim',{...two,isolate:true})
    assert.notEqual(isolated.root,lease.root)
    fs.writeFileSync(path.join(isolated.root,'change'),'only here')
    assert.equal(fs.existsSync(path.join(lease.root,'change')),false)
    await c('progress',{...key,text:'Testing'})
    assert.match(progress.at(-1)[0],/Testing/)
    const change={...key,column:'ready',from:'to fix',allowEffects:true}
    await assert.rejects(c('move',{...change,from:'new'}),/changed/)
    await c('move',change)
    assert.equal((await g('board',{...d,column:'ready'})).rows.length,1)
    const draft={column:'new',type:'feature',title:'Prova',allowEffects:true}
    await assert.rejects(g('create',{...b,...draft}),/write/)
    assert.equal((await g('create',{...d,...draft})).created,true)
    await c('release',key)
    await g('release',{...two,lease:isolated.lease})
    const race=await Promise.allSettled([c('claim',one),g('claim',one)])
    assert.equal(race.filter(r=>r.status==='fulfilled').length,1)
    brokers[0].close()
    assert.equal((await c('sessions')).length,1)
})
