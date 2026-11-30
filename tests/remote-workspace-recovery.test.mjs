import assert from 'node:assert/strict'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { RemoteWorkspacePool } from '../server/lib/remoteWorkspacePool.mjs'
import { git, jsonFile, saveJson } from '../server/lib/remoteWorkspaceProtocol.mjs'
import { fixture, remoteConflict } from './helpers/remote-workspace-test-fixture.mjs'

test('재시작 후 이전 버전의 staging 복구 경로는 유지하고 큰 저장소만 정리한다', async (t) => {
  const f = await fixture(t), lease = await f.acquire()
  await f.remote.checkpoint(lease.leaseId, { requestId: 'no-change', jobId: lease.jobId,
    mapId: 'map', cardId: 'card', conversationId: 'conversation-1', paths: [], confirmNoChanges: true })
  await f.remote.finalize(lease.leaseId, { childStatus: 'completed' })
  const stagingRoot = path.join(f.remote.root, 'staging', lease.leaseId)
  const archive = path.join(stagingRoot, 'workspace-drift', 'fork1', 'legacy-archive')
  await mkdir(path.join(archive, 'untracked'), { recursive: true })
  await writeFile(path.join(archive, 'untracked', 'review.txt'), 'legacy recovery\n')
  await mkdir(path.join(stagingRoot, 'repository'))
  await writeFile(path.join(stagingRoot, 'repository', 'large-worktree.txt'), 'discardable checkout\n')
  await saveJson(path.join(stagingRoot, 'state.json'), { leases: {} })
  const stored = f.remote.state.leases[lease.leaseId]
  stored.result.driftArchive = archive; stored.cleanupPending = true
  await saveJson(path.join(stagingRoot, 'job-results', `${lease.jobId}.json`), stored.result)
  await f.remote.persist()

  const restarted = new RemoteWorkspacePool({ local: f.local, stateFile: f.remote.stateFile,
    mainMachineId: f.remote.mainMachineId, callRunner: f.remote.callRunner })
  await restarted.initialize()
  await restarted.cleanupCompletedLeases()
  assert.equal(restarted.state.leases[lease.leaseId].cleanupPending, false)
  assert.equal(restarted.state.leases[lease.leaseId].result.driftArchive, archive)
  assert.equal(await readFile(path.join(archive, 'untracked', 'review.txt'), 'utf8'), 'legacy recovery\n')
  assert.equal((await jsonFile(path.join(stagingRoot, 'job-results', `${lease.jobId}.json`))).driftArchive, archive)
  await assert.rejects(() => stat(path.join(stagingRoot, 'repository')), { code: 'ENOENT' })
  await assert.rejects(() => stat(path.join(stagingRoot, 'state.json')), { code: 'ENOENT' })
})

test('충돌 해결 명령을 모르는 이전 Runner는 메인을 바꾸지 않고 갱신 안내로 격리하며 갱신 후 재시도로 이어간다', async (t) => {
  const f = await fixture(t)
  const callRunner = f.remote.callRunner
  f.remote.callRunner = async (machineId, pathname, options) => {
    if (String(options?.body?.action).startsWith('integrate-')) throw Object.assign(new Error('REMOTE_WORKSPACE_ACTION_INVALID'), { code: 'REMOTE_WORKSPACE_ACTION_INVALID' })
    return callRunner(machineId, pathname, options)
  }
  const { lease, mainHead, awaiting: held } = await remoteConflict(f)
  assert.equal(held.status, 'quarantined'); assert.equal(held.reasonCode, 'REMOTE_WORKSPACE_ACTION_INVALID')
  assert.match(held.reason, /서브 머신의 MnP를 갱신/)
  assert.equal(f.remote.state.leases[lease.leaseId].pendingOperation, undefined)
  assert.equal(await git(f.integration, ['rev-parse', 'HEAD']), mainHead)
  f.remote.callRunner = callRunner
  const queued = await f.remote.retryIntegration(lease.leaseId, { confirmed: true, expectedHead: f.remote.state.leases[lease.leaseId].headCommit })
  assert.equal(queued.phase, 'integration-requeued')
  const awaiting = await f.remote.finalize(lease.leaseId, { childStatus: 'completed' })
  assert.equal(awaiting.status, 'awaiting-conflict-resolution'); assert.equal(awaiting.integrationBranch, `mnp/integrate/${lease.jobId}-2`)
  assert.equal(f.remote.state.leases[lease.leaseId].integrationHistory.length, 1)
})

test('충돌 해결이 중단된 원격 통합도 재시도로 Fork의 진행 중 충돌을 보존 정리하고 새 회차로 다시 준비한다', async (t) => {
  const f = await fixture(t)
  const { lease, awaiting } = await remoteConflict(f)
  await writeFile(path.join(f.worker, 'scratch.txt'), 'partial resolution note\n')
  await assert.rejects(() => f.remote.retryIntegration(lease.leaseId, { confirmed: true, expectedHead: 'a'.repeat(40) }),
    { reasonCode: 'REMOTE_WORKSPACE_RECOVERY_CONFIRMATION_REQUIRED' })
  const queued = await f.remote.retryIntegration(lease.leaseId, { confirmed: true, expectedHead: f.remote.state.leases[lease.leaseId].headCommit })
  assert.equal(queued.status, 'waiting-integration'); assert.equal(queued.previousResult.status, 'awaiting-conflict-resolution')
  const again = await f.remote.finalize(lease.leaseId, { childStatus: 'completed' })
  assert.equal(again.status, 'awaiting-conflict-resolution'); assert.equal(again.conflictRound, 1)
  assert.equal(again.integrationBranch, `mnp/integrate/${lease.jobId}-2`); assert.notEqual(again.integrationBranch, awaiting.integrationBranch)
  assert.equal(await git(f.worker, ['branch', '--show-current']), again.integrationBranch)
  const drift = f.agent().state.leases[lease.leaseId].remoteDriftArchives.at(-1)
  assert.equal(await readFile(path.join(drift, 'untracked', 'scratch.txt'), 'utf8'), 'partial resolution note\n')
  await writeFile(path.join(f.worker, 'feature.txt'), 'merged result\n'); await git(f.worker, ['add', 'feature.txt'])
  assert.equal((await f.remote.completeConflictResolution(lease.leaseId, { childStatus: 'completed' })).status, 'completed')
  assert.equal(await readFile(path.join(f.integration, 'feature.txt'), 'utf8'), 'merged result\n')
})

test('수정 전 staging 방식에서 격리된 기록도 재시도로 봉인 결과부터 통합하고 남은 staging 사본을 정리한다', async (t) => {
  const f = await fixture(t), lease = await f.acquire()
  await writeFile(path.join(f.worker, 'feature.txt'), 'remote change\n'); await f.checkpoint(lease)
  // 봉인까지만 진행하고, 수정 전 서버가 남긴 형식의 격리 기록과 미완성 staging 사본을 만든다.
  const stored = f.remote.state.leases[lease.leaseId]
  const sealed = await f.remote.command(stored, 'seal', { checkpointRound: stored.checkpoints.length })
  Object.assign(stored, { headCommit: sealed.headCommit, checkpoints: sealed.checkpoints, sealed: true, resultMode: sealed.resultMode, status: 'quarantined' })
  const repository = path.join(f.remote.root, 'staging', lease.leaseId, 'repository')
  stored.result = { status: 'quarantined', leaseId: lease.leaseId, jobId: lease.jobId,
    reason: `Command failed: git --no-optional-locks -C ${repository} switch ${lease.branch}\nerror: unable to create file Assets/Deep/Name.strings: Filename too long\n` }
  await f.remote.persist()
  await mkdir(repository, { recursive: true }); await writeFile(path.join(repository, 'partial.txt'), 'partial checkout\n')
  await assert.rejects(() => f.remote.retryIntegration(lease.leaseId, { confirmed: false, expectedHead: stored.headCommit }),
    { reasonCode: 'REMOTE_WORKSPACE_RECOVERY_CONFIRMATION_REQUIRED' })
  const queued = await f.remote.retryIntegration(lease.leaseId, { confirmed: true, expectedHead: stored.headCommit })
  assert.equal(queued.status, 'waiting-integration'); assert.equal(queued.phase, 'integration-requeued')
  assert.match(queued.previousResult.reason, /Filename too long/)
  assert.deepEqual(await f.remote.retryIntegration(lease.leaseId, {}), queued, '같은 재시도는 같은 기록을 돌려준다')
  const result = await f.remote.finalize(lease.leaseId, { childStatus: 'completed' })
  assert.equal(result.status, 'completed'); assert.equal(result.remoteReleased, true)
  assert.equal(await readFile(path.join(f.integration, 'feature.txt'), 'utf8'), 'remote change\n')
  await assert.rejects(() => stat(path.join(f.remote.root, 'staging', lease.leaseId)), { code: 'ENOENT' })
})
