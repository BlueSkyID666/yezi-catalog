#!/usr/bin/env node
// 安全执行 PR 自动合并：轮询等待状态稳定，native 模式仅在确认 CLEAN 时直接合并，
// 绝不对非 CLEAN 错误回退直接合并（防止管理员 PAT 绕过 ruleset），并复查真实 state。

import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const MAX_POLLS = 6;
const POLL_MS = 3000;
const BLOCKED_RETRIES = 2;

const ok = (status, prState, mergeStateStatus, reason) => ({
  status,
  merged: status === 'merged',
  prState,
  mergeStateStatus,
  reason,
});

function defaultExecGh(args) {
  const res = spawnSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  return { status: res.status ?? 1, stdout: res.stdout ?? '', stderr: res.stderr ?? '' };
}

const defaultSleep = (ms) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());

function viewPr(execGh, pr, repo) {
  const res = execGh(['pr', 'view', String(pr), '--repo', repo, '--json', 'state,mergeStateStatus,autoMergeRequest,headRefOid']);
  if (res.status !== 0) return { ok: false, error: (res.stderr || res.stdout || 'gh pr view failed').trim() };
  try {
    const d = JSON.parse(res.stdout || '{}');
    return {
      ok: true,
      state: d.state || 'UNKNOWN',
      mergeStateStatus: d.mergeStateStatus || 'UNKNOWN',
      autoMergeEnabled: d.autoMergeRequest != null,
      headRefOid: d.headRefOid || '',
    };
  } catch (e) {
    return { ok: false, error: `invalid gh pr view json: ${e.message}` };
  }
}

function mergeArgs(pr, repo, { auto = false, headSha = '' }) {
  const args = ['pr', 'merge', String(pr), '--repo', repo];
  if (auto) args.push('--auto');
  args.push('--squash');
  if (headSha) args.push('--match-head-commit', headSha);
  return args;
}

function directMerge(execGh, opts, mergeState) {
  const res = execGh(mergeArgs(opts.pr, opts.repo, { headSha: opts.headSha }));
  if (res.status === 0) return ok('merged', 'MERGED', mergeState, `direct merge (${mergeState})`);
  const err = (res.stderr || res.stdout || 'gh pr merge failed').trim();
  if (/already merged/i.test(err)) {
    const post = viewPr(execGh, opts.pr, opts.repo);
    if (post.ok && post.state === 'MERGED') return ok('merged', 'MERGED', post.mergeStateStatus, 'already merged');
  }
  return ok('failed', 'OPEN', mergeState, `direct merge failed: ${err}`);
}

function autoMerge(execGh, opts, snap) {
  if (snap.autoMergeEnabled) return ok('auto_merge_enabled', snap.state, snap.mergeStateStatus, 'auto-merge already enabled');
  const res = execGh(mergeArgs(opts.pr, opts.repo, { auto: true, headSha: opts.headSha }));
  if (res.status === 0) {
    const post = viewPr(execGh, opts.pr, opts.repo);
    if (post.ok && post.state === 'MERGED') return ok('merged', 'MERGED', post.mergeStateStatus, 'merged via auto-merge');
    return ok('auto_merge_enabled', post.ok ? post.state : 'OPEN', post.ok ? post.mergeStateStatus : snap.mergeStateStatus, 'auto-merge enabled');
  }
  const err = (res.stderr || res.stdout || 'gh pr merge --auto failed').trim();
  if (/already merged/i.test(err)) {
    const post = viewPr(execGh, opts.pr, opts.repo);
    if (post.ok && post.state === 'MERGED') return ok('merged', 'MERGED', post.mergeStateStatus, 'already merged');
  }
  if (/in clean status/i.test(err)) {
    const post = viewPr(execGh, opts.pr, opts.repo);
    if (post.ok && post.state === 'MERGED') return ok('merged', 'MERGED', post.mergeStateStatus, 'merged before fallback');
    if (post.ok && post.state === 'OPEN' && post.mergeStateStatus === 'CLEAN') return directMerge(execGh, opts, 'CLEAN');
  }
  return ok('failed', snap.state, snap.mergeStateStatus, `auto-merge failed: ${err}`);
}

export async function mergePr(opts, deps = {}) {
  const execGh = deps.execGh || defaultExecGh;
  const sleep = deps.sleep || defaultSleep;
  const maxPolls = opts.maxPolls ?? MAX_POLLS;
  const pollMs = opts.pollIntervalMs ?? POLL_MS;

  let snap = viewPr(execGh, opts.pr, opts.repo);
  let blockedRetries = 0;
  for (let i = 1; i < maxPolls; i += 1) {
    if (!snap.ok || (snap.state === 'OPEN' && opts.headSha && snap.headRefOid !== opts.headSha) || (snap.state === 'OPEN' && snap.mergeStateStatus === 'UNKNOWN')) {
      await sleep(pollMs);
      snap = viewPr(execGh, opts.pr, opts.repo);
      continue;
    }
    if (snap.state === 'OPEN' && snap.mergeStateStatus === 'BLOCKED' && blockedRetries < BLOCKED_RETRIES) {
      blockedRetries += 1;
      await sleep(pollMs);
      snap = viewPr(execGh, opts.pr, opts.repo);
      continue;
    }
    break;
  }

  if (!snap.ok) return ok('failed', 'UNKNOWN', 'UNKNOWN', snap.error);
  if (snap.state === 'MERGED') return ok('merged', 'MERGED', snap.mergeStateStatus, 'already merged');
  if (snap.state !== 'OPEN') return ok('failed', snap.state, snap.mergeStateStatus, `PR state=${snap.state}`);
  if (opts.headSha && snap.headRefOid !== opts.headSha) {
    return ok('failed', snap.state, snap.mergeStateStatus, `head SHA mismatch (${snap.headRefOid})`);
  }
  if (opts.mode === 'direct') return directMerge(execGh, opts, snap.mergeStateStatus);

  if (snap.mergeStateStatus === 'CLEAN') {
    const res = directMerge(execGh, opts, 'CLEAN');
    if (res.merged) return res;
    const post = viewPr(execGh, opts.pr, opts.repo);
    if (post.ok && post.state === 'MERGED') return ok('merged', 'MERGED', post.mergeStateStatus, 'merged concurrently');
    if (post.ok && post.state === 'OPEN' && (post.mergeStateStatus === 'BLOCKED' || post.mergeStateStatus === 'BEHIND')) {
      return autoMerge(execGh, opts, post);
    }
    return res;
  }
  if (snap.mergeStateStatus === 'BLOCKED' || snap.mergeStateStatus === 'BEHIND') return autoMerge(execGh, opts, snap);
  return ok('failed', snap.state, snap.mergeStateStatus, `unsafe mergeStateStatus=${snap.mergeStateStatus}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv.slice(2);
  const get = (flag, fallback = '') => {
    const idx = argv.indexOf(flag);
    return idx >= 0 ? argv[idx + 1] ?? fallback : fallback;
  };
  const opts = {
    pr: get('--pr'),
    repo: get('--repo', process.env.GITHUB_REPOSITORY || ''),
    mode: get('--mode', 'direct'),
    headSha: get('--head-sha'),
  };
  if (!opts.pr || !opts.repo || (opts.mode !== 'native' && opts.mode !== 'direct')) {
    console.error('用法: node scripts/merge-pr.mjs --pr <url|num> --repo <owner/repo> --mode <native|direct> [--head-sha <sha>]');
    process.exit(1);
  }
  mergePr(opts)
    .then((res) => console.log(JSON.stringify(res)))
    .catch((err) => {
      console.error(err.message);
      process.exit(1);
    });
}
