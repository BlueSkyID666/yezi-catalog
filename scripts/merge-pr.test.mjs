import test from 'node:test';
import assert from 'node:assert/strict';
import { mergePr } from './merge-pr.mjs';

const sleep = async () => {};
const view = (o = {}) => ({
  status: 0,
  stdout: JSON.stringify({ state: 'OPEN', mergeStateStatus: 'CLEAN', autoMergeRequest: null, headRefOid: 'sha1', ...o }),
  stderr: '',
});

function mockGh(seq) {
  const calls = [];
  let i = 0;
  return {
    calls,
    execGh: (args) => {
      calls.push(args);
      if (i >= seq.length) throw new Error(`unexpected call #${i + 1}: ${args.join(' ')}`);
      return seq[i++];
    },
  };
}

test('CLEAN 时直接 squash merge 并校验 --match-head-commit', async () => {
  const { execGh, calls } = mockGh([view(), { status: 0, stdout: '', stderr: '' }]);
  const res = await mergePr({ pr: '10', repo: 'o/r', mode: 'native', headSha: 'sha1', maxPolls: 3, pollIntervalMs: 0 }, { execGh, sleep });
  assert.equal(res.status, 'merged');
  assert.deepEqual(calls[1], ['pr', 'merge', '10', '--repo', 'o/r', '--squash', '--match-head-commit', 'sha1']);
});

test('shaLagging + UNKNOWN + BLOCKED 轮询后变为 CLEAN 再合并', async () => {
  const { execGh, calls } = mockGh([
    view({ headRefOid: 'old' }),
    view({ mergeStateStatus: 'UNKNOWN' }),
    view({ mergeStateStatus: 'BLOCKED' }),
    view({ mergeStateStatus: 'CLEAN' }),
    { status: 0, stdout: '', stderr: '' },
  ]);
  const res = await mergePr({ pr: '11', repo: 'o/r', mode: 'native', headSha: 'sha1', maxPolls: 6, pollIntervalMs: 0 }, { execGh, sleep });
  assert.equal(res.status, 'merged');
  assert.ok(!calls[4].includes('--auto'));
});

test('BLOCKED 下 --auto 成功但 PR 仍 OPEN 返回 auto_merge_enabled', async () => {
  const { execGh } = mockGh([
    view({ mergeStateStatus: 'BLOCKED' }),
    view({ mergeStateStatus: 'BLOCKED' }),
    view({ mergeStateStatus: 'BLOCKED' }),
    { status: 0, stdout: '', stderr: '' },
    view({ mergeStateStatus: 'BLOCKED', autoMergeRequest: {} }),
  ]);
  const res = await mergePr({ pr: '12', repo: 'o/r', mode: 'native', headSha: 'sha1', maxPolls: 6, pollIntervalMs: 0 }, { execGh, sleep });
  assert.equal(res.status, 'auto_merge_enabled');
  assert.equal(res.merged, false);
});

test('BLOCKED 下 --auto 非 clean 失败绝不回退直接合并', async () => {
  const { execGh, calls } = mockGh([
    view({ mergeStateStatus: 'BLOCKED' }),
    view({ mergeStateStatus: 'BLOCKED' }),
    view({ mergeStateStatus: 'BLOCKED' }),
    { status: 1, stdout: '', stderr: 'Auto merge is not allowed' },
  ]);
  const res = await mergePr({ pr: '13', repo: 'o/r', mode: 'native', headSha: 'sha1', maxPolls: 6, pollIntervalMs: 0 }, { execGh, sleep });
  assert.equal(res.status, 'failed');
  assert.equal(calls.length, 4);
  assert.ok(calls[3].includes('--auto'));
});

test('--auto 报 in clean status：仅二次确认 CLEAN 才直接合并', async () => {
  const m1 = mockGh([
    view({ mergeStateStatus: 'BEHIND' }),
    { status: 1, stdout: '', stderr: 'Pull request is in clean status' },
    view({ mergeStateStatus: 'CLEAN' }),
    { status: 0, stdout: '', stderr: '' },
  ]);
  const r1 = await mergePr({ pr: '14', repo: 'o/r', mode: 'native', headSha: 'sha1', maxPolls: 3, pollIntervalMs: 0 }, { execGh: m1.execGh, sleep });
  assert.equal(r1.status, 'merged');

  const m2 = mockGh([
    view({ mergeStateStatus: 'BEHIND' }),
    { status: 1, stdout: '', stderr: 'Pull request is in clean status' },
    view({ mergeStateStatus: 'BLOCKED' }),
  ]);
  const r2 = await mergePr({ pr: '15', repo: 'o/r', mode: 'native', headSha: 'sha1', maxPolls: 3, pollIntervalMs: 0 }, { execGh: m2.execGh, sleep });
  assert.equal(r2.status, 'failed');
  assert.equal(m2.calls.length, 3);
});

test('DIRTY / DRAFT / UNSTABLE 与 head SHA 不匹配拒绝合并', async () => {
  for (const s of ['DIRTY', 'DRAFT', 'UNSTABLE']) {
    const { execGh, calls } = mockGh([view({ mergeStateStatus: s })]);
    const res = await mergePr({ pr: '16', repo: 'o/r', mode: 'native', headSha: 'sha1', maxPolls: 2, pollIntervalMs: 0 }, { execGh, sleep });
    assert.equal(res.status, 'failed', s);
    assert.equal(calls.length, 1);
  }
  const { execGh, calls } = mockGh([view({ headRefOid: 'old' }), view({ headRefOid: '' })]);
  const res = await mergePr({ pr: '17', repo: 'o/r', mode: 'native', headSha: 'new', maxPolls: 2, pollIntervalMs: 0 }, { execGh, sleep });
  assert.equal(res.status, 'failed');
  assert.equal(calls.length, 2);
});

test('CLEAN 直接合并恰逢变为 BEHIND 时降级启用 --auto', async () => {
  const { execGh, calls } = mockGh([
    view({ mergeStateStatus: 'CLEAN' }),
    { status: 1, stdout: '', stderr: 'Base branch was modified' },
    view({ mergeStateStatus: 'BEHIND' }),
    { status: 0, stdout: '', stderr: '' },
    view({ mergeStateStatus: 'BEHIND', autoMergeRequest: {} }),
  ]);
  const res = await mergePr({ pr: '18', repo: 'o/r', mode: 'native', headSha: 'sha1', maxPolls: 3, pollIntervalMs: 0 }, { execGh, sleep });
  assert.equal(res.status, 'auto_merge_enabled');
  assert.ok(calls[3].includes('--auto'));
});
