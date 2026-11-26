// Shhh... Who's UNO?  Local-network server. No internet and no npm packages needed.
// Run:  node server.js     Then open the printed address on every phone (same Wi-Fi or hotspot).
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const PORT = Number(process.env.PORT) || 3000;
const NUMS = [0, 2, 3, 4, 5, 6, 7, 8, 9], WIN = 10, MAXP = 11, MINP = 4;

let G = fresh();
const ACODE = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const rcode = (n) => Array.from({ length: n }, () => ACODE[rint(ACODE.length)]).join('');
function fresh() {
  return { phase: 'lobby', code: '', players: [], ownerId: null, round: 0, hostIdx: 0, number: null, imps: [],
    order: [], turn: 0, clueRound: 1, discussAt: 0, votes: {}, result: null, winner: null };
}
const rid = () => crypto.randomBytes(6).toString('hex');
const rint = (n) => crypto.randomInt(n);
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rint(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const host = () => G.players[G.hostIdx];
const active = () => G.players.filter((_, i) => i !== G.hostIdx);
const k = () => (active().length >= 7 ? 2 : 1);

// Hotspot address ranges: Android 192.168.43.x, iPhone 172.20.10.x, Windows 192.168.137.x, Android Wi-Fi Direct 192.168.49.x
const HOTSPOT = [/^192\.168\.43\./, /^172\.20\.10\./, /^192\.168\.137\./, /^192\.168\.49\./];
function urls() {
  const out = [];
  const ifs = os.networkInterfaces();
  for (const n of Object.keys(ifs)) for (const a of ifs[n] || []) {
    if (a.family !== 'IPv4' || a.internal) continue;
    out.push({ url: 'http://' + a.address + ':' + PORT, kind: HOTSPOT.some((r) => r.test(a.address)) ? 'hotspot' : 'wifi' });
  }
  return out.sort((x, y) => (x.kind === 'hotspot' ? 0 : 1) - (y.kind === 'hotspot' ? 0 : 1));
}

// Host code: 12 characters holding the host's IPv4 address, port (3000 to 3031) and lobby code. Joiners type only this.
function hostCode() {
  const u = urls()[0]; if (!u || G.phase !== 'lobby' || !G.code) return '';
  const m = /^http:\/\/(\d+)\.(\d+)\.(\d+)\.(\d+):(\d+)$/.exec(u.url); if (!m) return '';
  const off = Number(m[5]) - 3000; if (off < 0 || off > 31) return '';
  const ip = (BigInt(m[1]) << 24n) | (BigInt(m[2]) << 16n) | (BigInt(m[3]) << 8n) | BigInt(m[4]);
  let lobby = 0n; for (const ch of G.code) lobby = lobby * 32n + BigInt(ACODE.indexOf(ch));
  const chk = (ip + BigInt(off) + lobby) % 8n;
  let v = (((ip << 5n) | BigInt(off)) << 20n | lobby) << 3n | chk, out = '';
  for (let i = 0; i < 12; i++) { out = ACODE[Number(v & 31n)] + out; v >>= 5n; }
  return out;
}

function startRound() {
  G.round++; G.number = null; G.imps = []; G.order = []; G.turn = 0; G.clueRound = 1; G.votes = {}; G.result = null; G.winner = null; G.phase = 'pick';
}
function setOrder() {
  const a = active().map((p) => p.id), s = rint(a.length);
  G.order = a.slice(s).concat(a.slice(0, s)); G.turn = 0;
}
function resetScores() { G.players.forEach((p) => (p.score = 0)); }

function resolve() {
  const act = active(), counts = {};
  act.forEach((p) => (counts[p.id] = 0));
  Object.values(G.votes).forEach((t) => { if (t in counts) counts[t]++; });
  const sorted = act.map((p) => ({ id: p.id, c: counts[p.id] })).sort((a, b) => b.c - a.c);
  const kk = k();
  let out = [];
  const kth = sorted[kk - 1], next = sorted[kk];
  if (kth && kth.c > 0 && (!next || kth.c > next.c)) out = sorted.slice(0, kk).map((x) => x.id);
  const caught = G.imps.every((i) => out.includes(i));
  const delta = {};
  act.forEach((p) => {
    const isImp = G.imps.includes(p.id);
    if (caught && !isImp) delta[p.id] = 1;
    else if (!caught && isImp && !out.includes(p.id)) delta[p.id] = 2;
  });
  G.players.forEach((p) => { if (delta[p.id]) p.score += delta[p.id]; });
  const top = Math.max(...G.players.map((p) => p.score));
  const leaders = G.players.filter((p) => p.score === top);
  G.winner = top >= WIN && leaders.length === 1 ? leaders[0].id : null;
  G.result = { counts, out, caught, tie: out.length === 0, delta, number: G.number, imps: G.imps.slice(), votes: Object.assign({}, G.votes) };
  G.phase = 'result';
}

function act(p, m) {
  const isOwner = p.id === G.ownerId, isHost = host() && p.id === host().id;
  const bad = (e) => ({ error: e });
  switch (m.t) {
    case 'start':
      if (!isOwner || G.phase !== 'lobby') return bad('Only the lobby owner can start.');
      if (G.players.length < MINP) return bad('Need at least ' + MINP + ' people.');
      resetScores(); G.round = 0; G.hostIdx = 0; startRound(); break;
    case 'kick':
      if (!isOwner || G.phase !== 'lobby' || m.v === G.ownerId) return bad('Not allowed.');
      { const q = G.players.find((x) => x.id === m.v); if (q) { if (q.res) { try { q.res.end(); } catch (e) {} } G.players = G.players.filter((x) => x !== q); } }
      break;
    case 'pick': {
      if (!isHost || G.phase !== 'pick') return bad('Only the host can pick.');
      const n = m.v === 'r' ? NUMS[rint(NUMS.length)] : Number(m.v);
      if (!NUMS.includes(n)) return bad('Pick 0 or 2 to 9.');
      G.number = n; G.imps = shuffle(active().map((x) => x.id)).slice(0, k()); setOrder(); G.phase = 'clues'; break;
    }
    case 'next':
      if (!isHost || G.phase !== 'clues') return bad('Not now.');
      if (G.turn < G.order.length - 1) G.turn++; else { G.phase = 'discuss'; G.discussAt = Date.now(); }
      break;
    case 'timer':
      if (!isHost || G.phase !== 'discuss') return bad('Not now.');
      G.discussAt = Date.now(); break;
    case 'second':
      if (!isHost || G.phase !== 'discuss' || G.clueRound >= 2) return bad('Not now.');
      G.clueRound = 2; setOrder(); G.phase = 'clues'; break;
    case 'tovote':
      if (!isHost || G.phase !== 'discuss') return bad('Not now.');
      G.votes = {}; G.phase = 'vote'; break;
    case 'vote': {
      if (G.phase !== 'vote' || isHost) return bad('You cannot vote now.');
      if (m.v === p.id || !active().some((x) => x.id === m.v)) return bad('Pick another active player.');
      G.votes[p.id] = m.v;
      if (active().every((x) => G.votes[x.id])) resolve();
      break;
    }
    case 'reveal':
      if (!isHost || G.phase !== 'vote') return bad('Not now.');
      resolve(); break;
    case 'nextround':
      if (!isHost || G.phase !== 'result') return bad('Not now.');
      if (G.winner) G.phase = 'over'; else { G.hostIdx = (G.hostIdx + 1) % G.players.length; startRound(); }
      break;
    case 'again':
      if (!isOwner || G.phase !== 'over') return bad('Not now.');
      resetScores(); G.round = 0; G.hostIdx = 0; startRound(); break;
    case 'tolobby':
      if (!isOwner || G.phase === 'lobby') return bad('Not now.');
      resetScores(); Object.assign(G, { phase: 'lobby', round: 0, hostIdx: 0, number: null, imps: [], order: [], votes: {}, result: null, winner: null }); break;
    default: return bad('Unknown action.');
  }
  return { ok: true };
}

function view(p) {
  const h = host(), isHost = h && p.id === h.id, inRound = ['clues', 'discuss', 'vote', 'result', 'over'].includes(G.phase) && G.phase !== 'over';
  const v = {
    now: Date.now(), gone: false, phase: G.phase, round: G.round, me: p.id, owner: G.ownerId, hostId: h ? h.id : null,
    players: G.players.map((x) => ({ id: x.id, name: x.name, score: x.score, on: !!x.res })),
    code: G.phase === 'lobby' ? G.code : '', hostCode: hostCode(), urls: G.phase === 'lobby' ? urls() : [], order: G.order, turn: G.turn, clueRound: G.clueRound, discussAt: G.discussAt,
    voted: Object.keys(G.votes), myVote: G.votes[p.id] || null, winner: G.winner, needed: MINP, max: MAXP, k: G.players.length - 1 >= 7 ? 2 : 1
  };
  if (['clues', 'discuss', 'vote'].includes(G.phase)) {
    if (isHost) { v.number = G.number; v.imps = G.imps; }
    else { const imp = G.imps.includes(p.id); v.role = imp ? 'impostor' : 'normal'; v.card = imp ? 1 : G.number; }
  }
  if (G.phase === 'result' || G.phase === 'over') v.result = G.result;
  return v;
}

function send(p) { if (p.res) { try { p.res.write('data: ' + JSON.stringify(view(p)) + '\n\n'); } catch (e) {} } }
function broadcast() { G.players.forEach(send); }

function body(req) {
  return new Promise((res) => { let d = ''; req.on('data', (c) => { d += c; if (d.length > 1e5) req.destroy(); }); req.on('end', () => { try { res(JSON.parse(d || '{}')); } catch (e) { res({}); } }); });
}
function json(res, code, o) { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); }

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Private-Network': 'true', 'Access-Control-Max-Age': '600' }); return res.end(); }
  const u = new URL(req.url, 'http://x');
  if (req.method === 'GET' && (u.pathname === '/' || u.pathname === '/index.html')) {
    fs.readFile(path.join(__dirname, 'index.html'), (e, d) => {
      if (e) { res.writeHead(500); return res.end('index.html missing'); }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(d);
    });
  } else if (req.method === 'GET' && u.pathname === '/offline.html') {
    fs.readFile(path.join(__dirname, 'offline.html'), (e, d) => {
      if (e) { res.writeHead(404); return res.end('offline.html missing'); }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(d);
    });
  } else if (req.method === 'GET' && u.pathname === '/info') {
    json(res, 200, { open: G.ownerId !== null, phase: G.phase, count: G.players.length, max: MAXP, players: G.players.map((x) => ({ id: x.id, name: x.name, on: !!x.res })) });
  } else if (req.method === 'GET' && u.pathname === '/ping') {
    res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }); res.end('ok');
  } else if (req.method === 'GET' && u.pathname === '/events') {
    const p = G.players.find((x) => x.id === u.searchParams.get('id'));
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    if (!p) { res.write('data: ' + JSON.stringify({ gone: true }) + '\n\n'); return res.end(); }
    if (p.res) { try { p.res.end(); } catch (e) {} }
    p.res = res; res.write('retry: 1500\n\n'); send(p); broadcast();
    req.on('close', () => { if (p.res === res) { p.res = null; broadcast(); } });
  } else if (req.method === 'POST' && u.pathname === '/join') {
    const m = await body(req);
    let name = String(m.name || '').trim().slice(0, 16);
    if (G.phase !== 'lobby') return json(res, 200, { error: 'A game is already running.' });
    if (G.players.length >= MAXP) return json(res, 200, { error: 'The lobby is full (' + MAXP + ').' });
    if (!name) name = 'Player ' + (G.players.length + 1);
    if (m.create) { if (G.ownerId) return json(res, 200, { error: 'A lobby is already open on this server. Join it with its code.' }); }
    else {
      if (!G.ownerId) return json(res, 200, { error: 'No lobby yet. Ask the host to create one.' });
      if (String(m.code || '').trim().toUpperCase() !== G.code) return json(res, 200, { error: 'Wrong lobby code. Check it with the host.' });
    }
    const base = name; let n = 2;
    while (G.players.some((x) => x.name.toLowerCase() === name.toLowerCase())) name = base.slice(0, 13) + ' ' + n++;
    const p = { id: rid(), name, score: 0, res: null };
    G.players.push(p); if (!G.ownerId) { G.ownerId = p.id; G.code = rcode(4); }
    json(res, 200, { id: p.id }); broadcast();
  } else if (req.method === 'POST' && u.pathname === '/act') {
    const m = await body(req), p = G.players.find((x) => x.id === m.id);
    if (!p) return json(res, 200, { error: 'You are not in this game.' });
    const r = act(p, m); json(res, 200, r); if (r.ok) broadcast();
  } else { res.writeHead(404); res.end('Not found'); }
});

setInterval(() => G.players.forEach((p) => { if (p.res) { try { p.res.write(': hb\n\n'); } catch (e) {} } }), 20000);

if (require.main === module) {
  server.listen(PORT, '0.0.0.0', () => {
    console.log("\nShhh... Who's UNO? server is running.\nOpen one of these on every phone (same Wi-Fi or hotspot):");
    const l = urls(); (l.length ? l.map((x) => x.url + (x.kind === 'hotspot' ? '   <- hotspot' : '')) : ['http://localhost:' + PORT]).forEach((x) => console.log('  ' + x));
    console.log('\nThe first person to join becomes the lobby owner and the first host.');
    console.log('Their screen then shows a HOST CODE. Other players only type that code to join.\n');
  });
}
module.exports = { server, reset: () => { G = fresh(); } };
