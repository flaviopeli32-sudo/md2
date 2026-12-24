# MD² Bridge per Windows x64

## Prima configurazione

1. Salva il lavoro e chiudi le finestre di MD². Installa la versione RSBIM con il ponte. Usa Git e Node.js 20 o successivo nel PATH di Windows.
2. Estrai il pacchetto completo in una cartella normale. Esegui Configura.cmd una volta, senza privilegi di amministratore. Il comando usa Node per copiare il client e la skill, registrare il server MCP nei due programmi e salvare una copia .bak dei file esistenti che cambia. Non installa gli agenti e non usa chiavi API.
3. Riavvia Codex e Antigravity sullo stesso PC con lo stesso utente Windows. Se richiesto abilita md2_rsbim tra i server MCP. Riapri la conversazione che vuoi continuare.
4. In MD² apri una cartella Git locale. In basso a sinistra espandi MD² MCP. Seleziona Lettura e prenotazioni per la prima prova. Ripeti in altre finestre per gli altri progetti. Ad ogni cambio di progetto o branch devi riattivare il ponte.
5. Scrivi nella chat originale “Usa md2-live e md2_sessions. Mostrami progetti, branch, schede To Fix e diagrammi. Non modificare nulla”. Se due finestre hanno nomi simili, specifica il percorso.

## Operazioni

- Selezione. Apri i dettagli della scheda o il documento della scheda. Un semplice passaggio del mouse non seleziona nulla. Salva le modifiche prima di chiedere la lettura.
- Diagrammi. Apri Diagrams. “Leggi il diagramma attivo di DDD e spiegami a cosa serve il nodo selezionato”. Il ponte legge la versione salvata. Per creare una nuova versione abilita Scrittura e chiedi “Analizza frontend e API, crea in MD² un diagramma Architecture con i collegamenti verificati. Conserva gli originali”. La creazione può rendere attivo il nuovo disegno e scaricare la coda dei commit MD² sul repository. I diagrammi originali restano disponibili.
- Lavoro parallelo. In Codex chiedi “Prenota F_1 su DDD dev in un worktree isolato e correggila”. In Antigravity chiedi lo stesso per F_2. Ciascun agente deve lavorare nel percorso restituito. Concedi accesso alle nuove cartelle solo se sono quelle previste. I worktree sono cartelle accanto al repository, ognuna su un branch md2-… dal commit corrente. Modifiche locali non committate, dipendenze e file ignorati non vengono copiati. Le copie restano per revisione, integrazione e pulizia manuali. Nessun merge automatico.
- Stato. Espandi MD² MCP per vedere chi ha prenotato le schede e i messaggi di avanzamento. Sono messaggi inviati dagli agenti, non un monitor dei processi. La prenotazione dura 60 minuti dall'ultimo aggiornamento. Il passaggio di modalità, un cambio di branch o la chiusura della finestra libera le prenotazioni. Non farlo mentre un agente scrive. In caso di riavvio del client controlla prima che il lavoro precedente sia terminato.
- MarkuprPlus. Incolla il percorso della sessione nella scheda. L'agente accede ai file con i propri permessi. Il ponte non registra audio, non trascrive e non trasferisce allegati automaticamente.

## Limiti

La modalità Lettura impedisce al ponte di scrivere sulla bacheca e di creare worktree. I permessi nativi di Codex e Antigravity sui file sono indipendenti. Le prenotazioni coordinano gli agenti che usano il ponte. Non impediscono modifiche manuali, lavori avviati con Run o altri programmi. Non usare Run per la stessa scheda mentre un agente esterno la esegue. Creazioni e spostamenti usano i servizi nativi di MD², comprese le automazioni e le politiche di commit e push. Verifica prima le impostazioni del progetto. Il collegamento è locale, ma i dati letti possono entrare nella conversazione del fornitore AI scelto.

Il canale richiede un client nativo Windows sullo stesso profilo. Un agente solo cloud o WSL senza accesso a Node Windows e alle named pipe non vede automaticamente le sessioni. In assenza di progetti esegui md2_sessions e controlla che la finestra sia attiva, il branch Git coincida, il progetto non sia solo remoto e la stessa copia di lavoro non sia già collegata in un'altra finestra.

## Percorsi e rimozione

- Client in %LOCALAPPDATA%/RSBIM/MD2-Client/server.cjs
- Skill in %USERPROFILE%/.agents/skills/md2-live/SKILL.md
- Configurazione Codex in CODEX_HOME/config.toml o %USERPROFILE%/.codex/config.toml
- Configurazione Antigravity in %USERPROFILE%/.gemini/config/mcp_config.json

Per scollegare spegni il ponte in MD². Per rimuovere il client elimina solo la sezione mcp_servers.md2_rsbim di Codex e la voce mcpServers.md2_rsbim di Antigravity. Rimuovi la cartella della skill e MD2-Client. Conserva gli altri server. Se la configurazione usa un formato personalizzato o JSON con commenti, Configura può fermarsi. Controlla il messaggio prima di modificare i file.

## Verifiche per sviluppatori

Nel repository, node --test bridge/test.cjs esercita i client stdio contro due broker con interfaccia simulata e repository Git temporanei. Per il test del renderer avvia node --test bridge/renderer.test.cjs dopo npm ci --prefix app. Il secondo test usa servizi UI simulati e il vero validatore dei diagrammi.
