<div align="center">

<img src="https://raw.githubusercontent.com/superMC5657/yezi/main/assets/brand/icons/128x128.png" width="88" height="88" alt="YeZi Logo" />

# YeZi Catalog

Official open-source application catalog for [YeZi](https://github.com/superMC5657/yezi)

[中文](./README.md) | English

[![Join Discord](https://img.shields.io/badge/Discord-join-5865F2?logo=discord&logoColor=white)](https://discord.gg/d3HhGnkECt)
[![Visit LINUX DO](https://img.shields.io/badge/LINUX-DO-FFB003?labelColor=1C1C1E)](https://linux.do/)

</div>

## 1. Submit an App

1. In the **YeZi** app, open the submission dialog and fill in the app info to open a pre-filled GitHub Issue;
2. Submit the Issue — the workflow automatically enriches metadata, validates it, and opens a PR;
3. Edit the Issue body to update the PR if needed. **PRs are currently reviewed and merged manually by the author.** Once merged, `catalog.json` is rebuilt daily at `00:00 UTC`.

<details>
<summary>Manual Issue Format / Labels</summary>

Open an Issue containing `### payload_json` and a JSON code block (`id` is required; other fields are auto-filled):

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

- Categories: `system` · `network` · `media` · `security` · `dev` · `graphics` · `office` · `reading` · `ops` · `games`
- Labels: `update` (update existing) · `retry` (re-run) · `auto-merge` (auto-merge) · `needs-review` (needs manual check)

</details>

## 2. Fork Configuration

### Required

- **Actions tab**: Enable workflows.
- **Settings → Actions → General → Workflow permissions**:
  - Select **Read and write permissions**
  - Check **Allow GitHub Actions to create and approve pull requests**

### Secrets (Recommended)

Path: **Settings → Secrets and variables → Actions → Secrets**

- `CATALOG_BOT_TOKEN`: Fine-grained PAT scoped to this repository with `Read and write` permissions for `Contents`, `Issues`, `Pull requests`, and `Commit statuses`.

### Variables (Optional)

Path: **Settings → Secrets and variables → Actions → Variables**

| Variable | Default | Options |
| --- | --- | --- |
| `AUTO_MERGE_POLICY` | `manual` | `manual` (only with `auto-merge` label) / `trusted` (auto-merge for maintainers) / `all` (auto-merge when criteria are met) |
| `AUTO_MERGE_MODE` | `direct` | `direct` (direct squash merge) / `native` (merge when clean, otherwise enable native auto-merge) |

### Optional

- **Branch protection**: Add `catalog-ingest` to required status checks; enable Squash merging, Auto-merge, and Automatically delete head branches under **Settings → General**.
- **Build schedule**: Edit `cron` in [`.github/workflows/build-catalog.yml`](./.github/workflows/build-catalog.yml) (default `0 0 * * *`, `00:00 UTC`).
- **Client catalog URL**: `https://raw.githubusercontent.com/<your-username>/<repo-name>/main/catalog.json`
