// Run from the repository after installing app dependencies.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const ts=require(require.resolve('typescript',{paths:[require('node:path').resolve(__dirname,'..','app')]})),fs=require('node:fs'),vm=require('node:vm')
const root=require('node:path').resolve(__dirname,'..')
test('native renderer adapter, switching branches, unsaved edits and diagram validation',async()=>{
    const source=fs.readFileSync(root+'/app/src/md2_bridge.ts','utf8')
    const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2023}}).outputText
    const api={},pending=new Map()
    let listener,mode,sync,dirty=false,created,latest
    const project={rootPath:'X:/DDD',branch:'dev'}
    const header={id:'F_1',internalId:'uid',status:'to fix',title:'Test'}
    const snapshot={activeCards:[{header,path:'one.md',content:'note'}]}
    const dataService={getState:()=>({project,snapshot,runningAgents:[]}),getConfig:()=>({states:[{state:'ready'}],cardTypes:[{type:'feature'}]}),
        cards:{moveCard:async(_,col)=>{header.status=col},createCard:async()=>({path:'two.md'})}}
    const diagramViewService={open:async()=>{},getIndexSnapshot:()=>({diagrams:{},activePath:['arch']}),bridgeDirty:()=>dirty,
        getCurrentSelectedItemSnapshot:()=>({itemId:'ui'}),createEmptyDiagram:async(_,d)=>{created=d;return {id:'new'}}}
    const port={listen:f=>listener=f,publish:s=>latest=s,reply:(id,r)=>pending.get(id)(r)}
    const services={diagramViewService,dataService,openFilesService:{getSnapshot:()=>({}),getRegisteredDocuments:()=>[]},
        cardPopupService:{getSnapshot:()=>[{kind:'card-details',cardInternalId:'uid'}]},projectSessionService:{getSnapshot:()=>({})},
        parseDiagramData:require(root+'/shared/diagram_data.mjs').parseDiagramData}
    const document={body:{append(){}},createElement(tag){
        const el={style:{},add(){},append(){}}
        if(tag==='select')mode=el
        return el
    }}
    vm.runInNewContext(js,{exports:api,require:()=>services,document,window:{md2LocalBridge:port},Option:class{},setInterval:f=>sync=f})
    api.mountBridge()
    const call=(op,args={})=>new Promise(resolve=>{pending.set(op,resolve);listener(op,{root:'X:/DDD',branch:'dev',op,args})})
    assert.equal(latest.mode,'off')
    mode.value='read';sync()
    assert.equal((await call('board')).result.rows[0].selected,true)
    assert.equal((await call('read',{uid:'uid'})).result.content,'note')
    assert.equal((await call('diagrams')).result.selection.itemId,'ui')
    assert.match((await call('move',{})).error,/Read only/)
    mode.value='write';sync()
    assert.equal((await call('move',{uid:'uid',from:'to fix',column:'ready'})).result.column,'ready')
    assert.equal((await call('create',{title:'B',type:'feature',column:'ready'})).result.created,'two.md')
    const input={title:'DDD',description:'UI and API',nodes:[{id:'ui',label:'UI',role:'input'},{id:'api',label:'API'}],edges:[{id:'e',from:'ui',to:'api',label:'API'}]}
    const arch=()=>call('architecture',{json:JSON.stringify(input)})
    dirty=true
    assert.match((await arch()).error,/save pending/)
    dirty=false
    assert.equal((await arch()).result.id,'new')
    assert.equal(created.meta.legend.length,3)
    input.edges[0].to='missing'
    assert.match((await arch()).error,/Malformed/)
    project.branch='beta';sync()
    assert.equal(latest.mode,'off')
    assert.match((await call('board')).error,/offline/)
})
