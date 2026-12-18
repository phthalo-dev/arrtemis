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
      transport: HttpTransportType.WebSockets | HttpTransportType.LongPolling,
    })
    .withAutomaticReconnect()
    .configureLogging(LogLevel.Warning)
    .build();

  connection.on('receiveMessage', onMessage);
  if (onReconnected) connection.onreconnected(() => onReconnected());
  // A failed initial start is not retried by withAutomaticReconnect; the services poll and the
  // next mount (or page load) will reconnect. Live updates are best-effort.
  connection.start().catch(() => {});

  return { stop: () => connection.stop() };
}
