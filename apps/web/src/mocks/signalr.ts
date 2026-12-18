import { delay, http, HttpResponse, ws } from 'msw';

const RS = '\x1e'; // SignalR JSON protocol record separator
const PING_MS = 10_000;
const EVENT_MS = 20_000;

// The SPA negotiates over HTTP, then upgrades to a WebSocket at `.../messages?id=<token>`.
const hub = ws.link('*/signalr/:service/messages');

interface Conn {
  service: string;
  send: (frame: string) => void;
}
const open = new Set<Conn>();

/** Push a `receiveMessage` invocation to every open connection for `service`. */
export function pushEvent(service: string, message: { name: string; body: unknown }): void {
  const frame = JSON.stringify({ type: 1, target: 'receiveMessage', arguments: [message] }) + RS;
  for (const c of open) if (c.service === service) c.send(frame);
}

export const signalrHandlers = [
  http.post('/signalr/:service/messages/negotiate', async () => {
    await delay(50);
    return HttpResponse.json({
      negotiateVersion: 1,
      connectionId: 'mock-connection',
      connectionToken: 'mock-token',
      availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }],
    });
  }),

  hub.addEventListener('connection', ({ client, params }) => {
    const timers: ReturnType<typeof setInterval>[] = [];
    const conn: Conn = { service: String(params.service), send: (f) => client.send(f) };
    open.add(conn);
    let ready = false;

    client.addEventListener('message', (event) => {
      if (typeof event.data !== 'string') return;
      for (const frame of event.data.split(RS).filter(Boolean)) {
        const msg = JSON.parse(frame) as { protocol?: string; type?: number };
        if (!ready && msg.protocol === 'json') {
          ready = true;
          client.send(`{}${RS}`);
          // The client drops the connection if it hears nothing for 30 s.
          timers.push(setInterval(() => client.send(`{"type":6}${RS}`), PING_MS));
          timers.push(
            setInterval(
              () =>
                client.send(
                  JSON.stringify({
                    type: 1,
                    target: 'receiveMessage',
                    arguments: [{ name: 'movie', body: { action: 'updated' } }],
                  }) + RS,
                ),
              EVENT_MS,
            ),
          );
        } else if (msg.type === 7) {
          client.close();
        }
        // type 6 (client ping) needs no reply.
      }
    });
    client.addEventListener('close', () => {
      open.delete(conn);
      timers.forEach(clearInterval);
    });
  }),
];
