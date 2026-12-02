const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = Number(process.env.PORT) || 3001;
const HOST = '0.0.0.0';
const ROOT_DIR = __dirname;
const STATE_FILE = path.join(ROOT_DIR, 'draw-state.json');

const PARTICIPANT_IDS = ['erick', 'joao', 'leandrinha', 'gui', 'matheus', 'alexandre'];

const FIXED_PAIRINGS = {
  joao: 'erick',
  erick: 'joao',
  leandrinha: 'matheus',
  matheus: 'gui',
  gui: 'alexandre',
  alexandre: 'leandrinha',
};

const STATIC_FILES = {
  '/': { file: 'index.html', type: 'text/html; charset=utf-8' },
  '/index.html': { file: 'index.html', type: 'text/html; charset=utf-8' },
  '/styles.css': { file: 'styles.css', type: 'text/css; charset=utf-8' },
  '/app.js': { file: 'app.js', type: 'application/javascript; charset=utf-8' },
};

function generatePairings() {
  const pairings = {
    joao: 'erick',
    erick: 'joao',
  };

  const remaining = ['leandrinha', 'gui', 'matheus', 'alexandre'];
  let shuffled = [];
  let valid = false;

  while (!valid) {
    shuffled = [...remaining];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    valid = remaining.every((id, index) => shuffled[index] !== id);
  }

  remaining.forEach((id, index) => {
    pairings[id] = shuffled[index];
  });

  return pairings;
}

function isValidState(parsed) {
  if (!parsed || typeof parsed !== 'object') return false;
  if (!parsed.pairings || !Array.isArray(parsed.drawn)) return false;
  if (parsed.pairings.joao !== 'erick' || parsed.pairings.erick !== 'joao') {
    return false;
  }

  const targets = new Set();
  for (const id of PARTICIPANT_IDS) {
    const target = parsed.pairings[id];
    if (!PARTICIPANT_IDS.includes(target) || target === id) return false;
    targets.add(target);
  }

  if (targets.size !== PARTICIPANT_IDS.length) return false;

  for (const id of parsed.drawn) {
    if (!PARTICIPANT_IDS.includes(id)) return false;
  }

  return true;
}

function saveState(state) {
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
}

function loadOrCreateState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (isValidState(parsed)) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Estado salvo inválido, gerando novo sorteio:', err.message);
  }

  const fresh = {
    pairings: { ...FIXED_PAIRINGS },
    drawn: [],
  };
  saveState(fresh);
  return fresh;
}

let state = loadOrCreateState();

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 10 * 1024) {
        reject(new Error('Payload muito grande'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('JSON inválido'));
      }
    });
    req.on('error', reject);
  });
}

function getLanAddresses() {
  const interfaces = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        ips.push(iface.address);
      }
    }
  }
  return ips;
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  // API Endpoints
  if (urlPath === '/api/state' && req.method === 'GET') {
    return sendJson(res, 200, { drawn: state.drawn });
  }

  if (urlPath === '/api/spin' && req.method === 'POST') {
    try {
      const { id } = await readJsonBody(req);
      if (!PARTICIPANT_IDS.includes(id)) {
        return sendJson(res, 400, { error: 'Participante inválido' });
      }
      if (state.drawn.includes(id)) {
        return sendJson(res, 409, { error: 'Esse cria já tirou', drawn: state.drawn });
      }
      state.drawn.push(id);
      saveState(state);
      return sendJson(res, 200, { targetId: state.pairings[id], drawn: state.drawn });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (urlPath === '/api/confirm' && req.method === 'POST') {
    try {
      const { id } = await readJsonBody(req);
      if (!PARTICIPANT_IDS.includes(id)) {
        return sendJson(res, 400, { error: 'Participante inválido' });
      }
      if (!state.drawn.includes(id)) {
        state.drawn.push(id);
        saveState(state);
      }
      return sendJson(res, 200, { drawn: state.drawn });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (urlPath === '/api/reset' && req.method === 'POST') {
    state = {
      pairings: { ...FIXED_PAIRINGS },
      drawn: [],
    };
    saveState(state);
    return sendJson(res, 200, { drawn: state.drawn });
  }

  // Static files (whitelist estrita — bloqueia draw-state.json, server.js, package.json, etc.)
  const staticEntry = STATIC_FILES[urlPath];
  if (staticEntry && (req.method === 'GET' || req.method === 'HEAD')) {
    const filePath = path.join(ROOT_DIR, staticEntry.file);
    try {
      const content = fs.readFileSync(filePath);
      res.writeHead(200, {
        'Content-Type': staticEntry.type,
        'Cache-Control': 'no-store',
      });
      if (req.method === 'HEAD') {
        res.end();
      } else {
        res.end(content);
      }
    } catch {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Erro interno ao ler arquivo');
    }
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Não encontrado');
});

server.listen(PORT, HOST, () => {
  console.log('\n🎄 Amigo Secreto dos Cria — Self-Host ativo!');
  console.log(`   Local:   http://localhost:${PORT}`);
  const lans = getLanAddresses();
  if (lans.length > 0) {
    lans.forEach((ip) => {
      console.log(`   Wi-Fi:   http://${ip}:${PORT}`);
    });
  }
  console.log('   Pressione Ctrl+C para encerrar.\n');
});
