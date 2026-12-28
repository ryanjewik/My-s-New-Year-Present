import { isDemo, neon } from "./neon";

/** Said to the other person's scrapbook while both are open. Nothing here is saved. */
export type LiveMessage = { who: string } & (
  | { kind: "here"; page: string }
  | { kind: "cursor"; page: string; x: number; y: number }
  | { kind: "changed" }
  | { kind: "gone" }
);

export interface Line {
  send: (message: LiveMessage) => void;
  close: () => void;
}

const host = import.meta.env.VITE_LIVE_HOST;
const CHANNEL = "/book/live";
/** Logins last a few minutes, so the one we show is renewed more often than that */
const RENEW_EVERY = 4 * 60_000;

/** Opens a live line to the other person, or null where that isn't set up. It reconnects by itself. */
export function openLine(onMessage: (message: LiveMessage) => void): Line | null {
  if (import.meta.env.DEV && isDemo) {
    // Two tabs of the sample version can talk to each other
    const channel = new BroadcastChannel("our-year");
    channel.onmessage = (event) => onMessage(event.data as LiveMessage);
    return { send: (message) => channel.postMessage(message), close: () => channel.close() };
  }
  if (!neon || !host) return null;
  return connect(onMessage);
}

const encode = (value: object) => btoa(JSON.stringify(value)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");

/** AWS AppSync Events over a WebSocket. */
function connect(onMessage: (message: LiveMessage) => void): Line {
  let socket: WebSocket | null = null;
  let authorization = {};
  let closed = false;
  let ready = false;
  let tries = 0;
  let quietFor = 0;
  let [retry, watch]: (ReturnType<typeof setTimeout> | undefined)[] = [];

  async function renew() {
    const { data } = await neon!.auth.getSession();
    if (data.session) authorization = { host, Authorization: data.session.access_token };
    return Boolean(data.session);
  }
  const renewing = setInterval(() => void renew().catch(console.error), RENEW_EVERY);

  function again() {
    ready = false;
    clearTimeout(watch);
    clearTimeout(retry);
    if (closed) return;
    // Longer after each try, and never quite the same for both of us
    retry = setTimeout(() => void open(), Math.min(30_000, 1000 * 2 ** tries++) * (0.5 + Math.random() / 2));
  }
  /** AWS says something every so often. If it stops, the connection is dead even if the browser hasn't noticed. */
  function listenFor() {
    clearTimeout(watch);
    if (quietFor) watch = setTimeout(() => socket?.close(), quietFor);
  }

  async function open() {
    try {
      if (!(await renew()) || closed) return;
    } catch {
      return again();
    }
    const mine = new WebSocket(`wss://${host!.replace(".appsync-api.", ".appsync-realtime-api.")}/event/realtime`, ["aws-appsync-event-ws", `header-${encode(authorization)}`]);
    socket = mine;
    mine.onopen = () => mine.send(JSON.stringify({ type: "connection_init" }));
    mine.onclose = () => mine === socket && again();
    mine.onmessage = (event) => {
      const said = JSON.parse(event.data as string) as { type: string; connectionTimeoutMs?: number; event?: string | string[] };
      listenFor();
      if (said.type === "connection_ack") {
        quietFor = said.connectionTimeoutMs ?? 300_000;
        listenFor();
        mine.send(JSON.stringify({ type: "subscribe", id: crypto.randomUUID(), channel: CHANNEL, authorization }));
      } else if (said.type === "subscribe_success") {
        [ready, tries] = [true, 0];
        waiting.splice(0).forEach(send);
      } else if (said.type === "data") {
        for (const one of [said.event ?? []].flat()) onMessage(JSON.parse(one) as LiveMessage);
      } else if (said.type.endsWith("_error")) {
        console.error("Live line:", said);
        if (!ready) mine.close();
      }
    };
  }

  /** Said before the line was open. Cursors would be out of date by then, so only the rest is kept. */
  const waiting: LiveMessage[] = [];
  function send(message: LiveMessage) {
    if (ready && socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "publish", id: crypto.randomUUID(), channel: CHANNEL, events: [JSON.stringify(message)], authorization }));
    } else if (message.kind !== "cursor" && waiting.length < 5) waiting.push(message);
  }

  void open();
  return {
    send,
    close() {
      closed = true;
      clearInterval(renewing);
      clearTimeout(retry);
      clearTimeout(watch);
      socket?.close();
    },
  };
}
