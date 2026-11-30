import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { git } from '../server/lib/remoteWorkspaceProtocol.mjs'
import { commitMain, fixture } from './helpers/remote-workspace-test-fixture.mjs'

test('실행 흔적이나 근거가 부족하면 결과 없는 반환을 거절하고 격리를 유지한다', async (t) => {
  const checkpointed = await fixture(t), withCheckpoint = await checkpointed.acquire('checkpointed')
  await writeFile(path.join(checkpointed.worker, 'feature.txt'), 'remote change\n'); await checkpointed.checkpoint(withCheckpoint)
  await checkpointed.remote.quarantine(withCheckpoint.leaseId, '확인 필요'); await checkpointed.observe()
  await assert.rejects(() => checkpointed.remote.releaseUnstarted(withCheckpoint.leaseId, { evidence: { kind: 'operator' } }), { code: 'REMOTE_WORKSPACE_UNSTARTED_EVIDENCE_REQUIRED' })
  assert.equal(checkpointed.remote.state.leases[withCheckpoint.leaseId].status, 'quarantined')

  const dirty = await fixture(t), dirtyLease = await dirty.acquire('dirty')
  await dirty.remote.quarantine(dirtyLease.leaseId, '정책 준비 실패')
  await writeFile(path.join(dirty.worker, 'unexpected.txt'), '실행 흔적\n'); await dirty.observe()
  await assert.rejects(() => dirty.remote.releaseUnstarted(dirtyLease.leaseId, { evidence: { kind: 'operator' } }), { code: 'REMOTE_WORKSPACE_UNSTARTED_EVIDENCE_REQUIRED' })
  assert.equal(await git(dirty.worker, ['branch', '--show-current']), dirtyLease.branch)
  assert.equal(dirty.remote.state.leases[dirtyLease.leaseId].status, 'quarantined')

  const running = await fixture(t), runningLease = await running.acquire('running')
  await running.remote.quarantine(runningLease.leaseId, '정책 준비 실패')
  running.active(true); await running.observe()
  await assert.rejects(() => running.remote.releaseUnstarted(runningLease.leaseId, { evidence: { kind: 'operator' } }), { code: 'REMOTE_WORKSPACE_UNSTARTED_EVIDENCE_REQUIRED' })

  // 운영자 반환은 최신 Runner 보고가 lease를 반영해야 한다.
  const stale = await fixture(t), staleLease = await stale.acquire('stale-report')
  await stale.remote.quarantine(staleLease.leaseId, '정책 준비 실패')
  await assert.rejects(() => stale.remote.releaseUnstarted(staleLease.leaseId, { evidence: { kind: 'operator' } }), { code: 'REMOTE_WORKSPACE_UNSTARTED_EVIDENCE_REQUIRED' })
  assert.equal(stale.remote.state.leases[staleLease.leaseId].status, 'quarantined')
  assert.equal(stale.remote.state.leases[staleLease.leaseId].unstartedRelease, undefined)

  const diverged = await fixture(t), divergedLease = await diverged.acquire('diverged')
  const failure = '정책 준비 실패'
  await diverged.remote.quarantine(divergedLease.leaseId, failure); await diverged.observe()
  const tree = await git(diverged.integration, ['rev-parse', 'HEAD^{tree}'])
  await git(diverged.integration, ['reset', '--hard', await git(diverged.integration, ['commit-tree', tree, '-m', '[김용민] 이력 재작성'])])
  await assert.rejects(() => diverged.remote.releaseUnstarted(divergedLease.leaseId, { evidence: { kind: 'operator' } }), { code: 'REMOTE_WORKSPACE_BASE_DIVERGED' })
  const restored = diverged.remote.state.leases[divergedLease.leaseId]
  assert.equal(restored.status, 'quarantined'); assert.equal(restored.result.reason, failure)
  assert.equal(restored.unstartedRelease.attempt, null); assert.equal(restored.unstartedRelease.attempts[0].code, 'REMOTE_WORKSPACE_BASE_DIVERGED')
  assert.equal(Object.values(restored.operations).some((item) => item.action === 'release'), false)
  assert.equal(await git(diverged.worker, ['branch', '--show-current']), divergedLease.branch)
})

test('dispatch 전 실패 정리는 보고 갱신 전에도 반환하고 실행 흔적이 있으면 기존처럼 격리한다', async (t) => {
  const f = await fixture(t)
  const lease = await f.facade.acquire({ machineId: 'macbook', workspacePoolId: 'mac-pool', requestId: 'before-dispatch',
    mapId: 'map', cardId: 'card', conversationId: 'conversation-1' })
  await f.facade.bindConversation(lease.leaseId, 'conversation-1')
  const mainHead = await commitMain(f, 'main-before-dispatch.txt', '정책 실패 사이 메인 진행\n')
  const result = await f.facade.cancelBeforeDispatch(lease.leaseId, '실행 정책 준비 실패')
  assert.equal(result.status, 'cancelled'); assert.equal(result.releaseKind, 'unstarted'); assert.equal(result.idleCommit, mainHead)
  assert.equal(f.remote.state.leases[lease.leaseId].unstartedRelease.evidence.kind, 'before-dispatch')
  assert.equal(f.remote.state.leases[lease.leaseId].unstartedRelease.previousStatus, 'leased')
  assert.equal(await f.facade.cancelBeforeDispatch('missing-local-lease', '로컬 경로'), null)
  await f.observe()
  const second = await f.acquire('with-checkpoint-before-dispatch')
  await writeFile(path.join(f.worker, 'feature.txt'), 'remote change\n'); await f.checkpoint(second)
  const held = await f.facade.cancelBeforeDispatch(second.leaseId, '실행 정책 준비 실패')
  assert.equal(held.status, 'quarantined')
  assert.equal(f.remote.state.leases[second.leaseId].status, 'quarantined')
  assert.equal(f.agent().state.leases[second.leaseId].status, 'quarantined')
})
