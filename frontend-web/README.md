# frontend-web

基于 React 19 + TypeScript + Vite 构建的 Yakooo 任务与看板前端，采用「暮蓝手帐」设计体系，直接对接 `backend` 的 `/api/v1/sync/snapshot` 与 `/api/v1/sync/mutations` 同步协议。

## 本地启动

确保 `backend` 已运行在 `8080` 端口（如需更改目标地址可设置 `VITE_API_TARGET`）：

```sh
cd frontend-web
pnpm install
pnpm dev
```

默认访问 `http://localhost:5173`，Vite 会将 `/api` 请求代理至 `http://127.0.0.1:8080`。如果后端尚未启动，也可以在页面提示栏点击「载入示例数据」先体验全部界面与看板拖拽。

## 测试与构建

```sh
pnpm test
pnpm build
```
