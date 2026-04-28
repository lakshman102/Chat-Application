import { useEffect, useRef } from "react";

export interface WsMessage {
  type: string;
  [key: string]: unknown;
}

type Handler = (msg: WsMessage) => void;

export function useWebSocket(enabled: boolean, onMessage: Handler) {
  const handlerRef = useRef(onMessage);
  handlerRef.current = onMessage;

  useEffect(() => {
    if (!enabled) return;
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const url = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(url);

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as WsMessage;
        handlerRef.current(data);
      } catch {
        // ignore
      }
    };

    return () => {
      ws.close();
    };
  }, [enabled]);
}
