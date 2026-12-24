import { diagramViewService as view } from './services/diagrams/diagram_view_service'
import { parseDiagramData } from './services/diagrams/diagram_data'
import { dataService as data } from './services/data/data_service'
import { cardPopupService } from './services/card_popup_service'
import { projectSessionService as session } from './services/project/project_session_service'
import { openFilesService } from './services/open_files_service'

type Request = { op: string, root: string, branch: string, args: Record<string,string>, lines?: string[] }
type Port = {
    publish(value: unknown): void
    listen(fn: (id: string, msg: Request) => void): void
    reply(id: string, value: unknown): void
}
export function mountBridge() {
    const port: Port | undefined = (window as Window & {md2LocalBridge?:Port}).md2LocalBridge
    if (!port) return
    const box = document.createElement('details')
    box.style.cssText = 'position:fixed;bottom:40px;left:12px;z-index:1250;background:#11283c;color:white;border:1px solid #547593;border-radius:10px;padding:8px 12px;font:13px system-ui;max-width:440px;box-shadow:0 3px 12px #0002'
    const title = document.createElement('summary')
    title.style.cursor = 'pointer'
    const mode = document.createElement('select')
    mode.add(new Option('Disattivato','off'))
    mode.add(new Option('Lettura e prenotazioni','read'))
    mode.add(new Option('Lettura, modifiche e worktree','write'))
    const log = document.createElement('div')
    log.style.cssText = 'white-space:pre-wrap;max-height:34vh;overflow:auto;overflow-wrap:anywhere'
    const note = document.createElement('p')
    note.textContent = 'Le modifiche seguono le regole Git e le automazioni di MD². Disattivando il ponte perdi le prenotazioni.'
    box.append(title,mode,note,log)
    document.body.append(box)
    let last = '', key = '', count = 0
    function sync() {
        const p = data.getState().project
        const current = JSON.stringify([p?.rootPath,p?.branch])
        if (key !== current) { mode.value = 'off'; key=current; log.textContent=''; count=0 }
        const ok = !!p?.rootPath && !!p.branch && !!data.getState().snapshot && !session.getSnapshot().isLoading
        mode.disabled = !ok
        const state = {root:p?.rootPath,branch:p?.branch,mode:ok?mode.value:'off'}
        title.textContent = 'MD² MCP · '+(!ok?'Apri progetto locale':state.mode==='off'?'Off':state.mode==='write'?'Scrittura':'Lettura') + (count?' · '+count:'')
        const next = JSON.stringify(state)
        if (next !== last) { last=next; port!.publish(state) }
        return state
    }
    mode.onchange=sync
    sync()
    setInterval(sync,900)
    async function run(req:Request) {
        const state=sync()
        if (req.op==='notice') {
            log.textContent=(req.lines??[]).join('\n')
            count=req.lines?.length??0
            return
        }
        if (state.mode==='off'||state.root!==req.root||state.branch!==req.branch) throw Error('Project changed or offline')
        const {snapshot,runningAgents}=data.getState()
        const cfg=data.getConfig()
        if (!snapshot||!cfg) throw Error('Loading')
        if (['diagrams','diagram','architecture'].includes(req.op)) {
            await view.open()
            if (data.getState().project?.rootPath!==req.root||sync().branch!==req.branch) throw Error('Session changed')
            const index=view.getIndexSnapshot()
            if (req.op==='diagrams') return {current:index.activePath.at(-1),selection:view.getCurrentSelectedItemSnapshot(),unsaved:view.bridgeDirty(),diagrams:Object.values(index.diagrams)}
            if (req.op==='diagram') return {...await view.bridgeRead(req.args.diagramId),savedVersion:true,editorDirty:view.bridgeDirty()}
            if (mode.value!=='write'||session.isReadOnly||view.bridgeDirty()) throw Error('Enable writes and save pending diagram edits first')
            const input=JSON.parse(req.args.json)
            if (!input.meta) {
                const roles = new Set<string>(), kinds = new Set<string>()
                for (const n of input.nodes) { n.role??='backend'; roles.add(n.role); n.legendEntryId='role-'+n.role }
                for (const e of input.edges) { e.kind??='connection'; kinds.add(e.kind); e.legendEntryId='edge-'+e.kind }
                const legend=[...[...roles].map(role=>({id:'role-'+role,label:role,role})),...[...kinds].map(kind=>({id:'edge-'+kind,label:kind,kind,useLabelAsDefault:false}))]
                input.meta={version:3,type:'architecture',title:input.title,description:input.description,legend}
            }
            const diagram=parseDiagramData(JSON.stringify(input))
            if (diagram.meta.type!=='architecture') throw Error('Expected architecture')
            const {title,description}=diagram.meta
            return view.createEmptyDiagram({id:'architecture',label:'Architecture',type:'architecture',title,description},diagram)
        }
        const cards=snapshot.activeCards
        const top=cardPopupService.getSnapshot().at(-1)
        const doc=openFilesService.getSnapshot().activeDocument
        const selected=top?.kind==='card-details'?top.cardInternalId:top?.kind==='action'?(top.context as {cardInternalId?:string}).cardInternalId:(doc?.kind==='card'?doc.getObject().header.internalId:null)
        const columns=cfg.states.map(s=>s.state)
        const types=cfg.cardTypes.map(t=>t.type)
        const a=req.args
        const rows=cards.map(({header:h,path})=>({id:h.id,uid:h.internalId,title:h.title,column:h.status,path,selected:!!selected&&h.internalId===selected}))
        if (req.op==='board') return {columns,types,rows,internalAgents:runningAgents.length,pushMode:cfg.pushMode}
        const index=rows.findIndex(x=>x.uid===a.uid)
        const card=cards[index]
        if (card&&openFilesService.getRegisteredDocuments().some(d=>d.path===card.path&&d.dirty)) throw Error('Save card in MD² first')
        if (req.op==='read'&&card) return {...rows[index],content:card.content,references:card.header.references}
        if (state.mode!=='write'||session.isReadOnly) throw Error('Read only')
        if (!columns.includes(a.column)||a.column==='archived') throw Error('Invalid column')
        if (req.op==='create'&&types.includes(a.type)) {
            const file=await data.cards.createCard({title:a.title,body:a.body||'',type:a.type},a.column)
            return {created:file.path,save:'MD² queue'}
        }
        if (req.op==='move'&&card&&card.header.status===a.from) {
            if (a.from===a.column) return {unchanged:true}
            await data.cards.moveCard(card.path,a.column,cards.filter(c=>c.header.status===a.column).length)
            return {moved:a.uid,column:a.column,save:'MD² queue'}
        }
        throw Error('Stale card, invalid type or operation')
    }
    port.listen((id,req)=>void run(req).then(result=>port.reply(id,{result}),e=>port.reply(id,{error:String(e)})))
}
