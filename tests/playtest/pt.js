// Send one command to a running playtest driver and print what the persona now sees.
//   node tests/playtest/pt.js <persona> look
//   node tests/playtest/pt.js <persona> tap 12            (or tap "Clock in")
//   node tests/playtest/pt.js <persona> type 4 Jane Doe
//   node tests/playtest/pt.js <persona> note stuck "Could not find where to log an expense"
const http = require('http');
const [id, cmd, ...args] = process.argv.slice(2);
const P = require('./personas.js')[id]; if (!P) { console.error('unknown persona'); process.exit(1); }
const req = http.request({host:'127.0.0.1', port:Number(process.env.PT_PORT || P.port), method:'POST', timeout:60000}, res => { let s = ''; res.on('data', c => s += c); res.on('end', () => console.log(s)); });
req.on('error', e => { console.error('Driver not running for ' + id + ' (' + e.message + '). Start it: node tests/playtest/driver.js ' + id); process.exit(1); });
req.end(JSON.stringify({cmd, args}));
