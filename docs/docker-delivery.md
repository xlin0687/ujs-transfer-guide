# Docker 运行指南

版本：2026-10-23。镜像名：`ujs-transfer-guide:20261023`。随包镜像适用于 Linux amd64；Windows 可通过 Docker Desktop 的 Linux 容器模式运行。该镜像已在 Docker Engine 29.1.3（linux/amd64）上完成构建、启动、容器内验收和离线镜像重新导入复核，记录见解压目录的 `verification/`。

## 准备

安装并启动 Docker Engine 或 Docker Desktop，确保可使用 Docker Compose v2 或更新版本。解压 `ujs-transfer-guide-docker-20261023.zip`，进入包含 `compose.yaml` 的目录。

可检查命令是否可用：

```powershell
docker version
docker compose version
```

需要调整端口或使用 AI 问答时，先创建配置文件。在 PowerShell 中执行：

```powershell
Copy-Item .env.example .env
```

Linux / macOS 使用 `cp .env.example .env`。已有 `.env` 时直接编辑，不重复覆盖。无需填写模型配置也能启动课程查询、对比、资料下载等功能；默认访问端口为 5173。

## 在线构建启动

首次构建需要能下载 Node.js 基础镜像。在解压目录执行：

```powershell
docker compose config -q
docker compose up --build -d --wait
```

## 离线镜像启动

从随包文件导入镜像，再禁止构建和在线拉取。镜像包约 149 MiB，导入需要十几秒：

```powershell
docker load -i image/ujs-transfer-guide-20261023-linux-amd64.tar.gz
docker compose config -q
docker compose up -d --no-build --pull never --wait
```

基础课程功能、方案 PDF 和随包资料由镜像提供。离线镜像不包含本地模型，外部模型问答需要相应网络连接。

## 访问与检查

打开 <http://127.0.0.1:5173/>。如果 `.env` 中修改了 `APP_PORT`，使用对应端口访问。

```powershell
docker compose ps
docker compose logs --tail=50 app
```

健康接口为 <http://127.0.0.1:5173/api/health>。`status: "ok"` 表示应用服务可响应；`aiConfigured: false` 表示尚未填写完整模型配置。Compose 的 `--wait` 会等待服务健康后返回。

可依次检查专业列表、专业课程、课程对比、方案 PDF、备考资料、收藏和 AI 助手。个人记录保存在当前浏览器，可使用页面提供的备份导出与导入功能。

## AI 问答配置

编辑解压目录的 `.env`：

```text
APP_PORT=5173
MODEL_BASE_URL=https://你的模型服务地址/v1
MODEL_NAME=你的模型名称
MODEL_API_KEY=你的密钥
MODEL_TIMEOUT_MS=30000
```

服务需兼容 `POST /chat/completions`，并允许容器访问。上面的地址和模型名称为占位内容，必须替换为自己的服务配置。不要把真实 `.env` 加入公开提交或个人备份。

修改后重新创建容器使配置生效：

```powershell
docker compose up -d --no-build --pull never --force-recreate --wait
```

`aiConfigured: true` 表示配置项已填写，仍需实际提问确认外部模型能正常回答。随包测试采用本地模拟模型服务，不代表你的模型服务已经通过验收。

## 停止与常见问题

停止应用：

```powershell
docker compose down
```

- 提示端口已占用：在根目录 `.env` 中将 `APP_PORT` 改为可用端口，例如 5180，再启动。
- 提示找不到镜像且禁止拉取：先执行离线方式中的 `docker load`，确认 `docker images ujs-transfer-guide` 显示 `20261023` 标签。
- 无法在线下载基础镜像：使用随包离线镜像启动方式。
- AI 显示未连接：检查根目录 `.env` 中三项模型配置是否填写，并重新创建容器。根 Compose 不会读取 `web/.env`。
- AI 连接失败或超时：检查模型服务地址、名称、密钥、可用额度和容器网络；需要时调整 `MODEL_TIMEOUT_MS`，上限为 120000 毫秒。
- 容器未健康：查看 `docker compose logs --tail=50 app`，确认 Docker 可用、端口可用以及镜像导入完整。

交付范围、构建方式与验收口径见 [交付说明](packaging-preparation.md)。
