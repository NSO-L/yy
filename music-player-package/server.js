const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const PORT = 3000;
const API_BASE = 'https://api.qijieya.cn/meting/';

const mimeTypes = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

function httpsRequest(url, timeout = 15000) {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const protocol = urlObj.protocol === 'https:' ? https : http;

    const req = protocol.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': '*/*'
      }
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        httpsRequest(res.headers.location, timeout).then(resolve).catch(reject);
        return;
      }
      if (res.statusCode < 200 || res.statusCode >= 300) {
        let errBody = '';
        res.on('data', chunk => errBody += chunk);
        res.on('end', () => reject(new Error(`HTTP ${res.statusCode}: ${errBody.slice(0, 200)}`)));
        return;
      }
      let data = '';
      res.setEncoding('utf-8');
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(data));
    });

    req.setTimeout(timeout, () => {
      req.destroy();
      reject(new Error('请求超时'));
    });

    req.on('error', (error) => reject(new Error(`请求失败: ${error.message}`)));
  });
}

function streamAudio(url, res) {
  try {
    const urlObj = new URL(url);
    const protocol = urlObj.protocol === 'https:' ? https : http;

    const req = protocol.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': '*/*'
      }
    }, (audioRes) => {
      if (audioRes.statusCode >= 300 && audioRes.statusCode < 400 && audioRes.headers.location) {
        streamAudio(audioRes.headers.location, res);
        return;
      }

      if (audioRes.statusCode < 200 || audioRes.statusCode >= 300) {
        console.error('[流媒体] 上游返回错误:', audioRes.statusCode);
        if (!res.headersSent) {
          res.writeHead(502, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: `上游返回 ${audioRes.statusCode}` }));
        }
        return;
      }

      const contentType = audioRes.headers['content-type'] || 'audio/mpeg';

      if (!res.headersSent) {
        res.writeHead(200, {
          'Content-Type': contentType,
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'no-cache'
        });
      }

      audioRes.on('data', chunk => {
        if (!res.destroyed) res.write(chunk);
      });

      audioRes.on('end', () => {
        if (!res.destroyed) res.end();
      });

      audioRes.on('error', (err) => {
        console.error('[流媒体] 音频流错误:', err.message);
        if (!res.destroyed) res.end();
      });
    });

    req.setTimeout(300000, () => {
      req.destroy();
      if (!res.destroyed) res.end();
    });

    req.on('error', (err) => {
      console.error('[流媒体] 请求错误:', err.message);
      if (!res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      } else if (!res.destroyed) {
        res.end();
      }
    });

  } catch (error) {
    console.error('[流媒体错误]', error.message);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: error.message }));
    } else if (!res.destroyed) {
      res.end();
    }
  }
}

const server = http.createServer(async (req, res) => {
  const url = req.url;

  Object.entries(corsHeaders).forEach(([k, v]) => res.setHeader(k, v));

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const searchMatch = url.match(/^\/s\/(.+?)(?:\/(\d+))?$/);
  if (searchMatch) {
    const keyword = decodeURIComponent(searchMatch[1]);
    const limit = searchMatch[2] || '20';

    try {
      console.log(`[搜索] ${keyword}`);
      const apiUrl = `${API_BASE}?server=netease&type=search&id=${encodeURIComponent(keyword)}&limit=${limit}`;
      const data = await httpsRequest(apiUrl);

      let songs;
      try {
        songs = JSON.parse(data);
      } catch (parseErr) {
        console.error('[解析失败] 原始数据:', data.slice(0, 300));
        throw new Error('API 返回数据格式异常');
      }

      songs = songs.map(song => {
        const urlMatch = song.url && song.url.match(/id=(\d+)/);
        return {
          id: urlMatch ? urlMatch[1] : '',
          name: song.name || song.Name || '未知歌曲',
          artist: song.artist || song.Artist || '未知艺术家',
          url: song.url || ''
        };
      }).filter(s => s.id);

      console.log(`[搜索结果] ${songs.length} 首`);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(songs));
    } catch (e) {
      console.error('[搜索失败]', e.message);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: e.message }));
    }
    return;
  }

  const proxyMatch = url.match(/^\/p\/(\d+)$/);
  if (proxyMatch) {
    const id = proxyMatch[1];

    try {
      console.log(`[播放] ${id}`);
      const apiUrl = `${API_BASE}?server=netease&type=url&id=${id}`;
      streamAudio(apiUrl, res);
    } catch (e) {
      console.error('[播放失败]', e.message);
      if (!res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    }
    return;
  }

  let filePath = url === '/' ? '/index.html' : url.split('?')[0];
  filePath = path.join(__dirname, filePath);

  const ext = path.extname(filePath).toLowerCase();
  const contentType = mimeTypes[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404);
      res.end('Not Found');
    } else {
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(content);
    }
  });
});

server.listen(PORT, () => {
  console.log(`
╔═══════════════════════════════════════════════╗
║      🎵 网易云音乐播放器                      ║
╠═══════════════════════════════════════════════╣
║  访问地址: http://localhost:${PORT}              ║
╚═══════════════════════════════════════════════╝
  `);
});
