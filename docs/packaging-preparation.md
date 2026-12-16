# 江大转专业指北：Docker Compose 交付说明

交付版本：2026-10-23。项目按《主题赛要求.md》采用 Docker Compose 交付，提供可重新构建的源码和 Linux amd64 离线镜像。解压后的启动方法见 [Docker 运行指南](docker-delivery.md)。

## 交付物

最终压缩包路径为 `outputs/docker/ujs-transfer-guide-docker-20261023.zip`。解压后进入包含 `compose.yaml` 的目录操作。

| 路径 | 用途 |
| --- | --- |
| `Dockerfile`、`compose.yaml`、`.dockerignore`、`.gitignore` | 构建、启动和控制交付范围 |
| `.env.example` | 端口与模型配置模板，不含真实密钥 |
| `README.md`、`docs/` | 项目说明、运行指南和交付记录 |
| `image/ujs-transfer-guide-20261023-linux-amd64.tar.gz` | 可由 `docker load` 导入的离线镜像，镜像名为 `ujs-transfer-guide:20261023` |
| `pyfa_json/` | 构建所需的 94 份结构化培养方案 |
| `web/package.json`、`web/server.mjs`、`web/README.md` | 命令、服务入口与功能说明 |
| `web/.env.example`、`web/.gitignore` | 直接使用 Node.js 运行时的配置模板与排除规则 |
| `web/src/` | 页面、课程对比、系统提示词与公开助手资料 |
| `web/internal/` | 仅由服务端读取的助手资料和运行配置模块 |
| `web/scripts/`、`web/tests/` | 构建和验证脚本；浏览器检查另需 Playwright，不是应用运行依赖 |
| `web/public/data/`、`web/public/pdfs/`、`web/public/files/` | 培养方案数据、PDF、备考资料与课程替换说明 |

文件数量、体积、校验值和验收结果以本次交付生成的清单与报告为准。赛事作品方案、演示视频和答辩 PPT 等材料按赛事通知另行提交，不整目录装入应用包。

## 镜像与构建

镜像基于 Node.js 24 Alpine，采用两阶段构建：先从源码和结构化培养方案生成网页与数据，再把 `dist/`、服务端使用的 `src/`、`internal/`、服务入口和包信息复制到运行镜像。应用无需安装 npm 运行依赖，以非 root 用户运行，容器端口为 5173，健康检查由 Compose 定义。

运行镜像中的 `dist/` 由源码重新生成，不使用开发目录已有的 `web/dist/`。`web/internal/` 保留在服务端，不能复制到公开静态目录；其中的助手经验资料不作为学校官方文件发布。

在线方式需要下载 Node.js 基础镜像；离线方式导入随包 Linux amd64 镜像即可启动基础课程功能，无需重新构建。离线镜像不包含本地模型，AI 问答仍需要配置外部模型服务并能访问该服务。

## 配置与数据边界

在解压目录将 `.env.example` 复制为 `.env`，按需填写：

- `APP_PORT`：宿主机端口，默认 5173；容器内部端口保持 5173。
- `MODEL_BASE_URL`、`MODEL_NAME`、`MODEL_API_KEY`：兼容 `POST /chat/completions` 的模型服务配置，由运行者填写。
- `MODEL_TIMEOUT_MS`：模型调用超时，默认 30000 毫秒。

根目录 Compose 读取根目录 `.env` 或宿主机的同名环境变量；直接使用 Node.js 启动则读取 `web/.env`。模型密钥仅在服务端使用，不提供真实配置文件。未配置模型时课程工具仍可使用，助手提供资料问答回退并显示未连接模型。

我的专业、目标专业、课程选择、收藏和保存的比较保存在当前浏览器。重建或停止容器不会把这些记录同步到另一台设备；跨设备使用可通过页面导出、导入个人备份。

交付包不包含真实 `.env`、API 密钥、私钥、原始学生名单、开发工具记录、Git 历史、临时截图、备份及重复的原始 PDF 目录。`outputs/` 作为本机生成目录，不整体复制进交付包；只选取本次所需的交付记录。

## 验收与复核

本次交付已实际执行的结果如下，原始记录见解压目录的 `verification/`：

| 项目 | 结果 |
| --- | --- |
| 单元测试 | 126 项通过（`npm --prefix web test`） |
| 隔离 API 检查 | 19 项通过，使用本地模拟模型服务，未访问外部模型 |
| 干净源码构建 | 94 份培养方案、8815 条课程记录，`dist/` 约 115 MB |
| 镜像构建 | `ujs-transfer-guide:20261023`，Docker Engine 29.1.3 / linux amd64，257.4 MB，两阶段构建，经典构建器 |
| 容器启动 | 以非 root 用户（uid 1000）运行，Compose 健康检查在 24 秒内转为 healthy |
| 容器内验收 | 6 组全过：94 份方案 / 89 个可见专业 / 8815 条课程 / 645 条参考差距与对比引擎一致 / 101 个 PDF 与 2 个 Word 可下载 / 私密路径返回 404 / 未配置模型返回 503 |
| 模型链路 | 容器内本地模拟服务收到 1 次上游请求并正确回传，未访问外部模型 |
| 离线镜像 | 已导出 `image/ujs-transfer-guide-20261023-linux-amd64.tar.gz`（155,947,054 字节），gzip 完整性校验通过 |
| 离线复核 | 解压交付包后 `docker load` 导入镜像，以 `--no-build --pull never` 启动，6 秒转为 healthy；首页、`catalog.json`、`courses.json` 均返回 200，`aiConfigured` 为 false |

容器内使用的 Node.js 版本为 v24.22.1，与基础镜像 `node:24-alpine` 一致。

源码复核命令：

```powershell
npm --prefix web run package:check
npm --prefix web test
node web/scripts/api-check.cjs
```

`package:check` 为只读预检，不构建、不压缩；`api-check.cjs` 会短暂启动本地模拟服务。

离线镜像已在解压后的交付包内完成重新导入检查，确认交付物不依赖重新构建或在线拉取。复核方式如下：

```powershell
docker load -i image/ujs-transfer-guide-20261023-linux-amd64.tar.gz
docker compose config -q
docker compose up -d --no-build --pull never --wait
```

记录见 `verification/offline-import.json`。该复核针对 SHA256 为 `640aa9c4…465c67` 的归档执行；重新归档只新增本记录和文档修订，镜像与源码未变，因此当前压缩包的校验值与记录中的归档校验值不同。

真实外部模型调用由运行者配置后另行验收；健康接口中的 `aiConfigured: true` 只表示配置项已填写，不代表上游服务调用成功。
