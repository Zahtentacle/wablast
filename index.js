const { default: makeWASocket, DisconnectReason, useMultiFileAuthState } = require('@whiskeysockets/baileys');
const express = require('express');
const fs = require('fs');

const app = express();
app.use(express.json());

let contacts = [];
let blastLog = [];
let blastStatus = { running: false, total: 0, sent: 0, failed: 0, current: '' };
let waSocket = null;
let isConnected = false;

if (fs.existsSync('contacts.json')) contacts = JSON.parse(fs.readFileSync('contacts.json'));
if (fs.existsSync('log.json')) blastLog = JSON.parse(fs.readFileSync('log.json'));

function saveContacts() { fs.writeFileSync('contacts.json', JSON.stringify(contacts, null, 2)); }
function saveLog() { fs.writeFileSync('log.json', JSON.stringify(blastLog, null, 2)); }

async function connectWA() {
  const { state, saveCreds } = await useMultiFileAuthState('auth');
  const sock = makeWASocket({ auth: state, printQRInTerminal: true });
  sock.ev.on('creds.update', saveCreds);
  sock.ev.on('connection.update', ({ connection, lastDisconnect }) => {
    if (connection === 'open') {
      isConnected = true;
      waSocket = sock;
      console.log('✅ WA Terhubung!');
    }
    if (connection === 'close') {
      isConnected = false;
      const reconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
      console.log('❌ Terputus. Reconnect:', reconnect);
      if (reconnect) setTimeout(connectWA, 3000);
    }
  });
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function buildMessage(template, c) {
  return template
    .replace(/\{nama\}/gi, c.nama || '')
    .replace(/\{id\}/gi, c.id || '-')
    .replace(/\{produk\}/gi, c.produk || '-');
}

async function runBlast(list, template, delayMs) {
  blastStatus = { running: true, total: list.length, sent: 0, failed: 0, current: '' };
  for (let i = 0; i < list.length; i++) {
    if (!blastStatus.running) break;
    const c = list[i];
    blastStatus.current = c.nama;
    try {
      const nomor = c.nomor.replace(/\D/g, '');
      const jid = (nomor.startsWith('0') ? '62' + nomor.slice(1) : nomor) + '@s.whatsapp.net';
      await waSocket.sendMessage(jid, { text: buildMessage(template, c) });
      blastStatus.sent++;
      blastLog.unshift({ nama: c.nama, nomor: c.nomor, status: 'Terkirim', waktu: new Date().toLocaleString('id-ID') });
      console.log(`✅ [${i+1}/${list.length}] ${c.nama}`);
    } catch (e) {
      blastStatus.failed++;
      blastLog.unshift({ nama: c.nama, nomor: c.nomor, status: 'Gagal', waktu: new Date().toLocaleString('id-ID') });
      console.log(`❌ [${i+1}/${list.length}] GAGAL: ${c.nama}`);
    }
    saveLog();
    if (i < list.length - 1) await sleep(delayMs);
  }
  blastStatus.running = false;
  blastStatus.current = '';
  console.log(`\n🎉 Selesai! Terkirim: ${blastStatus.sent}, Gagal: ${blastStatus.failed}`);
}

app.get('/api/status', (req, res) => res.json({ connected: isConnected, blast: blastStatus }));
app.get('/api/contacts', (req, res) => res.json(contacts));
app.post('/api/contacts', (req, res) => {
  contacts = req.body;
  saveContacts();
  res.json({ ok: true, total: contacts.length });
});
app.get('/api/log', (req, res) => res.json(blastLog.slice(0, 100)));
app.post('/api/blast/start', async (req, res) => {
  if (!isConnected) return res.json({ ok: false, msg: 'WA belum terhubung' });
  if (blastStatus.running) return res.json({ ok: false, msg: 'Blast sedang berjalan' });
  const { template, delay } = req.body;
  if (!template) return res.json({ ok: false, msg: 'Template kosong' });
  res.json({ ok: true, total: contacts.length });
  runBlast(contacts, template, (delay || 35) * 1000);
});
app.post('/api/blast/stop', (req, res) => { blastStatus.running = false; res.json({ ok: true }); });
app.delete('/api/log', (req, res) => { blastLog = []; saveLog(); res.json({ ok: true }); });

app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="id"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>WA Blast</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:sans-serif;background:#0f172a;color:#e2e8f0;min-height:100vh}
.hdr{background:#1e293b;padding:14px 16px;display:flex;align-items:center;gap:10px;border-bottom:1px solid #334155}
.hdr h1{font-size:16px}
.dot{width:11px;height:11px;border-radius:50%;background:#ef4444}
.dot.on{background:#22c55e;animation:p 1.5s infinite}
@keyframes p{0%,100%{opacity:1}50%{opacity:.4}}
.con{padding:14px;max-width:560px;margin:0 auto}
.card{background:#1e293b;border-radius:10px;padding:14px;margin-bottom:14px;border:1px solid #334155}
.card h2{font-size:11px;color:#94a3b8;text-transform:uppercase;letter-spacing:1px;margin-bottom:10px}
.stats{display:flex;gap:10px;margin-bottom:14px}
.stat{flex:1;background:#0f172a;border-radius:8px;padding:10px;text-align:center}
.stat .n{font-size:26px;font-weight:bold;color:#38bdf8}
.stat .l{font-size:10px;color:#64748b;margin-top:3px}
textarea{width:100%;background:#0f172a;border:1px solid #334155;border-radius:8px;color:#e2e8f0;padding:10px;font-size:14px;resize:vertical;min-height:90px}
input[type=number]{width:100%;background:#0f172a;border:1px solid #334155;border-radius:8px;color:#e2e8f0;padding:9px;font-size:14px;margin-top:6px}
label{font-size:12px;color:#94a3b8;display:block;margin-top:10px}
.btn{width:100%;padding:13px;border:none;border-radius:9px;font-size:15px;font-weight:bold;cursor:pointer;margin-bottom:8px}
.gs{background:#22c55e;color:#000}
.st{background:#ef4444;color:#fff}
.up{background:#3b82f6;color:#fff}
.cl{background:#475569;color:#fff;font-size:12px;padding:9px}
.hint{font-size:11px;color:#64748b;margin-top:5px}
.pb{background:#0f172a;border-radius:6px;height:10px;overflow:hidden;margin:8px 0}
.pf{height:100%;background:#22c55e;transition:width .5s;border-radius:6px}
.cur{font-size:12px;color:#38bdf8;margin-top:5px}
.li{display:flex;justify-content:space-between;align-items:center;padding:9px 0;border-bottom:1px solid #1e293b;font-size:12px}
.li:last-child{border:none}
.badge{padding:2px 7px;border-radius:20px;font-size:10px;font-weight:bold}
.ok{background:#14532d;color:#22c55e}
.fail{background:#450a0a;color:#ef4444}
</style></head><body>
<div class="hdr"><div class="dot" id="dot"></div><h1>🚀 WA Blast Dashboard</h1><span id="ws" style="font-size:12px;color:#64748b;margin-left:auto">Mengecek...</span></div>
<div class="con">
<div class="stats">
  <div class="stat"><div class="n" id="st">0</div><div class="l">Kontak</div></div>
  <div class="stat"><div class="n" id="ss" style="color:#22c55e">0</div><div class="l">Terkirim</div></div>
  <div class="stat"><div class="n" id="sf" style="color:#ef4444">0</div><div class="l">Gagal</div></div>
</div>
<div class="card" id="pc" style="display:none"><h2>📡 Blast Berjalan</h2><div class="pb"><div class="pf" id="pf" style="width:0"></div></div><div class="cur" id="cur"></div></div>
<div class="card"><h2>Upload Kontak Excel</h2>
<input type="file" id="fi" accept=".xlsx,.csv" style="display:none" onchange="upload(this)">
<button class="btn up" onclick="document.getElementById('fi').click()">📂 Pilih File Excel</button>
<div class="hint" id="uh">Kolom wajib: nama, nomor — opsional: id, produk</div></div>
<div class="card"><h2>Template Pesan</h2>
<textarea id="tmpl" placeholder="Halo {nama}, ID kamu {id}, produk: {produk}. Kami ingin menginformasikan..."></textarea>
<div class="hint">Gunakan: {nama} {id} {produk}</div>
<label>Jeda antar pesan (detik)</label>
<input type="number" id="delay" value="35" min="10" max="300"></div>
<button class="btn gs" onclick="start()">▶️ MULAI BLAST</button>
<button class="btn st" onclick="stop()">⏹ STOP</button>
<div class="card" style="margin-top:14px"><h2>Log Pengiriman</h2>
<div id="log"><div style="color:#64748b;font-size:12px">Belum ada data</div></div>
<br><button class="btn cl" onclick="clrLog()">🗑 Hapus Log</button></div>
</div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"></script>
<script>
let contacts=[];
async function ref(){
  try {
    const r=await fetch('/api/status').then(r=>r.json());
    document.getElementById('dot').className='dot'+(r.connected?' on':'');
    document.getElementById('ws').textContent=r.connected?'✅ WA Terhubung':'❌ Belum Terhubung';
    document.getElementById('st').textContent=r.blast.total||contacts.length;
    document.getElementById('ss').textContent=r.blast.sent||0;
    document.getElementById('sf').textContent=r.blast.failed||0;
    const pc=document.getElementById('pc');
    if(r.blast.running){
      pc.style.display='block';
      const p=r.blast.total?Math.round(r.blast.sent/r.blast.total*100):0;
      document.getElementById('pf').style.width=p+'%';
      document.getElementById('cur').textContent='Mengirim ke: '+r.blast.current;
    } else pc.style.display='none';
  } catch(e) {}
}
async function loadLog(){
  try {
    const logs=await fetch('/api/log').then(r=>r.json());
    const el=document.getElementById('log');
    if(!logs.length){el.innerHTML='<div style="color:#64748b;font-size:12px">Belum ada data</div>';return;}
    el.innerHTML=logs.map(l=>'<div class="li"><div><div style="font-weight:bold">'+l.nama+'</div><div style="color:#64748b;font-size:10px">'+l.nomor+' · '+l.waktu+'</div></div><span class="badge '+(l.status==='Terkirim'?'ok':'fail')+'">'+l.status+'</span></div>').join('');
  } catch(e) {}
}
function upload(input){
  const file=input.files[0];if(!file)return;
  const r=new FileReader();
  r.onload=async(e)=>{
    const wb=XLSX.read(e.target.result,{type:'binary'});
    const ws=wb.Sheets[wb.SheetNames[0]];
    const data=XLSX.utils.sheet_to_json(ws);
    contacts=data.map(r=>({
      nama:r.nama||r.Nama||r.NAMA||'',
      nomor:String(r.nomor||r.Nomor||r.NOMOR||r.no||r.No||''),
      id:r.id||r.ID||'',
      produk:r.produk||r.Produk||r.PRODUK||''
    })).filter(c=>c.nama&&c.nomor);
    await fetch('/api/contacts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(contacts)});
    document.getElementById('uh').textContent='✅ '+contacts.length+' kontak berhasil diupload!';
    document.getElementById('st').textContent=contacts.length;
  };
  r.readAsBinaryString(file);
}
async function start(){
  const template=document.getElementById('tmpl').value.trim();
  const delay=parseInt(document.getElementById('delay').value);
  if(!template)return alert('Template pesan kosong!');
  if(!contacts.length)return alert('Upload kontak dulu!');
  if(!confirm('Mulai blast ke '+contacts.length+' kontak?'))return;
  const r=await fetch('/api/blast/start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({template,delay})}).then(r=>r.json());
  if(!r.ok)alert('❌ '+r.msg);
}
async function stop(){if(confirm('Stop blast?'))await fetch('/api/blast/stop',{method:'POST'});}
async function clrLog(){await fetch('/api/log',{method:'DELETE'});loadLog();}
setInterval(ref,2000);setInterval(loadLog,5000);
ref();loadLog();
</script></body></html>`);
});

app.listen(3000, () => {
  console.log('\n🚀 Dashboard siap di: http://localhost:3000');
  console.log('📱 Scan QR di bawah ini dengan HP WA blast:\n');
});
connectWA();

