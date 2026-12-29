import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { WebSocketServer } from 'ws';
import { RoomManager } from './src/multiplayer/roomManager';

function mahjongRoomPlugin(): Plugin {
  const manager = new RoomManager();
  return {
    name: 'huangshi-mahjong-ws-rooms',
    configureServer(server) {
      const wss = new WebSocketServer({ noServer: true });
      wss.on('connection', (ws) => manager.handleConnection(ws));

      server.httpServer?.on('upgrade', (req, socket, head) => {
        if (req.url && req.url.startsWith('/ws')) {
          wss.handleUpgrade(req, socket, head, (ws) => {
            wss.emit('connection', ws, req);
          });
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), mahjongRoomPlugin()],
  server: {
    host: true,
    port: 5173,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
