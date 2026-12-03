# BlotGuard-AI 后端

本目录已经包含一套可运行的蛋白印迹 AI 生成风险检测后端。系统以
Flask 为 HTTP 边界，以 SQLAlchemy 保存任务元数据，以任务隔离目录保存上传
文件、提取图片和报告，通过 ResNet-18 细节版或 LoRA-SAM 执行整图检测。

## 实验模型权重

公开预发行版提供 5 份四通道 ResNet-18 C 检查点。11 月 27 日的 4 份分别对应原配方微调、仅导出增强、仅补充来源、补充来源与导出增强。12 月 1 日的 1 份来自跨生成器微调。各检查点的开发集阈值见发布说明。 [查看发布说明和全部下载](https://github.com/yizego1-star/BlotGuard-AI/releases/tag/resnet18-c-experiments-2026-12-01) · [下载跨生成器权重](https://github.com/yizego1-star/BlotGuard-AI/releases/download/resnet18-c-experiments-2026-12-01/resnet18-c-2026-12-01-cross-generator.pt)

将 5 份 `.pt` 文件和 `SHA256SUMS` 下载到同一目录，再运行 `shasum -a 256 -c SHA256SUMS` 校验。 [下载 SHA256SUMS](https://github.com/yizego1-star/BlotGuard-AI/releases/download/resnet18-c-experiments-2026-12-01/SHA256SUMS)

两轮候选均未达到外部验收标准。这些权重供实验复现和模型比较。

## 已实现

- JPG、JPEG、JFIF、PNG、TIFF、PDF、DOCX 上传。
- 文件大小、扩展名、文件签名、图片尺寸和 DOCX 解压规模校验。
- PDF 内嵌图片和 DOCX 媒体图片提取。
- 持久化任务状态和逐图检测结果。
- 真实 PyTorch 检测适配器和显式开发 mock。
- 中文 PDF 报告。
- 不透明 artifact 下载地址，不暴露本机文件路径。
- 统一 JSON 错误格式和 `X-Request-ID`。
- SQLite 本地开发及 MySQL 部署配置。
- Flask、Gunicorn、Docker Compose 和 NGINX 配置。
- OpenAPI 3.1 接口文档和端到端测试。
- 数据库用户、密码哈希、限时签名令牌和真实登录/注册接口。
- 前端 v0.1 草案兼容接口：`/api/auth/register`、`/api/auth/login`、`/api/tasks/upload`、
  `/api/tasks/<task_id>`、`/api/tasks/<task_id>/result`、
  `/api/tasks/<task_id>/report`。

定位模型目前默认关闭。现有论文中的蛋白印迹模型是整图二分类模型，仓库中的
1024 定位权重来源和业务语义仍需模型负责人确认，不能直接将其掩膜解释为
“AI 生成区域”。

## 目录

```text
backend/blotguard/
  api/                 Flask 路由
  core/                配置和错误类型
  domain/              稳定结果契约
  inference/           PyTorch 检测适配器和模型生命周期
  persistence/         SQLAlchemy 数据模型和仓储
  services/            上传、解析、任务、报告和文件存储
backend/tests/          后端测试
configs/default.yaml   默认运行配置
deploy/nginx.conf       NGINX 反向代理
docs/                   架构、API 和模型契约
models/                 权重放置说明
scripts/                开发启动和模型校验
var/                    本地任务文件和 SQLite 数据库，运行时生成
```

## 快速启动

Python 版本统一为 3.10。前端需要 Angular 支持的 Node.js 版本
（`^20.19.0`、`^22.12.0` 或 `>=24.0.0`）和 npm 11 或更高版本。

已安装好本机依赖时，可在项目根目录一键启动前后端和真实模型：

```bash
./start.sh
```

浏览器访问 `http://127.0.0.1:4200`，按 `Control+C` 同时停止前后端。
如需使用其他 Python 或 Node.js，可分别设置 `BLOTGUARD_PYTHON` 和
`BLOTGUARD_NODE`。本机开发后端默认使用 `5001` 端口，以避开 macOS
AirPlay Receiver 通常占用的 `5000` 端口；前端开发服务器会自动代理 API。
如需更换端口，可执行
`BLOTGUARD_PORT=5100 BLOTGUARD_FRONTEND_PORT=4300 ./start.sh`。

服务启动时会接回仍在排队的任务。已开始但中断的任务会在上传记录中提示重新上传。
报告已落盘并登记的任务会恢复为已完成。共享同一任务目录的进程通过文件锁协调执行。

从工作台上传 PDF，检测完成后进入论文复核台。选择候选图可跳到对应原页，定位框标示内嵌图片的实际位置。
使用 C 检测的图像可查看高频残差。输入质量提示依据源图编码和尺寸，复核状态、意见、时间和复核人随最新下载的报告保存。
原页预览适用于可渲染的 PDF。可匹配的内嵌图片会显示定位框，整页或复合图按其内嵌对象展示。

```bash
python3.10 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
pip install -r requirements-model.txt
cd frontend
npm ci
cd ..
```

先使用开发 mock 验证 Web 全链路：

```bash
export BLOTGUARD_INFERENCE_MODE=mock
export BLOTGUARD_EXECUTION_MODE=inline
flask --app backend.blotguard:create_app run --debug
```

单独启动本机开发后端：

```bash
python scripts/run_dev.py
```

访问：

```text
GET http://127.0.0.1:5001/api/v1/health
GET http://127.0.0.1:5001/api/v1/health/ready
```

先通过 `/api/auth/register` 注册或 `/api/auth/login` 登录，将返回的 `access_token`
设置为环境变量 `BLOTGUARD_ACCESS_TOKEN`。任务和报告仅对所属用户开放。

上传样例：

```bash
curl -H "Authorization: Bearer $BLOTGUARD_ACCESS_TOKEN" -F "file=@sample_data/western_blots_dataset/real/real_img_00000.png" \
  http://127.0.0.1:5001/api/v1/analyses
```

返回的 `task_id` 用于查询：

```bash
curl -H "Authorization: Bearer $BLOTGUARD_ACCESS_TOKEN" http://127.0.0.1:5001/api/v1/analyses/<task_id>
curl -H "Authorization: Bearer $BLOTGUARD_ACCESS_TOKEN" -OJ http://127.0.0.1:5001/api/v1/analyses/<task_id>/report
```

## 启用真实模型

安装模型运行依赖。

```bash
pip install -r requirements-model.txt
```

真实模式默认使用通过 5,000 张封存图验收的 ResNet-18 C。由阶段一结果包
`bc-round1-results.tar.gz` 解出 `bc-round1/C/best.pt`，安装到以下位置。

```bash
mkdir -p models/weights/detector
install -m 644 bc-round1/C/best.pt models/weights/detector/resnet18-c-e12-4183daad.pt
```

C 的二分类阈值固定为 `0.00769696943461895`。模型接收 256×256 图像，
较大或非方形的上传图片经双线性缩放后进入推理。报告保存实际版本和权重哈希。

如需切换到 LoRA-SAM，设置 `BLOTGUARD_DETECTOR_BACKEND=sam` 后重启服务。
SAM ViT-B 的基础权重路径如下。

```text
models/weights/sam_vit_b_01ec64.pth
```

SAM detector LoRA 权重来自材料目录中的全 12 层 `lorasam_blots20`。

```text
/Users/jamelee/graduate/project/sam_lora_aigc_detect/Ablation/lorasam_blots20/
  rank8-img_size512-vit_b-best_f1.pth
```

复制后使用下面的路径。

```text
models/weights/detector/rank8-full12-img_size512-vit_b-blots20-best_f1.pth
```

通过资产清单校验模型文件。

```bash
python scripts/verify_model_assets.py
```

启动真实推理。

```bash
export BLOTGUARD_INFERENCE_MODE=real
export BLOTGUARD_DEVICE=auto
gunicorn --workers 1 --threads 2 --bind 0.0.0.0:5000 wsgi:app
```

GPU 部署时每张 GPU 建议只启动一个模型进程，避免每个 worker 重复加载
检测权重。正式并发扩展应将分析执行器替换为 Redis/Celery GPU worker，
HTTP API 和任务契约无需改变。

PDF 报告会自动寻找 macOS 的 Arial Unicode/Hiragino 或 Linux 的 Noto CJK。
自定义字体可设置 `BLOTGUARD_REPORT_FONT`，Docker 镜像已安装 Noto CJK。

## 数据库

本地默认使用：

```text
sqlite:///var/blotguard.db
```

切换 MySQL：

```bash
export BLOTGUARD_DATABASE_URL='mysql+pymysql://blotguard:blotguard@127.0.0.1:3306/blotguard'
```

图片和报告不存数据库，而是保存在 `var/tasks/<task_id>/`。MongoDB 当前没有
独立数据职责，因此未引入；如指导老师要求使用，应先明确它保存的唯一数据类型，
避免与 MySQL 重复存储。

终态任务默认保留 30 天。手动清理过期任务：

```bash
python scripts/cleanup_tasks.py
python scripts/cleanup_tasks.py --older-than-days 7 --limit 100
```

本地默认允许注册。生产环境应设置 `BLOTGUARD_AUTH_SECRET_KEY`，并可通过
`BLOTGUARD_AUTH_REGISTRATION_ENABLED=false` 关闭公开注册。

## 测试

```bash
pytest
```

测试使用显式 mock，只验证上传、解析、状态、数据库、报告和下载链路。真实模型
上线前还必须增加由模型负责人确认的黄金样本回归测试。

使用真实样例运行完整 smoke：

```bash
python scripts/smoke_api.py --mode mock
```

## 关键文档

- `docs/backend-architecture.md`：系统流程、模块边界和扩展路径。
- `docs/api-contract.md`：接口、状态和错误约定。
- `docs/model-contract.md`：当前已知模型参数和待确认事项。
- `docs/detector-data-splits.md`：Detector 原始划分与新冻结测试集。
- `docs/detector-calibration.md`：Calibration、阈值与五级风险诊断结果。
- `docs/openapi.yaml`：前后端共同使用的机器可读契约。

升级权限隔离后，旧的无所属用户任务会保留，但不会自动分配给新账号。详见 `docs/api-contract.md`。
