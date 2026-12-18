import {
  HttpTransportType,
  HubConnectionBuilder,
  LogLevel,
  type HubConnection,
} from '@microsoft/signalr';
import { basePath } from '../api/basePath.js';

export type ArrLiveService = 'radarr' | 'sonarr' | 'prowlarr';
export interface ArrMessage {
  name: string;
  body: { action: string; resource?: unknown };
}

/**
 * Connects to arrtemis' proxied SignalR hub for one *arr service. The browser sends no token:
 * the server negotiates and injects `access_token` on the upgrade. `onReconnected` fires after
 * an automatic reconnect, when events may have been missed.
 */
export function connectArrHub(
  service: ArrLiveService,
  onMessage: (m: ArrMessage) => void,
  onReconnected?: () => void,
): { stop(): Promise<void> } {
  const connection: HubConnection = new HubConnectionBuilder()
    .withUrl(`${basePath()}/signalr/${service}/messages`, {
      // WebSockets only: a long poll is held open for up to 100 s, past the proxy's 30 s
      // header timeout, and would fail every cycle.
      transport: HttpTransportType.WebSockets,
    })
    .withAutomaticReconnect()
    .configureLogging(LogLevel.Warning)
    .build();

  connection.on('receiveMessage', onMessage);
  if (onReconnected) connection.onreconnected(() => onReconnected());

  // `withAutomaticReconnect` only covers drops after a successful start, so retry the initial
  // start ourselves with capped exponential backoff (1 s, 2 s, 4 s ... 30 s).
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  const attempt = () => {
    if (stopped) return;
    connection.start().then(
      () => {
        // Events were missed while we were offline.
        if (failures > 0 && !stopped) onReconnected?.();
      },
      () => {
        if (stopped) return;
        timer = setTimeout(attempt, Math.min(1000 * 2 ** failures, 30_000));
        failures += 1;
      },
    );
  };
  attempt();

  return {
    stop: () => {
      stopped = true;
      clearTimeout(timer);
      return connection.stop();
    },
  };
}
