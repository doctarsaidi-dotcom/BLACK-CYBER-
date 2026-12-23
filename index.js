const express = require('express')
const pino = require('pino')
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys')

const app = express()
const PORT = process.env.PORT || 3000
const sessions = new Map()

app.get('/', (req, res) => {
  res.send(`
  <html><head><title>BLACK CYBER</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>body{background:#000;color:#0f0;font-family:Arial;text-align:center;padding:40px}input,button{padding:15px;font-size:18px;border-radius:10px}button{background:#0f0;border:0;font-weight:bold}</style>
  </head><body>
  <h1>BLACK CYBER</h1>
  <p>Ingiza namba yako na 255, mfano 255712345678</p>
  <input id="n" placeholder="2557XXXXXXXX"><br><br>
  <button onclick="pair()">GET PAIR CODE</button>
  <h2 id="code"></h2>
  <script>
  async function pair(){
    document.getElementById('code').innerText='Subiri...'
    const number=document.getElementById('n').value.trim()
    const r=await fetch('/pair?number='+number)
    const d=await r.json()
    document.getElementById('code').innerText=d.code ? 'CODE: '+d.code : d.error
  }
  </script></body></html>`)
})

async function startBot(number) {
  if (sessions.has(number)) return sessions.get(number)

  const { state, saveCreds } = await useMultiFileAuthState('./sessions/' + number)
  const sock = makeWASocket({
    auth: state,
    logger: pino({ level: 'silent' }),
    printQRInTerminal: false
  })
  sessions.set(number, sock)
  sock.ev.on('creds.update', saveCreds)

  sock.ev.on('connection.update', ({ connection, lastDisconnect }) => {
    if (connection === 'close') {
      sessions.delete(number)
      const code = lastDisconnect?.error?.output?.statusCode
      if (code !== DisconnectReason.loggedOut) startBot(number)
    }
    if (connection === 'open') console.log('BLACK CYBER imeunganishwa:', number)
  })

  sock.ev.on('messages.upsert', async ({ messages }) => {
    const msg = messages[0]
    if (!msg.message) return
    const text = msg.message.conversation || msg.message.extendedTextMessage?.text || ''
    const from = msg.key.remoteJid
    if (text === '.ping') await sock.sendMessage(from, { text: '🏓 Pong! BLACK CYBER iko online' })
    if (text === '.alive') await sock.sendMessage(from, { text: '✅ BLACK CYBER iko hai' })
    if (text === '.menu') await sock.sendMessage(from, { text: '🤖 *BLACK CYBER*\n\n.ping\n.alive\n.menu' })
  })

  return sock
}

app.get('/pair', async (req, res) => {
  const number = (req.query.number || '').replace(/\D/g, '')
  if (!number.startsWith('255') || number.length < 12) {
    return res.json({ error: 'Weka namba sahihi inayoanza na 255' })
  }
  try {
    const sock = await startBot(number)
    if (sock.authState.creds.registered) {
      return res.json({ error: 'Namba hii tayari ime-pair, tuma .menu kujaribu' })
    }
    await new Promise(r => setTimeout(r, 3000))
    const code = await sock.requestPairingCode(number)
    res.json({ code })
  } catch (e) {
    res.json({ error: 'Imeshindikana, jaribu tena baada ya sekunde 10' })
  }
})

app.listen(PORT, () => console.log('BLACK CYBER website iko port', PORT))
