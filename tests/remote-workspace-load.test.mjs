import assert from 'node:assert/strict'
import { readdir, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { git } from '../server/lib/remoteWorkspaceProtocol.mjs'
import { commitMain, fixture } from './helpers/remote-workspace-test-fixture.mjs'

test('원격 통합 반복은 메인 서버에 staging이나 통합 저장소를 남기지 않는다', {
  skip: process.env.MNP_PERF_TEST !== '1' && 'MNP_PERF_TEST=1일 때 실행하는 원격 통합 부하 시험',
  timeout: 7_200_000,
}, async (t) => {
  const f = await fixture(t)
  const count = Number(process.env.MNP_REMOTE_INTEGRATION_LOAD_COUNT ?? 30)
  const phaseMs = {}
  async function measure(name, operation) {
    const startedAt = performance.now()
    try {
      return await operation()
    } finally {
      phaseMs[name] = (phaseMs[name] ?? 0) + performance.now() - startedAt
    }
  }
  const callRunner = f.remote.callRunner.bind(f.remote)
  f.remote.callRunner = (...args) => measure('mockRunner', () => callRunner(...args))

  const started = performance.now()
  const iterationMs = []
  for (let index = 0; index < count; index++) {
    const iterationStarted = performance.now()
    await measure('observe', () => f.observe())
    const lease = await measure('acquire', () => f.acquire(`load-${index}`))
    await measure('writeWorker', () => writeFile(path.join(f.worker, `load-${index}.txt`), `remote ${index}\n`))
    await measure('checkpoint', () => f.checkpoint(lease, [`load-${index}.txt`], `checkpoint-${index}`))
    // 다른 통합이 먼저 끝난 상황: 매 건 Git 객체로 메인 위에 다시 쌓는다.
    await measure('commitMain', () => commitMain(f, `main-${index}.txt`, `main ${index}\n`))
    const result = await measure('finalize', () => f.remote.finalize(lease.leaseId, { childStatus: 'completed' }))
    assert.equal(result.status, 'completed'); assert.equal(result.replayed, true)
    iterationMs.push(Math.round(performance.now() - iterationStarted))
  }
  const elapsed = Math.round(performance.now() - started)
  t.diagnostic(`remote integrations=${count} elapsedMs=${elapsed} averageMs=${Math.round(elapsed / count)}`)
  t.diagnostic(JSON.stringify({ iterationMs, phaseMs: Object.fromEntries(
    Object.entries(phaseMs).map(([name, duration]) => [name, Math.round(duration)]),
  ) }))
  await assert.rejects(() => stat(path.join(f.remote.root, 'staging')), { code: 'ENOENT' })
  assert.deepEqual(await readdir(path.join(f.remote.root, 'integration')).catch((error) => { if (error.code === 'ENOENT') return []; throw error }), [])
  assert.equal(await git(f.integration, ['status', '--porcelain', '--untracked-files=all']), '')
  assert.equal(Number(await git(f.integration, ['rev-list', '--count', 'HEAD'])), 1 + count * 2)
})
