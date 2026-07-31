const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const crypto = require('crypto');

const PORT = process.env.PORT || 8080;
const ROOT = process.cwd();
const CONFIG_PATH = path.join(ROOT, 'hikcentral-config.json');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf'
};

const noCache = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  'Pragma': 'no-cache',
  'Expires': '0'
};

// Default configuration
function defaultConfig() {
  return {
    enabled: false,
    baseUrl: 'https://hikcentral.example.com',
    apiPath: '/artemis/api/acs/v1',
    authType: 'basic', // basic | digest | apikey | mock
    username: '',
    password: '',
    apiKey: '',
    apiKeyHeader: 'X-Subject-Token',
    syncIntervalMinutes: 15,
    mockMode: false,
    directionMapping: { entry: ['entry', 'in', 'enter', '1'], exit: ['exit', 'out', 'leave', '2'] }
  };
}

function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      return Object.assign(defaultConfig(), JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')));
    }
  } catch (e) {
    console.error('Failed to load config:', e.message);
  }
  return defaultConfig();
}

function saveConfig(cfg) {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2));
}

let config = loadConfig();

function json(res, data, status = 200) {
  res.writeHead(status, Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, noCache));
  res.end(JSON.stringify(data));
}

function error(res, message, status = 500) {
  json(res, { error: message }, status);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

// Make HTTP request to HikCentral
function requestHikCentral(endpoint, query = {}) {
  return new Promise((resolve, reject) => {
    if (config.mockMode) {
      return resolve(generateMockEvents(query));
    }
    const base = new URL(config.baseUrl);
    const url = new URL(config.apiPath + endpoint, base);
    Object.keys(query).forEach(k => url.searchParams.set(k, query[k]));

    const opts = {
      hostname: url.hostname,
      port: url.port || (url.protocol === 'https:' ? 443 : 80),
      path: url.pathname + url.search,
      method: 'GET',
      rejectUnauthorized: false
    };

    const client = url.protocol === 'https:' ? https : http;

    if (config.authType === 'basic' && config.username) {
      opts.headers = { 'Authorization': 'Basic ' + Buffer.from(config.username + ':' + config.password).toString('base64') };
    } else if (config.authType === 'apikey' && config.apiKey) {
      opts.headers = { [config.apiKeyHeader]: config.apiKey };
    }

    const req = client.request(opts, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          resolve(parsed);
        } catch (e) {
          resolve({ raw: data });
        }
      });
    });

    req.on('error', reject);
    req.setTimeout(30000, () => reject(new Error('HikCentral request timeout')));
    req.end();
  });
}

function generateMockPeople() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><rect width="120" height="120" fill="#e2e8f0"/><circle cx="60" cy="48" r="24" fill="#94a3b8"/><ellipse cx="60" cy="100" rx="36" ry="28" fill="#94a3b8"/></svg>`;
  const photoBase64 = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
  return {
    data: {
      list: [
        { personId: '770707300007', cardNo: '1007', personName: 'Асхат Нурланов', department: 'Отдел продаж', photo: photoBase64 },
        { personId: '880808300008', cardNo: '1008', personName: 'Динара Смагулова', department: 'Бухгалтерия', photo: photoBase64 },
        { personId: '990909300009', cardNo: '1009', personName: 'Марат Есенбаев', department: 'Юридический отдел', photo: photoBase64 }
      ]
    }, code: '0', msg: 'ok'
  };
}

function normalizePerson(p) {
  return {
    personId: p.personId || p.employeeNo || p.certNo || '',
    cardNo: p.cardNo || p.cardNumber || '',
    personName: p.personName || p.employeeName || p.name || '',
    department: p.department || p.deptName || p.orgName || '',
    photo: p.photo || p.photoBase64 || p.photoUrl || ''
  };
}

async function fetchPeopleFromHikCentral() {
  if (config.mockMode) {
    const mock = generateMockPeople();
    return Array.isArray(mock.data.list) ? mock.data.list.map(normalizePerson) : [];
  }
  const response = await requestHikCentral('/person/findList', { pageNo: 1, pageSize: 1000 });
  let list = [];
  if (response && Array.isArray(response.data)) list = response.data;
  else if (response && response.data && Array.isArray(response.data.list)) list = response.data.list;
  else if (response && Array.isArray(response.list)) list = response.list;
  return list.map(normalizePerson).filter(p => p.personName || p.personId);
}

function generateMockEvents(query) {
  const events = [];
  const start = query.startDate || '2026-07-01';
  const end = query.endDate || '2026-07-31';
  const people = [
    { name: 'Багдулат', iin: '800101300001', card: '1001' },
    { name: 'Ергиш Берик', iin: '820202300002', card: '1002' }
  ];
  const s = new Date(start + 'T00:00:00');
  const e = new Date(end + 'T00:00:00');
  for (let d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) {
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (d.getDay() === 0 || d.getDay() === 6) continue;
    people.forEach((p, idx) => {
      const baseHour = 8 + idx;
      events.push({ personName: p.name, personId: p.iin, cardNo: p.card, date: dateStr, time: `${String(baseHour).padStart(2, '0')}:00:00`, eventTime: `${dateStr}T${String(baseHour).padStart(2, '0')}:00:00`, direction: 'entry', deviceName: 'Турникет №1' });
      events.push({ personName: p.name, personId: p.iin, cardNo: p.card, date: dateStr, time: `${String(baseHour + 9).padStart(2, '0')}:00:00`, eventTime: `${dateStr}T${String(baseHour + 9).padStart(2, '0')}:00:00`, direction: 'exit', deviceName: 'Турникет №1' });
    });
  }
  return { data: { list: events }, code: '0', msg: 'ok' };
}

// Normalize event direction
function isEntry(direction) {
  const d = String(direction).toLowerCase();
  return config.directionMapping.entry.some(x => d.includes(x));
}
function isExit(direction) {
  const d = String(direction).toLowerCase();
  return config.directionMapping.exit.some(x => d.includes(x));
}

// Fetch raw events from HikCentral
async function fetchAccessEvents(startDate, endDate) {
  // Common HikCentral Access Control event query parameters
  const query = {
    startTime: startDate + 'T00:00:00',
    endTime: endDate + 'T23:59:59',
    pageNo: 1,
    pageSize: 1000
  };
  // Try common endpoints; user can configure apiPath
  const response = await requestHikCentral('/eventRecord/events', query);
  // HikCentral response shape varies; attempt common wrappers
  let list = [];
  if (Array.isArray(response)) list = response;
  else if (response && Array.isArray(response.data)) list = response.data;
  else if (response && response.data && Array.isArray(response.data.list)) list = response.data.list;
  else if (response && Array.isArray(response.list)) list = response.list;
  return list.map(normalizeEvent).filter(Boolean);
}

function normalizeEvent(ev) {
  // HikCentral event fields vary by version; try common field names
  const dateTime = ev.eventTime || ev.time || ev.recordTime || ev.dateTime || ev.operateTime;
  const dt = new Date(dateTime || '');
  if (isNaN(dt.getTime())) return null;
  const dateStr = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  const timeStr = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
  const direction = ev.inOut || ev.doorInOutState || ev.direction || ev.eventType || '';
  return {
    personName: ev.personName || ev.employeeName || ev.name || '',
    personId: ev.employeeNo || ev.personId || ev.certNo || '',
    cardNo: ev.cardNo || ev.cardNumber || '',
    date: dateStr,
    time: timeStr,
    direction: String(direction).toLowerCase(),
    deviceName: ev.deviceName || ev.doorName || ev.pointName || ''
  };
}

// Aggregate events into timesheet records
function aggregateTimesheet(events) {
  const byPersonDate = {};
  events.forEach(ev => {
    const key = `${ev.personId || ev.cardNo}|${ev.date}`;
    if (!byPersonDate[key]) byPersonDate[key] = [];
    byPersonDate[key].push(ev);
  });

  const records = [];
  Object.values(byPersonDate).forEach(dayEvents => {
    dayEvents.sort((a, b) => a.time.localeCompare(b.time));
    const entries = dayEvents.filter(e => isEntry(e.direction));
    const exits = dayEvents.filter(e => isExit(e.direction));
    if (!entries.length && !exits.length) return;

    const arrival = entries.length ? entries[0].time : '';
    const departure = exits.length ? exits[exits.length - 1].time : '';
    const breaks = [];
    // Detect breaks: exit followed by entry with gap
    for (let i = 0; i < dayEvents.length - 1; i++) {
      const cur = dayEvents[i];
      const next = dayEvents[i + 1];
      if (isExit(cur.direction) && isEntry(next.direction)) {
        const gapMin = (new Date(`2000-01-01T${next.time}:00`).getTime() - new Date(`2000-01-01T${cur.time}:00`).getTime()) / 60000;
        if (gapMin >= 10) {
          breaks.push({ start: cur.time, end: next.time, reason: 'Обед/перерыв' });
        }
      }
    }

    records.push({
      personId: dayEvents[0].personId,
      cardNo: dayEvents[0].cardNo,
      personName: dayEvents[0].personName,
      date: dayEvents[0].date,
      arrival,
      departure,
      breaks,
      source: 'skud'
    });
  });

  return records;
}

// API handlers
async function handleApi(req, res, pathname) {
  if (pathname === '/api/config' && req.method === 'GET') {
    const safe = Object.assign({}, config);
    delete safe.password;
    delete safe.apiKey;
    return json(res, safe);
  }

  if (pathname === '/api/config' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      config = Object.assign(config, body);
      saveConfig(config);
      const safe = Object.assign({}, config);
      delete safe.password;
      delete safe.apiKey;
      return json(res, safe);
    } catch (e) {
      return error(res, 'Invalid JSON');
    }
  }

  if (pathname === '/api/access-events' && req.method === 'GET') {
    if (!config.enabled && !config.mockMode) return error(res, 'Integration disabled', 400);
    try {
      const events = await fetchAccessEvents(req.query.startDate, req.query.endDate);
      return json(res, { events, count: events.length });
    } catch (e) {
      return error(res, e.message);
    }
  }

  if (pathname === '/api/timesheet-sync' && req.method === 'GET') {
    if (!config.enabled && !config.mockMode) return error(res, 'Integration disabled', 400);
    try {
      const events = await fetchAccessEvents(req.query.startDate, req.query.endDate);
      const records = aggregateTimesheet(events);
      return json(res, { records, eventCount: events.length });
    } catch (e) {
      return error(res, e.message);
    }
  }

  if (pathname === '/api/test' && req.method === 'GET') {
    if (!config.enabled && !config.mockMode) return error(res, 'Integration disabled', 400);
    try {
      const result = await requestHikCentral('/eventRecord/events', { pageNo: 1, pageSize: 1 });
      return json(res, { ok: true, response: result });
    } catch (e) {
      return error(res, e.message);
    }
  }

  if (pathname === '/api/people-sync' && req.method === 'GET') {
    if (!config.enabled && !config.mockMode) return error(res, 'Integration disabled', 400);
    try {
      const people = await fetchPeopleFromHikCentral();
      return json(res, { people, count: people.length });
    } catch (e) {
      return error(res, e.message);
    }
  }

  return error(res, 'Not found', 404);
}

// Static file server
function serveStatic(req, res) {
  let url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/') url = '/index.html';
  const filePath = path.join(ROOT, url);

  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403, noCache); res.end('Forbidden'); return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, noCache); res.end('Not found'); return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, Object.assign({ 'Content-Type': MIME[ext] || 'application/octet-stream' }, noCache));
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  const parsed = new URL(req.url, `http://${req.headers.host}`);
  req.query = Object.fromEntries(parsed.searchParams);

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204, noCache); res.end(); return;
  }

  if (parsed.pathname.startsWith('/api/')) {
    handleApi(req, res, parsed.pathname).catch(e => error(res, e.message));
  } else {
    serveStatic(req, res);
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`AS-Connect server running at http://localhost:${PORT} and http://0.0.0.0:${PORT}`);
  console.log(`HikCentral integration: ${config.enabled ? 'enabled' : 'disabled'} (${config.mockMode ? 'mock mode' : config.baseUrl})`);
});
