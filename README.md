<div align="center">

<img src="https://raw.githubusercontent.com/superMC5657/yezi/main/assets/brand/icons/128x128.png" width="88" height="88" alt="YeZi Logo" />

# YeZi Catalog

[YeZi](https://github.com/superMC5657/yezi) 官方开源应用收录清单

中文 | [English](./README.en.md)

[![加入 Discord](https://img.shields.io/badge/Discord-join-5865F2?logo=discord&logoColor=white)](https://discord.gg/d3HhGnkECt)
[![访问 LINUX DO 社区](https://img.shields.io/badge/LINUX-DO-FFB003?labelColor=1C1C1E)](https://linux.do/)

</div>

## 1. 提交应用收录

1. 在 **YeZi 客户端** 点击「提交收录申请」，填写应用信息后会自动跳转到预填好的 GitHub Issue 页面；
2. 确认后提交 Issue，工作流自动补齐信息、校验并创建收录 PR；
3. 信息有误直接编辑 Issue 正文即可自动更新 PR；**PR 目前由作者人工审核并手动合并**，合并后每日北京时间 `08:00` 自动更新 `catalog.json`。

<details>
<summary>手动提 Issue 格式 / 标签</summary>

新建 Issue，正文包含 `### payload_json` 与 JSON 代码块（`id` 必填，其余自动补齐）：

````markdown
### payload_json

```json
{
  "id": "localsend/localsend",
  "description": "跨平台的开源局域网文件传输工具",
  "category": "network",
  "aliases": ["局域网传输", "快传", "airdrop"]
}
```
````

- 分类：`system` · `network` · `media` · `security` · `dev` · `graphics` · `office` · `reading` · `ops` · `games`
- 标签：`update`（更新已有）· `retry`（重新触发）· `auto-merge`（自动合并）· `needs-review`（需人工核对）

</details>

## 2. Fork 自建配置项

### 必改

- **Actions 页面**：点击启用工作流。
- **Settings → Actions → General → Workflow permissions**：
  - 勾选 **Read and write permissions**
  - 勾选 **Allow GitHub Actions to create and approve pull requests**

### Secrets（推荐）

路径：**Settings → Secrets and variables → Actions → Secrets**

- `CATALOG_BOT_TOKEN`：仅授权当前仓库的 Fine-grained PAT，权限勾选 `Contents`、`Issues`、`Pull requests`、`Commit statuses`（Read and write）。

### Variables（按需）

路径：**Settings → Secrets and variables → Actions → Variables**

| 变量 | 默认值 | 可选值 |
| --- | --- | --- |
| `AUTO_MERGE_POLICY` | `manual` | `manual`（仅 `auto-merge` 标签合并） / `trusted`（维护者自动合并） / `all`（满足条件自动合并） |
| `AUTO_MERGE_MODE` | `direct` | `direct`（直接 Squash 合并） / `native`（就绪合并，否则启用原生 Auto-merge） |

### 可选

- **分支保护**：Required status checks 填 `catalog-ingest`；**Settings → General** 开启 Squash merging、Auto-merge、自动删分支。
- **定时编译**：修改 [`.github/workflows/build-catalog.yml`](./.github/workflows/build-catalog.yml) 的 `cron`（默认 `0 0 * * *`，北京时间 `08:00`）。
- **客户端源地址**：`https://raw.githubusercontent.com/<你的用户名>/<仓库名>/main/catalog.json`
