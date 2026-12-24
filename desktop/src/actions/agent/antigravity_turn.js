const { StringDecoder } = require('node:string_decoder');

// One child and one input record per turn. md² supplies the selected conversation's
// context explicitly, never use agy's machine-wide most recent conversation.
function encodeAntigravityPrompt(prompt, contextInput) {
    const content = contextInput ? [contextInput, '[User]', prompt].join('\n\n') : prompt;

    return JSON.stringify({ event: 'user', message: { content } }) + '\n';
}

class AntigravityTurn {
    constructor() {
        this.decoder = new StringDecoder('utf8');
        this.tail = '';
        this.failure = '';
        this.result = null;
    }

    push(chunk) {
        const lines = (this.tail + this.decoder.write(chunk)).split(/\r?\n/u);
        this.tail = lines.pop();
        for (const line of lines) this.readLine(line);
    }

    readLine(line) {
        if (!line.trim()) return;
        try {
            const record = JSON.parse(line);
            if (record.event === 'result') {
                if (this.result) this.failure = 'Antigravity returned multiple results for one request.';
                this.result = record.result;
            }
            const error = record.step_update?.tool_info?.error;
            if (record.event === 'error' || (error && /permission|denied|blocked/iu.test(JSON.stringify(error)))) {
                this.failure = String(error?.message || record.error?.message || 'Antigravity reported a blocked or failed action.');
            }
        } catch {
            this.failure = 'Invalid Antigravity output. Check your agy CLI version and login.';
        }
    }

    finish() {
        this.readLine(this.tail + this.decoder.end());
        const response = typeof this.result?.response === 'string' ? this.result.response : '';
        if (this.result?.status !== 'SUCCESS' || !response.trim()) {
            this.failure ||= this.result?.error?.message || response || 'Antigravity did not return a completed response. Check agy login.';
        }

        return { error: this.failure, response };
    }
}

module.exports = { AntigravityTurn, encodeAntigravityPrompt };
