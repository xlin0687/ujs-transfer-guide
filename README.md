# 江大转专业指北

江苏大学转专业流程、专业课程查询与学分差距比较工具。

## 直接运行（不使用 Docker）

需要 Node.js 22 以上（建议 24），无需安装运行依赖。在本目录执行：

```powershell
npm --prefix web run dev
```

访问 <http://127.0.0.1:5173/>。

Docker Compose 在线构建运行：

```powershell
docker compose up --build -d --wait
```

本目录即最终交付包，包含源码、Linux amd64 离线镜像（`image/`）和验收记录（`verification/`）。在包含 `compose.yaml` 的目录中可直接导入镜像运行：

```powershell
docker load -i image/ujs-transfer-guide-20261023-linux-amd64.tar.gz
docker compose up -d --no-build --pull never --wait
```

默认访问 <http://127.0.0.1:5173/>。端口与模型配置使用项目根目录 `.env`，从 `.env.example` 创建后按需填写；`APP_PORT` 默认 5173，模型密钥由运行者填写。未配置外部模型时仍可使用课程工具与资料问答。个人记录保存在当前浏览器。

功能、AI配置与限制详见 [web/README.md](web/README.md)。
数据直接使用现有 `pyfa_json`，保留转换疑点，不重新转换或复查PDF。
程序默认不会把已有计划课程视为个人已通过课程。

Docker 启动步骤与常见问题见 [运行指南](docs/docker-delivery.md)，交付范围与验收口径见 [交付说明](docs/packaging-preparation.md)。只做检查、不构建或压缩：`npm --prefix web run package:check`。
