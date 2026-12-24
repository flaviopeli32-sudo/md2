import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import { PassThrough } from 'node:stream';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const { AgentRunnerService } = require('./agent_runner_service');
const { AntigravityTurn } = require('./antigravity_turn');
const { resolveAgentExecution } = require('./agent_execution');
const { DEFAULT_AGENT_SELECTION } = require('../../../../shared/agent_selection.mjs');

function fakeChild() {
    return Object.assign(new EventEmitter(), {pid: 40, stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough()});
}

describe('Antigravity CLI', () => {
    it('keeps a Codex run and an Antigravity run in separate projects with separate prompts', async () => {
        const root = await mkdtemp(join(tmpdir(), 'md2-multi-'));
        const calls = [];
        const service = new AgentRunnerService({
            executableResolver: { find: async name => name },
            persistConversation: vi.fn(),
            persistConversationCheckpoint: vi.fn(),
            spawn(executable, args, options) {
                const child = fakeChild();
                calls.push({ executable, args, child, cwd: options.cwd });
                return child;
            },
        });
        try {
            const run = async (agent, prompt) => {
                const project = { rootPath: join(root, agent) };
                await mkdir(join(project.rootPath, '.git'), { recursive: true });
                const config = { agentSelection: DEFAULT_AGENT_SELECTION };
                const { command } = resolveAgentExecution(config, { agent }, false);
                return service.run(project, { agent, command, prompt, contextInput: agent + ' history', projectFolder: 'design' }, vi.fn());
            };
            const first = run('codex', 'planner');
            const second = run('antigravity', 'revit\nè');
            await vi.waitFor(() => expect(calls).toHaveLength(2));
            const agy = calls.find(c => c.executable === 'agy');
            const codex = calls.find(c => c.executable === 'codex');
            expect(agy.cwd).toEqual(join(root, 'antigravity'));
            expect(codex.cwd).toEqual(join(root, 'codex'));
            expect(codex.args.at(-1)).toBe('planner');
            expect(agy.args).toEqual(['--input-format', 'stream-json', '--output-format', 'stream-json', '--print-timeout', '30m']);
            expect(JSON.parse(agy.child.stdin.read().toString())).toEqual({event: 'user', message: { content: 'antigravity history\n\n[User]\n\nrevit\nè' }});
            const bytes = Buffer.from('{"event":"result","result":{"response":"città","status":"SUCCESS"}}\n');
            const cut = bytes.indexOf('à') + 1;
            agy.child.stdout.write(bytes.subarray(0, cut));
            agy.child.stdout.write(bytes.subarray(cut));
            agy.child.emit('close', 0);
            codex.child.emit('close', 0);
            const [a,b] = await Promise.all([first,second]);
            expect(a.stdout).not.toContain('città');
            expect(b.stdout).toBe('città');
            expect(a.conversation.id).not.toEqual(b.conversation.id);
        } finally {
            await rm(root, { force: true, recursive: true });
        }
    });
    it('rejects missing results and blocked tools even on a successful CLI exit', () => {
        expect(new AntigravityTurn().finish().error).toBeTruthy();
        const turn = new AntigravityTurn();
        turn.push(Buffer.from('{"step_update":{"tool_info":{"error":{"message":"permission denied"}}}}\n'));
        turn.push(Buffer.from('{"event":"result","result":{"status":"SUCCESS","response":"OK"}}'));
        expect(turn.finish().error).toContain('denied');
    });
});
