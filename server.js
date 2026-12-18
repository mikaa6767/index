import { createServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import {
  TikTokLiveConnection,
  WebcastEvent
} from 'tiktok-live-connector';

const PORT = process.env.PORT || 10000;
const TIKTOK_USERNAME = process.env.TIKTOK_USERNAME;

const server = createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ status: 'online' }));
  }

  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('CHAT RACE SERVER ONLINE');
});

const wss = new WebSocketServer({
  server,
  path: '/ws'
});

let tiktokConnected = false;
let shuttingDown = false;
let connection;

function broadcast(data) {
  const message = JSON.stringify(data);

  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

wss.on('connection', socket => {
  socket.send(JSON.stringify({
    type: 'status',
    connected: tiktokConnected,
    waiting: Boolean(TIKTOK_USERNAME) && !tiktokConnected
  }));
});

async function startTikTok() {
  if (!TIKTOK_USERNAME) {
    console.log('Configure TIKTOK_USERNAME no Render.');
    return;
  }

  connection = new TikTokLiveConnection(TIKTOK_USERNAME, {});

  connection.on(WebcastEvent.CHAT, event => {
    broadcast({
      type: 'chat',
      username: event.user?.displayId ?? 'Visitante',
      text: event.content ?? ''
    });
  });

  connection.on(WebcastEvent.GIFT, event => {
    broadcast({
      type: 'gift',
      username: event.user?.displayId ?? 'Visitante',
      giftId: String(event.giftId ?? ''),
      giftName: event.giftDetails?.giftName ?? null,
      repeatCount: event.repeatCount ?? 1,
      giftType: event.giftType ?? 0
    });
  });

  while (!shuttingDown) {
    try {
      console.log('Aguardando a LIVE começar...');

      await connection.waitUntilLive(30);

      if (shuttingDown) break;

      console.log('LIVE detectada! Conectando ao chat...');

      await connection.connect();

      tiktokConnected = true;

      console.log('Conectado à LIVE!');

      broadcast({
        type: 'status',
        connected: true,
        waiting: false
      });

      break;

    } catch (error) {
      tiktokConnected = false;

      console.error(
        'Erro ao aguardar ou conectar:',
        error.message
      );

      broadcast({
        type: 'status',
        connected: false,
        waiting: true,
        error: 'Aguardando conexão com a LIVE.'
      });

      await new Promise(resolve => setTimeout(resolve, 30000));
    }
  }
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Servidor online na porta ${PORT}`);
  startTikTok();
});

process.on('SIGTERM', () => {
  shuttingDown = true;

  if (connection) {
    connection.disconnect().catch(() => {});
  }

  server.close();
});
