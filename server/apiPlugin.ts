// Plugin Vite: thêm API /api/* đọc-ghi thư mục data/ và báo trình duyệt tải lại khi file dữ liệu đổi.
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin, ViteDevServer, PreviewServer } from 'vite';
import { DataStore } from './dataStore.ts';

function readBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.setEncoding('utf8');
    req.on('data', (c) => { raw += c; if (raw.length > 20_000_000) reject(new Error('Dữ liệu quá lớn')); });
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : null); } catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

export function createApiHandler(store: DataStore) {
  return async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (!url.pathname.startsWith('/api/')) return next();
    const parts = url.pathname.slice(5).split('/').map(decodeURIComponent);
    const method = req.method ?? 'GET';
    try {
      if (parts[0] === 'data' && method === 'GET') return send(res, 200, store.load());
      if (parts[0] === 'my-cards' && method === 'PUT') {
        store.writeMyCards((await readBody(req)) as never);
        return send(res, 200, { ok: true });
      }
      if (parts[0] === 'prefs' && method === 'PUT') {
        store.writePrefs((await readBody(req)) as never);
        return send(res, 200, { ok: true });
      }
      if (parts[0] === 'themes' && method === 'PUT') {
        store.writeTheme((await readBody(req)) as never);
        return send(res, 200, { ok: true });
      }
      if (parts[0] === 'tables' && method === 'PUT') {
        store.writeTable((await readBody(req)) as never);
        return send(res, 200, { ok: true });
      }
      if (parts[0] === 'saves') {
        const name = parts.slice(1).join('/');
        if (!name && method === 'GET') return send(res, 200, store.listSaves());
        if (name && method === 'GET') return send(res, 200, store.readSave(name));
        if (name && method === 'PUT') {
          store.writeSave(name, await readBody(req));
          return send(res, 200, { ok: true, name });
        }
        if (name && method === 'DELETE') {
          store.deleteSave(name);
          return send(res, 200, { ok: true });
        }
      }
      return send(res, 404, { error: 'Không có API này' });
    } catch (e) {
      return send(res, 500, { error: (e as Error).message });
    }
  };
}

export function apiPlugin(dataDir = path.resolve(process.cwd(), 'data')): Plugin {
  const store = new DataStore(dataDir);
  const handler = createApiHandler(store);
  return {
    name: 'five-room-api',
    configureServer(server: ViteDevServer) {
      server.middlewares.use((req, res, next) => void handler(req, res, next));
      server.watcher.add(dataDir);
      const notify = (file: string) => {
        if (!file.startsWith(dataDir) || file.includes(`${path.sep}saves${path.sep}`)) return;
        server.ws.send({ type: 'custom', event: 'data-changed', data: { file: path.relative(dataDir, file) } });
      };
      server.watcher.on('change', notify);
      server.watcher.on('add', notify);
      server.watcher.on('unlink', notify);
    },
    configurePreviewServer(server: PreviewServer) {
      server.middlewares.use((req, res, next) => void handler(req, res, next));
    },
  };
}
