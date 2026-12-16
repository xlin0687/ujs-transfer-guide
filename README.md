# 江大转专业指北

[简体中文](README.md) | [Português (Brasil)](README.pt-BR.md)

江苏大学转专业流程、专业课程查询与学分差距比较工具。

项目由原生浏览器前端和 Node.js 服务组成，运行时无需安装额外 npm 依赖。未配置外部模型时，转专业助手会退回资料问答模式；课程查询、培养方案对比和个人记录等功能仍可使用。

> **注意：** 本仓库是源码与网站数据仓库，不是离线交付包。Docker 离线镜像（`image/`）、验收记录（`verification/`）、`outputs/` 交付压缩包以及 `web/dist/`、`web/test-results/` 等生成物不纳入 Git。需要离线镜像或验收材料时，请使用项目交付包。

## 功能

- 转专业流程：五阶段 22 步流程引导，进度保存在浏览器本地。
- 培养方案与课程：按学院、专业查询培养计划、课程、学分构成、考试科目和方案 PDF。
- 专业与课程对比：比较原专业与目标专业的课程及学分差距，支持记录已通过课程、收藏和保存比较。
- 资料与参考：往年降级参考、计算机笔试备考资料、官方发布页与附件入口。
- 转专业助手（可选）：配置兼容 `POST /chat/completions` 的模型服务后，结合当前页面和收藏内容回答问题；未配置时使用资料问答回退，不伪造模型回答。
- 浏览器本地记录：我的专业、目标专业、收藏、比较记录等仅保存在当前浏览器，支持备份导入导出。

完整功能、数据口径与 AI 行为见 [`web/README.md`](web/README.md)。

## 快速开始

环境要求：Node.js 22 及以上（建议 24）。运行时不依赖额外 npm 包，无需执行 `npm install`。以下命令均在仓库根目录执行。

### 本地运行

```powershell
npm --prefix web run dev
```

访问 <http://127.0.0.1:5173/>。

### Docker Compose 构建运行

```powershell
docker compose up --build -d --wait
```

访问同一地址。首次构建需要拉取 Node 基础镜像。仓库不包含离线镜像；[`docs/docker-delivery.md`](docs/docker-delivery.md) 中需要 `image/` 的离线导入步骤仅适用于完整交付包。

## AI 配置（可选）

本地 Node 服务读取 `web/.env`（复制 `web/.env.example`）；Docker Compose 读取根目录 `.env`（复制 `.env.example`）。两份配置都可以留空；未配置模型时助手会自动回退到资料问答。

```dotenv
MODEL_BASE_URL=https://your-provider.example/v1
MODEL_NAME=your-model-name
MODEL_API_KEY=
# 可选：单次模型调用超时，默认 30000 毫秒，最大 120000
# MODEL_TIMEOUT_MS=30000
```

接口须兼容 `POST /chat/completions`；密钥只由服务端读取，不写入浏览器产物。本地运行的服务端口变量是 `PORT`，Docker Compose 的对外端口变量是 `APP_PORT`（默认均为 5173）。

## 检查

```powershell
npm --prefix web test
npm --prefix web run build
npm --prefix web run package:check
```

`package:check` 只做只读检查，不构建、不压缩、不调用模型。浏览器端完整检查需要 Playwright 和 Chromium，具体脚本及 AI 验收说明见 [`web/README.md`](web/README.md)。

## 仓库结构

```text
web/            前端页面、Node 服务、构建与测试脚本
pyfa_json/      培养方案转换数据
data/           数据审计与验收记录
docs/           运行、交付和数据说明
scripts/        辅助检查脚本
style-previews/ 界面风格对比图
转专业相关文件/ 分析数据与整理资料
```

`web/public/` 中随源码附带培养方案 PDF 和备考资料；`web/dist/`、`web/test-results/` 不提交，由构建或检查命令在本地生成。

## 数据与边界

培养方案数据直接使用仓库内的 `pyfa_json/` 转换结果，保留已知转换疑点，不重新转换或复查 PDF。学分差和课程对应结果为系统估算，正式认定以学校审核为准。

配置外部模型后，助手不会向模型发送学号、姓名、成绩、已通过课程或证件信息。个人记录仅保存在当前浏览器，跨设备使用需自行导出/导入。

## 更多说明

- [Web 应用说明：功能、AI 配置、检查脚本](web/README.md)
- [Docker 运行指南](docs/docker-delivery.md)
- [交付范围与验收口径](docs/packaging-preparation.md)
