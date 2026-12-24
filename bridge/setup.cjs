const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const home=os.homedir(),dir=path.join(process.env.LOCALAPPDATA||home,'RSBIM','MD2-Client')
const server=path.join(dir,'server.cjs')
const codex=path.join(process.env.CODEX_HOME||path.join(home,'.codex'),'config.toml')
const agy=path.join(home,'.gemini','config','mcp_config.json')
const skill=path.join(home,'.agents','skills','md2-live','SKILL.md')
const stamp=String(Date.now())
function get(file){return fs.existsSync(file)?fs.readFileSync(file,'utf8'):''}
function write(file,next){
    const old=get(file)
    if(next===old){console.log('Gia configurato:',file);return}
    fs.mkdirSync(path.dirname(file),{recursive:true})
    if(fs.existsSync(file))fs.copyFileSync(file,file+'.bak-'+stamp,fs.constants.COPYFILE_EXCL)
    const tmp=file+'.tmp-'+stamp
    fs.writeFileSync(tmp,next,{flag:'wx',mode:0o600});fs.renameSync(tmp,file)
    console.log('Configurato:',file)
}
function install(){
    if(Number(process.versions.node.split('.')[0])<20)throw Error('Richiesto Node.js 20 o successivo')
    const toml=get(codex),json=JSON.parse(get(agy).replace(/^\uFEFF/,'')||'{}')
    const section='[mcp_servers.md2_rsbim]\ncommand = '+JSON.stringify(process.execPath)+'\nargs = '+JSON.stringify([server,'Codex'])+'\n'
    const entry={command:process.execPath,args:[server,'Antigravity']}
    if((/^\s*\[\s*["']?mcp_servers["']?\s*\.\s*["']?md2_rsbim/m.test(toml)&&!toml.replaceAll('\r\n','\n').includes(section))||/^\s*mcp_servers\s*=/m.test(toml))throw Error('Controllare la configurazione MCP Codex esistente, nessuna modifica eseguita.')
    if(!json||typeof json!=='object'||Array.isArray(json))throw Error('Formato JSON Antigravity inatteso')
    json.mcpServers??={}
    if(typeof json.mcpServers!=='object'||Array.isArray(json.mcpServers))throw Error('Formato MCP Antigravity inatteso')
    if(json.mcpServers.md2_rsbim&&JSON.stringify(json.mcpServers.md2_rsbim)!==JSON.stringify(entry))throw Error('Server MD2 gia presente con impostazioni diverse')
    json.mcpServers.md2_rsbim=entry
    write(server,get(path.join(__dirname,'server.cjs')))
    write(skill,get(path.join(__dirname,'SKILL.md')))
    if(!toml.replaceAll('\r\n','\n').includes(section))write(codex,toml+'\n'+section)
    write(agy,JSON.stringify(json,null,2)+'\n')
    console.log('Riavvia Codex e Antigravity. In MD2 attiva MD2 MCP per ogni progetto.')
}
try{install()}catch(e){console.error('Configurazione interrotta:',e.message);process.exitCode=1}
