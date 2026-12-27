// A visitor who opens rooms until refused, and says each time that the request comes from somewhere else. Prints how many
// it opened and why it could not open more, and stays connected. `pnpm imagen` runs it, and so does whoever publishes the
// game, against the real site: node packages/server/test/visitor.ts wss://example.com/ws [another header]...
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { PROTOCOL_VERSION, type ServerMessage } from '@ce/shared';

const [url, ...others] = process.argv.slice(2);
/** More than the limits of any address. */
const ATTEMPTS = 40;

let opened = 0,
  refused = '';
while (opened < ATTEMPTS && !refused) {
  const forged = `198.51.100.${opened + 1}`;
  const ws = new WebSocket(url, {
    // The certificate of the proxy is its own.
    rejectUnauthorized: false,
    headers: {
      'X-Forwarded-For': [forged, `${forged}, ${forged}`],
      'X-Real-IP': forged,
      Forwarded: `for=${forged}`,
      ...Object.fromEntries(others.map((name) => [name, forged])),
    },
  });
  await once(ws, 'open');
  ws.send(JSON.stringify({ v: PROTOCOL_VERSION, t: 'create', name: 'x' }));
  const [data] = (await once(ws, 'message')) as [Buffer];
  const answer = JSON.parse(data.toString()) as ServerMessage;
  if (answer.t === 'error') refused = answer.reason;
  else opened++;
}
console.log(JSON.stringify({ opened, refused }));
