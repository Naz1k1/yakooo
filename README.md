# Yakooo

任务管理、离线同步与看板工作台（Spring Boot + React + MySQL + Nginx）。

## 目录结构

- `backend/`：Spring Boot 4.1.0 + MyBatis-Plus + Flyway 后端服务
- `frontend-web/`：React 19 + TypeScript + Vite 前端应用
- `nginx/`：Nginx 反向代理配置与前端容器构建定义
- `docker-compose.yml`：MySQL 8.4 + Backend + Nginx 一键编排

## Docker 部署（无域名 / Tailscale 访问）

```sh
cp .env.example .env
# 按需修改 .env 中的数据库密码及 WEB_PORT / WEB_BIND_IP
docker compose up -d --build
```

部署完成后验证：

```sh
docker compose ps
curl -fsS http://127.0.0.1:${WEB_PORT:-80}/api/health
```

### 仅限 Tailscale 访问建议

1. 在 VPS 上查看 Tailscale IP：`tailscale ip -4`
2. 在 `.env` 中设置 `WEB_BIND_IP=<你的_Tailscale_IP>`（或先用 `0.0.0.0` 验证后再收口为 Tailscale IP），然后执行：
   ```sh
   docker compose up -d
   ```
3. 客户端开启 Tailscale 后，浏览器直接访问 `http://<你的_Tailscale_IP>:<WEB_PORT>/`（无需域名与 HTTPS 证书）。
