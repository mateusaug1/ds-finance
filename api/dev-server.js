import http from 'node:http';
import handler from './index.js';

const PORT = Number(process.env.PORT) || 3001;

const server = http.createServer((req, res) => {
  handler(req, res);
});

server.listen(PORT, () => {
  console.log(`DS Finance API rodando localmente em http://localhost:${PORT}`);
});
