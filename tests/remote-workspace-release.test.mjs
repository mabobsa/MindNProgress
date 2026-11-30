import assert from 'node:assert/strict'
import { stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { git, jsonFile } from '../server/lib/remoteWorkspaceProtocol.mjs'
import { commitMain, fixture } from './helpers/remote-workspace-test-fixture.mjs'

test('완료 후 산출물 정리가 실패하면 결과는 유지하고 다음 배정을 차단한 뒤 재시도한다', async (t) => {
  const f = await fixture(t), lease = await f.acquire()
  await writeFile(path.join(f.worker, 'feature.txt'), 'remote change\n'); await f.checkpoint(lease)
  const cleanup = f.remote.artifacts.cleanup.bind(f.remote.artifacts)
  f.remote.artifacts.cleanup = async () => { throw new Error('simulated cleanup failure') }
  assert.equal((await f.remote.finalize(lease.leaseId, { childStatus: 'completed' })).status, 'completed')
  assert.equal(f.remote.state.leases[lease.leaseId].cleanupPending, true)
  await assert.rejects(() => f.acquire('delegation-2'), /REMOTE_WORKSPACE_CLEANUP_REQUIRED/)
  f.remote.artifacts.cleanup = cleanup
  await f.observe()
  const next = await f.acquire('delegation-2')
  assert.notEqual(next.leaseId, lease.leaseId)
  assert.equal(f.remote.state.leases[lease.leaseId].cleanupPending, false)
  await assert.rejects(() => stat(path.join(f.remote.artifacts.root, lease.leaseId)), { code: 'ENOENT' })
})

test('release 응답 유실은 통합 완료와 worker 반환을 구분하고 멱등 복구한다', async (t) => {
  const f = await fixture(t), lease = await f.acquire()
  await writeFile(path.join(f.worker, 'feature.txt'), 'remote change\n'); await f.checkpoint(lease)
  f.lose('release')
  await assert.rejects(() => f.remote.finalize(lease.leaseId, { childStatus: 'completed' }), /lost response/)
  assert.equal(f.remote.state.leases[lease.leaseId].status, 'release-pending')
  assert.ok(await jsonFile(path.join(f.remote.artifacts.directory(lease.leaseId, 'result'), 'manifest.json')))
  await assert.rejects(() => f.acquire('other'), /사용 가능한 원격 worker/)
  await f.restartAgent()
  const result = await f.remote.finalize(lease.leaseId, { childStatus: 'completed' })
  assert.equal(result.status, 'completed')
  assert.equal(result.remoteReleased, true)
})

test('실행 전 정책 실패로 격리된 lease는 최신 메인 증분으로 결과 없이 반환하고 기록을 보존한다', async (t) => {
  const f = await fixture(t), lease = await f.acquire('unstarted-policy')
  await f.remote.bindConversation(lease.leaseId, 'conversation-1')
  const failure = '대상 대화의 위임 규칙 적용·확인에 실패해 작업을 시작하지 않았습니다.'
  await f.remote.quarantine(lease.leaseId, failure)
  const mainHead = await commitMain(f, 'main-next.txt', '메인 진행\n')
  await f.observe()
  const result = await f.remote.releaseUnstarted(lease.leaseId, { reason: '실행 전 실패 반환', evidence: { kind: 'operator' } })
  assert.equal(result.status, 'cancelled'); assert.equal(result.releaseKind, 'unstarted'); assert.equal(result.remoteReleased, true)
  assert.equal(result.idleCommit, mainHead); assert.equal(result.releaseMode, 'delta')
  assert.equal(result.previousResult.status, 'quarantined'); assert.equal(result.previousResult.reason, failure)
  const stored = f.remote.state.leases[lease.leaseId]
  assert.equal(stored.status, 'completed'); assert.equal(stored.cleanupPending, false)
  assert.equal(stored.unstartedRelease.previousStatus, 'quarantined')
  assert.deepEqual(Object.values(stored.operations).map((item) => item.action).sort(), ['bind', 'prepare', 'quarantine', 'release'])
  assert.equal(await git(f.worker, ['rev-parse', 'HEAD']), mainHead)
  assert.equal(await git(f.worker, ['branch', '--show-current']), 'mnp/idle/fork1')
  assert.equal(await git(f.worker, ['rev-parse', `refs/heads/${lease.branch}`]), lease.baseCommit)
  assert.equal(await jsonFile(path.join(f.worker, '.ai-session.json')), null)
  assert.ok(await jsonFile(path.join(f.worker, '.git', 'mnp-remote-owner.json')))
  assert.equal(f.agent().state.leases[lease.leaseId].status, 'completed')
  await assert.rejects(() => f.agent().validateDispatch({ workspaceLease: lease, strategy: 'resume', targetConversationId: 'conversation-1' }), /RECOVERY_REQUIRED/)
  assert.deepEqual(await f.remote.releaseUnstarted(lease.leaseId, { reason: '같은 요청 반복' }), result)
  await f.observe()
  const next = await f.acquire('after-unstarted')
  assert.equal(next.ownership.generation, 2); assert.equal(next.baseCommit, mainHead); assert.equal(next.baselineMode, 'present')
})

test('결과 없는 반환의 응답 유실은 같은 시도 영수증으로만 확인하고 그동안 새 배정을 막는다', async (t) => {
  const f = await fixture(t), lease = await f.acquire('lost-unstarted-release')
  await f.remote.quarantine(lease.leaseId, '정책 준비 실패'); await f.observe()
  f.lose('release')
  await assert.rejects(() => f.remote.releaseUnstarted(lease.leaseId, { evidence: { kind: 'operator' } }), /lost response/)
  const stored = f.remote.state.leases[lease.leaseId]
  assert.equal(stored.status, 'release-pending')
  const attempt = stored.unstartedRelease.attempt
  assert.ok(attempt)
  await assert.rejects(() => f.acquire('other'), /사용 가능한 원격 worker/)
  await f.restartAgent()
  const result = await f.remote.releaseUnstarted(lease.leaseId, { evidence: { kind: 'operator' } })
  assert.equal(result.releaseKind, 'unstarted'); assert.equal(stored.unstartedRelease.attempt, attempt)
  assert.equal(Object.values(stored.operations).filter((item) => item.action === 'release').length, 1)
})
