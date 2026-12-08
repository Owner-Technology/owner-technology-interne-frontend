// Pool commun en direct (08/12/2026) : salle « pool » du relais WebSocket, ouverte sur un ticket à usage unique de
// l'API. Le relais ne dit que « le pool a changé » ; la page relit alors l'API, qui garde les règles. Relais ou ticket
// indisponible : nouvel essai de plus en plus espacé, et la page garde sa relecture toutes les 10 s.

export const POOL_WS_URL = "wss://ws.ownertechnology.com/ws/pool";
const RETRY_MS = [1000, 2000, 5000, 10000, 30000];

export function retryDelay(attempt) {
  return RETRY_MS[Math.min(Math.max(0, attempt), RETRY_MS.length - 1)];
}

// Ouvre la salle et la rouvre si elle tombe. `onChange({ full })` à chaque changement, et au retour du direct pour
// rattraper ce qui a été manqué ; `onLive(bool)` quand le direct s'ouvre ou tombe. Renvoie la fonction qui ferme.
export function connectPoolLive({
  getTicket, onChange, onLive,
  url = POOL_WS_URL, Socket = globalThis.WebSocket, schedule = setTimeout, cancel = clearTimeout,
}) {
  let socket = null;
  let timer = null;
  let attempt = 0;
  let stopped = false;

  const retry = () => {
    if (stopped) return;
    onLive(false);
    timer = schedule(open, retryDelay(attempt++));
  };

  async function open() {
    if (stopped) return;
    let ticket;
    try {
      ({ ticket } = await getTicket());
    } catch {
      retry();
      return;
    }
    if (stopped) return;
    try {
      socket = new Socket(url);
    } catch {
      retry();
      return;
    }
    socket.onopen = () => socket.send(JSON.stringify({ type: "auth", ticket }));
    socket.onmessage = (event) => {
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      if (msg.type === "pool_ready") {
        attempt = 0;
        onLive(true);
        onChange({ full: false });
      } else if (msg.type === "pool_changed") {
        onChange({ full: Boolean(msg.full) });
      }
    };
    socket.onclose = () => {
      socket = null;
      retry();
    };
  }

  open();
  return () => {
    stopped = true;
    cancel(timer);
    if (socket) {
      socket.onclose = null;
      socket.close();
    }
  };
}
