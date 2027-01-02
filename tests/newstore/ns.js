// Send one command to a running new-store driver:  node tests/newstore/ns.js <id> look
const [id, cmd, ...args] = process.argv.slice(2), P = require('./people.js')[id]; if (!P){ console.error('unknown person'); process.exit(1); }
const r = require('http').request({host:'127.0.0.1', port:P.port, method:'POST', timeout:60000}, s => { let o = ''; s.on('data', c => o += c); s.on('end', () => console.log(o)); });
r.on('error', e => { console.error('Driver not running for ' + id + ': ' + e.message); process.exit(1); }); r.end(JSON.stringify({cmd, args}));
