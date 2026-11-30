import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { git, jsonFile } from '../server/lib/remoteWorkspaceProtocol.mjs'
import { fixture } from './helpers/remote-workspace-test-fixture.mjs'

test('기준 커밋이 뒤처진 worker에는 전체 이력 대신 작은 증분 bundle만 전송한다', async (t) => {
  const f = await fixture(t)
  await writeFile(path.join(f.integration, 'feature.txt'), 'next baseline\n')
  await git(f.integration, ['add', 'feature.txt']); await git(f.integration, ['commit', '-m', '[김용민] 기준선 변경'])
  const baseCommit = await git(f.integration, ['rev-parse', 'HEAD'])
  const lease = await f.acquire()
  assert.equal(lease.baselineMode, 'delta')
  assert.equal(lease.baseCommit, baseCommit)
  assert.equal((await f.remote.artifacts.manifest(lease.leaseId, 'baseline')).size < 100_000, true)
  assert.equal(await git(f.worker, ['rev-parse', 'HEAD']), baseCommit)
})

test('공통 기준을 확인할 수 없는 worker는 전체 이력 전송으로 우회하지 않는다', async (t) => {
  const f = await fixture(t)
  await writeFile(path.join(f.worker, 'feature.txt'), 'worker-only\n')
  await git(f.worker, ['add', 'feature.txt']); await git(f.worker, ['commit', '-m', '[김용민] 원격 전용 변경'])
  await f.observe()
  await assert.rejects(() => f.acquire(), (error) => {
    assert.equal(error.reasonCode, 'REMOTE_WORKSPACE_BOOTSTRAP_REQUIRED')
    assert.match(error.message, /fork1\([0-9a-f]{10}, 메인에 없는 커밋\)/, '건너뛴 worker와 이유를 알린다')
    return true
  })
  assert.equal(Object.keys(f.remote.state.leases).length, 0)
})

test('메인 이력이 다시 쓰여 기준을 잃은 worker는 건너뛰고 공통 기준이 있는 worker를 배정한다', async (t) => {
  const f = await fixture(t, { remoteWorkers: 2 })
  // fork1: 메인에 반영된 뒤 메인 쪽 이력이 다시 쓰인 커밋에 머문다(메인에 객체는 있으나 메인 HEAD의 조상이 아님).
  await writeFile(path.join(f.worker, 'feature.txt'), 'integrated before rewrite\n')
  await git(f.worker, ['add', 'feature.txt']); await git(f.worker, ['commit', '-m', '[김용민] 반영 후 메인에서 다시 쓰인 커밋'])
  await git(f.integration, ['fetch', f.worker, 'HEAD:refs/heads/rewritten-original'])
  await writeFile(path.join(f.integration, 'feature.txt'), 'integrated before rewrite\n')
  await git(f.integration, ['add', 'feature.txt']); await git(f.integration, ['commit', '-m', '[김용민] 반영 후 메인에서 다시 쓰인 커밋', '--author', '다른 작성자 <other@example.invalid>'])
  const baseCommit = await git(f.integration, ['rev-parse', 'HEAD'])
  await f.observe()
  const lease = await f.acquire()
  assert.equal(lease.workspaceId, 'fork2', '기준을 잃은 fork1 대신 fork2를 배정한다')
  assert.equal(lease.projectRoot, f.extraWorkers[0])
  assert.equal(lease.baselineMode, 'delta')
  assert.equal(lease.baseCommit, baseCommit)
  assert.equal(await git(f.extraWorkers[0], ['rev-parse', 'HEAD']), baseCommit)

  // 남은 worker가 모두 기준을 잃었으면 기존처럼 배정하지 않고 이유를 알린다.
  await assert.rejects(() => f.acquire('delegation-2'), (error) => {
    assert.equal(error.reasonCode, 'REMOTE_WORKSPACE_BOOTSTRAP_REQUIRED')
    assert.match(error.message, /fork1\([0-9a-f]{10}, 메인 이력에서 이어지지 않음\)/)
    assert.deepEqual(error.skippedWorkers.map((item) => item.workspaceId), ['fork1'])
    return true
  })
})

test('이전 전송 버전의 승인 기록은 새 버전에서 자동 재활성화되지 않는다', async (t) => {
  const f = await fixture(t)
  const approval = Object.values(f.remote.state.pools)[0]
  approval.protocolVersion = 1
  assert.equal(f.remote.snapshot('macbook').remotePools[0].approved, false)
  await assert.rejects(() => f.acquire(), /REMOTE_WORKSPACE_POOL_NOT_APPROVED/)
  assert.equal(Object.keys(f.remote.state.leases).length, 0)
})

test('prepare 응답 유실·Runner 재시작은 같은 lease/receipt만 재사용한다', async (t) => {
  const f = await fixture(t)
  f.lose('prepare')
  await assert.rejects(f.acquire(), /lost response/)
  const stored = Object.values(f.remote.state.leases)[0]
  await f.restartAgent()
  const lease = await f.acquire()
  assert.equal(lease.leaseId, stored.leaseId)
  assert.equal(Object.keys(f.agent().state.leases).length, 1)
  const prepare = Object.values(stored.operations)[0]
  await assert.rejects(() => f.agent().execute({ ...prepare, lease: { ...prepare.lease, branch: 'other' } }), /REMOTE_WORKSPACE_OPERATION_CONFLICT/)
  await assert.rejects(() => f.agent().validateDispatch({ workspaceLease: { ...lease, ownership: { ...lease.ownership, generation: 2 } }, strategy: 'resume', targetConversationId: 'conversation-1' }), /ASSIGNMENT_MISMATCH/)
  await assert.rejects(() => f.agent().validateDispatch({ workspaceLease: lease, strategy: 'resume', targetConversationId: 'another' }), /CONVERSATION_MISMATCH/)
})

test('runtime 경합은 Git을 변경하지 않고 명시적 prepare 복구 뒤 같은 lease만 준비한다', async (t) => {
  const f = await fixture(t)
  const head = await git(f.worker, ['rev-parse', 'HEAD'])
  f.active(true)
  await assert.rejects(() => f.acquire(), /RUNTIME_ACTIVE/)
  const lease = Object.values(f.remote.state.leases)[0]
  assert.equal(await git(f.worker, ['rev-parse', 'HEAD']), head)
  assert.equal(await git(f.worker, ['branch', '--show-current']), 'main')
  assert.equal(await jsonFile(path.join(f.worker, '.ai-session.json')), null)
  await assert.rejects(() => f.remote.retryPreparation(lease.leaseId, { confirmed: true, expectedLeaseId: lease.leaseId, generation: 2 }), /CONFIRMATION_REQUIRED/)
  f.active(false)
  const prepared = await f.remote.retryPreparation(lease.leaseId, { confirmed: true, expectedLeaseId: lease.leaseId, generation: 1 })
  assert.equal(prepared.leaseId, lease.leaseId)
  assert.equal(Object.keys(f.agent().state.leases).length, 1)
})

test('실제 Git: 명시한 원격 풀은 고정 대화에 증분 기준선을 배정하고 요청 중복을 재사용한다', async (t) => {
  const f = await fixture(t)
  const baseline = await git(f.worker, ['rev-parse', 'HEAD'])
  await writeFile(path.join(f.integration, 'main-latest.txt'), '메인 최신 변경\n')
  await git(f.integration, ['add', 'main-latest.txt'])
  await git(f.integration, ['commit', '-m', '[김용민] 메인 최신 기준'])
  const latest = await git(f.integration, ['rev-parse', 'HEAD'])
  const request = { machineId: 'macbook', workspacePoolId: 'mac-pool', requestId: 'fixed-to-pool',
    mapId: 'map', cardId: 'card', conversationId: 'fixed-conversation' }
  const lease = await f.facade.acquire(request)
  assert.equal(lease.projectRoot, f.worker)
  assert.equal(lease.baseCommit, latest)
  assert.equal(lease.baselineCommit, baseline)
  assert.equal(lease.baselineMode, 'delta')
  assert.equal(lease.ownership.machineId, 'macbook')
  assert.equal((await jsonFile(path.join(f.worker, '.ai-session.json'))).conversationId, 'fixed-conversation')
  assert.equal(await git(f.worker, ['rev-parse', 'HEAD']), latest)
  assert.equal((await f.facade.acquire(request)).leaseId, lease.leaseId)
  await f.agent().validateDispatch({ strategy: 'resume', targetConversationId: 'fixed-conversation', workspaceLease: lease })
  await assert.rejects(f.agent().validateDispatch({ strategy: 'resume', targetConversationId: 'other-conversation', workspaceLease: lease }), { reasonCode: 'REMOTE_WORKSPACE_CONVERSATION_MISMATCH' })
})
