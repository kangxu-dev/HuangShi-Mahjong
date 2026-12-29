# 手机游玩与云端部署指南 · 聚闲黄石麻将

## 方式一：同一 Wi-Fi 局域网直接玩（最快）
1. 在项目目录运行：
   ```bash
   npm run dev -- --host
   ```
   或先构建再运行生产版：
   ```bash
   npm run build && npm start
   ```
2. 手机连同一 Wi-Fi，浏览器打开电脑局域网 IP 对应端口（例如 `http://10.82.133.43:5173` 或生产版 `:3000`）。
3. 手机上点击浏览器菜单 **「添加到主屏幕」**（iOS Safari 点分享按钮 → 添加到主屏幕），之后就能像原生 App 一样全屏横屏启动，支持**点一下选牌 / 再点或上滑出牌**！

> 若 Windows 防火墙拦截导致手机无法打开，在管理员 PowerShell 运行一次：
> ```powershell
> New-NetFirewallRule -DisplayName "MahjongPort" -Direction Inbound -Protocol TCP -LocalPort 5173,3000 -Action Allow
> ```

---

## 方式二：外网 / 4G·5G 好友临时联机（Cloudflare Tunnel，免服务器）
启动本地服务后，再开一个终端执行：
```bash
cloudflared tunnel --url http://localhost:3000
```
把生成的 `https://xxxx.trycloudflare.com` 发到微信群，好友手机点开即可建房/入房实时联机。

---

## 方式三：长期云端部署（免费固定域名，24 小时手机联机）

### A. Render（已内置 `render.yaml`）
1. 将本项目推送到 GitHub 仓库。
2. 登录 [render.com](https://render.com) → **New +** → **Blueprint** → 选择仓库。
3. Render 会自动读取 `render.yaml`，执行 `npm ci && npm run build` 并以 `npm start` 启动（自带 HTTPS + WSS 实时联机）。

### B. Railway / Fly.io / 自有云服务器（已内置 `Dockerfile`）
```bash
docker build -t huangshi-mahjong .
docker run -d -p 3000:3000 --name huangshi-mahjong huangshi-mahjong
```
使用 Nginx / Caddy 反向代理到 `127.0.0.1:3000` 时，记得开启 `/ws` 的 WebSocket Upgrade 转发：
```nginx
location /ws {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
}
```
