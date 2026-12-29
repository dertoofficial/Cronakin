import { appendFile, mkdir, rename, stat } from 'node:fs/promises';
import { join } from 'node:path';

const commands = new Set(['launch', 'summon', 'move', 'climb', 'attack', 'ability', 'counterattack',
  'end', 'estate', 'research', 'deck', 'surrender', 'breach', 'finish', 'error']);
const modes = new Set(['local', 'training', 'online', 'desktop']);
const outcomes = new Set(['ok', 'rejected', 'error', 'blue', 'red', 'draw']);
const errors = new Set(['connection', 'invalid', 'renderer', 'unhandled', 'unresponsive', 'crash', 'screenshot']);

// Serialize only closed vocabularies. Never persist a command, state, URL or exception message.
function encode(event, build) {
  if (!event || !commands.has(event.kind) || !modes.has(event.mode) || !outcomes.has(event.outcome)) return;
  const { kind, mode, round, outcome, error } = event;
  if (!Number.isInteger(round) || round < 0 || round > 40) return;
  return JSON.stringify({ timestamp: new Date().toISOString(), build, kind, round, mode, outcome,
    error: errors.has(error) ? error : null }) + '\n';
}

async function ignoreMissing(action) {
  try { return await action(); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}

export function createJournal({ root, build, maxBytes = 1024 * 1024, archives = 3, onError }) {
  const directory = join(root, 'logs');
  const file = i => join(directory, i ? 'cronakin.' + i + '.jsonl' : 'cronakin.jsonl');
  let bytes, pending = 0, disabled = false, queue = Promise.resolve();
  async function append(line) {
    if (disabled) return;
    if (bytes == null) {
      await mkdir(directory, { recursive: true });
      bytes = (await ignoreMissing(() => stat(file(0))))?.size ?? 0;
    }
    const length = Buffer.byteLength(line);
    if (bytes + length > maxBytes) {
      for (let i = archives; i > 0; i--) {
        await ignoreMissing(() => rename(file(i - 1), file(i)));
      }
      bytes = 0;
    }
    await appendFile(file(0), line, { mode: 0o600 });
    bytes += length;
  }
  return {
    directory,
    get disabled() { return disabled; },
    get busy() { return pending > 0; },
    record(event) {
      if (disabled || pending >= 256) return false;
      const line = encode(event, build);
      if (!line || Buffer.byteLength(line) > maxBytes) return false;
      pending++;
      queue = queue.then(() => append(line)).catch(() => {
        disabled = true;
        onError?.();
      }).finally(() => { pending--; });
      return true;
    },
    flush: () => queue,
  };
}
