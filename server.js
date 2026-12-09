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
    connected: Boolean(TIKTOK_USERNAME)
  }));
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Servidor online na porta ${PORT}`);
});

if (!TIKTOK_USERNAME) {
  console.log('Configure TIKTOK_USERNAME nas variáveis do Render.');
} else {
  const connection = new TikTokLiveConnection(TIKTOK_USERNAME,{
  });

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

  connection.connect()
    .then(() => {
      console.log('Conectado à LIVE!');
      broadcast({ type: 'status', connected: true });
    })
    .catch(error => {
      console.error('Erro ao conectar:', error.message);
      broadcast({
        type: 'status',
        connected: false,
        error: 'Não foi possível conectar à LIVE.'
      });
    });
}

process.on('SIGTERM', () => {
  server.close();
});
