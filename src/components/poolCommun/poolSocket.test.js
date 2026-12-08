import test from "node:test";
import assert from "node:assert/strict";
import { connectPoolLive, retryDelay } from "./poolSocket.js";

// Un relais de banc : chaque socket ouverte est gardée, le test joue l'ouverture, les messages et la fermeture.
function bench({ ticket = async () => ({ ticket: "t-1" }) } = {}) {
  const sockets = [];
  const delays = [];
  const pending = [];
  const events = { live: [], changes: [] };
  class Socket {
    constructor(url) { this.url = url; this.sent = []; sockets.push(this); }
    send(text) { this.sent.push(JSON.parse(text)); }
    close() { this.closed = true; }
  }
  const stop = connectPoolLive({
    getTicket: ticket,
    onChange: (c) => events.changes.push(c),
    onLive: (v) => events.live.push(v),
    url: "wss://relais.test/ws/pool",
    Socket,
    schedule: (fn, ms) => { delays.push(ms); pending.push(fn); return pending.length; },
    cancel: () => {},
  });
  const settle = () => new Promise((r) => setTimeout(r, 0));
  return { sockets, delays, pending, events, stop, settle };
}

test("la salle s'ouvre sur le ticket et chaque signal demande une relecture", async () => {
  const b = bench();
  await b.settle();
  const s = b.sockets[0];
  assert.equal(s.url, "wss://relais.test/ws/pool");
  s.onopen();
  assert.deepEqual(s.sent, [{ type: "auth", ticket: "t-1" }]);
  s.onmessage({ data: '{"type":"pool_ready"}' });
  s.onmessage({ data: '{"type":"pool_changed"}' });
  s.onmessage({ data: '{"type":"pool_changed","full":true}' });
  s.onmessage({ data: "pas du json" });
  assert.deepEqual(b.events.live, [true]);
  assert.deepEqual(b.events.changes, [{ full: false }, { full: false }, { full: true }]);
});

test("une salle qui tombe se rouvre de plus en plus tard, et le délai repart à zéro au retour", async () => {
  const b = bench();
  await b.settle();
  b.sockets[0].onclose();
  assert.deepEqual(b.events.live, [false]);
  b.pending.shift()();
  await b.settle();
  b.sockets[1].onclose();
  assert.deepEqual(b.delays, [1000, 2000]);
  b.pending.shift()();
  await b.settle();
  b.sockets[2].onmessage({ data: '{"type":"pool_ready"}' });
  b.sockets[2].onclose();
  assert.deepEqual(b.delays, [1000, 2000, 1000]);
});

test("sans ticket, nouvel essai sans ouvrir de salle", async () => {
  const b = bench({ ticket: async () => { throw new Error("503"); } });
  await b.settle();
  assert.equal(b.sockets.length, 0);
  assert.deepEqual(b.delays, [1000]);
  assert.deepEqual(b.events.live, [false]);
});

test("en quittant la page, la salle se ferme et ne se rouvre plus", async () => {
  const b = bench();
  await b.settle();
  const s = b.sockets[0];
  b.stop();
  assert.equal(s.closed, true);
  assert.equal(s.onclose, null);
  assert.deepEqual(b.delays, []);
});

test("le délai plafonne à 30 s", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 9].map(retryDelay), [1000, 2000, 5000, 10000, 30000, 30000]);
});
