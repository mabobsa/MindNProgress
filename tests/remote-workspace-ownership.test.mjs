import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { WorkspacePoolManager } from '../server/lib/workspacePool.mjs'
import { RemoteWorkspacePool } from '../server/lib/remoteWorkspacePool.mjs'
import { git, jsonFile, workspaceLock } from '../server/lib/remoteWorkspaceProtocol.mjs'
import { fixture } from './helpers/remote-workspace-test-fixture.mjs'

test('물리 잠금과 coordinator 소유권은 다른 풀의 동시 점유를 차단한다', async (t) => {
  const f = await fixture(t)
  await workspaceLock(f.worker, () => assert.rejects(() => f.acquire(), /REMOTE_WORKSPACE_LOCKED/))
  assert.equal(await git(f.worker, ['branch', '--show-current']), 'main')
  assert.equal(await jsonFile(path.join(f.worker, '.ai-session.json')), null)
  const localWorker = { id: 'fork1', root: f.worker }
  const release = await f.local.claimLocalWorkspace(localWorker)
  await release()
  assert.ok(await jsonFile(path.join(f.worker, '.git', 'mnp-local-owner.json')))
})

test('local 통합 잠금을 가진 진행 중 lease는 remote 통합에서 변경하지 않는다', async (t) => {
  const f = await fixture(t), lease = await f.acquire()
  f.local.state.integrationLeaseId = 'existing-local-lease'
  f.local.state.leases['existing-local-lease'] = { status: 'integrating', marker: 'user-owned' }
  await f.local.persist()
  await writeFile(path.join(f.worker, 'feature.txt'), 'remote change\n'); await f.checkpoint(lease)
  const result = await f.remote.finalize(lease.leaseId, { childStatus: 'completed' })
  assert.equal(result.status, 'waiting-integration')
  assert.equal(f.local.state.integrationLeaseId, 'existing-local-lease')
  assert.deepEqual(f.local.state.leases['existing-local-lease'], { status: 'integrating', marker: 'user-owned' })
  assert.equal(await readFile(path.join(f.integration, 'feature.txt'), 'utf8'), 'baseline\n')
})

test('등록 승인·보고 만료·artifact 머신 귀속 및 원격 소유 Fork 로컬 동기화를 차단한다', async (t) => {
  const f = await fixture(t), report = f.remote.report('macbook')
  await assert.rejects(() => f.remote.approve('macbook', { poolId: report.poolId, registryDigest: 'b'.repeat(64), enabled: true }), /REGISTRATION_MISMATCH/)
  const lease = await f.acquire()
  await assert.rejects(() => f.remote.artifactRequest('other-machine', lease.leaseId, 'baseline', 'manifest', 'GET'), /ASSIGNMENT_MISMATCH/)
  assert.equal(await f.local.claimLocalWorkspace({ id: 'fork1', root: f.worker }), null)
  const localGuard = new WorkspacePoolManager({ stateFile: path.join(f.root, 'guard.json') })
  localGuard.registry = { ...f.local.registry, workers: [{ id: 'fork1', root: f.worker }], workspaces: [f.local.registry.integration, { id: 'fork1', root: f.worker }] }
  localGuard.state = { integrationLeaseId: null, leases: {}, workspaces: { fork1: { status: 'idle' } } }
  await assert.rejects(() => localGuard.synchronizeIdleWorkersToIntegration(), /원격 coordinator/)
  await f.remote.observe('macbook', undefined)
  assert.equal(f.remote.snapshot('macbook').remotePools[0].stale, true)
  assert.ok(f.remote.poolForWorkspace(f.worker, 'macbook'))
  assert.throws(() => f.remote.pool('macbook'), /RUNNER_STALE/)
})

test('최초 Runner 보고 전에도 coordinator ID는 서버 재시작 후 유지된다', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'mnp-coordinator-test-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const options = { local: {}, stateFile: path.join(root, '_state.json'), mainMachineId: () => 'main' }
  const first = new RemoteWorkspacePool(options)
  await first.initialize()
  const restarted = new RemoteWorkspacePool(options)
  await restarted.initialize()
  assert.equal(restarted.state.coordinatorId, first.state.coordinatorId)
})
