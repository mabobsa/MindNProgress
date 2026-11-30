import assert from 'node:assert/strict'
import { readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { git, jsonFile } from '../server/lib/remoteWorkspaceProtocol.mjs'
import { commitMain, fixture, remoteConflict } from './helpers/remote-workspace-test-fixture.mjs'

test('메인 충돌은 원격 Fork의 통합 브랜치에서 하위 AI가 해결하고 해결 후보만 메인에 반영한다', async (t) => {
  const f = await fixture(t)
  const { lease, mainHead, awaiting } = await remoteConflict(f)
  assert.equal(awaiting.status, 'awaiting-conflict-resolution'); assert.deepEqual(awaiting.unmergedFiles, ['feature.txt'])
  assert.equal(awaiting.conflictRound, 1); assert.equal(awaiting.integrationBaseCommit, mainHead)
  assert.equal(awaiting.integrationBranch, `mnp/integrate/${lease.jobId}-1`)
  // 메인은 바뀌지 않고 잠금도 잡지 않는다. Fork는 최신 메인 기준 통합 브랜치에 충돌을 남긴다.
  assert.equal(await git(f.integration, ['rev-parse', 'HEAD']), mainHead)
  assert.equal(await readFile(path.join(f.integration, 'feature.txt'), 'utf8'), 'main change\n')
  assert.equal(f.local.state.integrationLeaseId, null)
  assert.equal(await git(f.worker, ['branch', '--show-current']), awaiting.integrationBranch)
  assert.match(await readFile(path.join(f.worker, 'feature.txt'), 'utf8'), /<<<<<<<[\s\S]*main change[\s\S]*remote change/)
  const session = await jsonFile(path.join(f.worker, '.ai-session.json'))
  assert.equal(session.branch, lease.branch); assert.equal(session.integration.branch, awaiting.integrationBranch)
  // 충돌 해결 대화의 실행 전 검증은 통합 브랜치에서도 같은 lease로 통과한다.
  await f.agent().validateDispatch({ workspaceLease: lease, strategy: 'resume', targetConversationId: 'conversation-1' })
  assert.deepEqual(await f.remote.finalize(lease.leaseId, { childStatus: 'completed' }), awaiting, 'AI 해결 전에는 다시 준비하지 않는다')
  // 하위 AI가 해결한 것처럼 파일을 정리하고 stage한다. cherry-pick 마무리는 Runner가 한다.
  await writeFile(path.join(f.worker, 'feature.txt'), 'merged result\n'); await git(f.worker, ['add', 'feature.txt'])
  const result = await f.remote.completeConflictResolution(lease.leaseId, { childStatus: 'completed' })
  assert.equal(result.status, 'completed'); assert.equal(result.remoteReleased, true); assert.equal(result.conflictResolvedByAi, true)
  assert.equal(await readFile(path.join(f.integration, 'feature.txt'), 'utf8'), 'merged result\n')
  assert.equal(await git(f.integration, ['rev-parse', 'HEAD^']), mainHead)
  assert.equal(await git(f.integration, ['status', '--porcelain', '--untracked-files=all']), '')
  assert.equal(await git(f.worker, ['branch', '--show-current']), 'mnp/idle/fork1')
  assert.equal(await git(f.worker, ['rev-parse', 'HEAD']), await git(f.integration, ['rev-parse', 'HEAD']))
  await assert.rejects(() => stat(f.remote.integrationStore(lease.leaseId)), { code: 'ENOENT' })
})

test('충돌 해결 중 메인이 더 진행하면 해결 후보를 최신 메인 위에 다시 쌓는다', async (t) => {
  const f = await fixture(t)
  const { lease, awaiting } = await remoteConflict(f)
  assert.equal(awaiting.status, 'awaiting-conflict-resolution')
  const later = await commitMain(f, 'other.txt', 'while resolving\n')
  await writeFile(path.join(f.worker, 'feature.txt'), 'merged result\n'); await git(f.worker, ['add', 'feature.txt'])
  const result = await f.remote.completeConflictResolution(lease.leaseId, { childStatus: 'completed' })
  assert.equal(result.status, 'completed'); assert.equal(result.replayed, true); assert.equal(result.integrationBaseCommit, later)
  assert.equal(await git(f.integration, ['rev-parse', 'HEAD^']), later)
  assert.equal(await readFile(path.join(f.integration, 'feature.txt'), 'utf8'), 'merged result\n')
  assert.equal(await readFile(path.join(f.integration, 'other.txt'), 'utf8'), 'while resolving\n')
})

test('하위 AI가 충돌을 남기면 같은 통합 브랜치로 다시 요청하고 한도를 넘거나 실패하면 메인을 바꾸지 않고 격리한다', async (t) => {
  const f = await fixture(t)
  const { lease, mainHead, awaiting } = await remoteConflict(f)
  const second = await f.remote.completeConflictResolution(lease.leaseId, { childStatus: 'completed' })
  assert.equal(second.status, 'awaiting-conflict-resolution'); assert.equal(second.conflictRound, 2)
  assert.equal(second.integrationBranch, awaiting.integrationBranch)
  const third = await f.remote.completeConflictResolution(lease.leaseId, { childStatus: 'completed' })
  assert.equal(third.conflictRound, 3)
  const held = await f.remote.completeConflictResolution(lease.leaseId, { childStatus: 'completed' })
  assert.equal(held.status, 'quarantined'); assert.equal(held.reasonCode, 'REMOTE_INTEGRATION_CONFLICT_LIMIT')
  assert.equal(held.phase, 'remote-integration'); assert.deepEqual(held.unmergedFiles, ['feature.txt'])
  assert.equal(await git(f.integration, ['rev-parse', 'HEAD']), mainHead)

  const g = await fixture(t)
  const failed = await remoteConflict(g)
  const unresolved = await g.remote.completeConflictResolution(failed.lease.leaseId, { childStatus: 'failed', childError: '충돌 해결 중 중단' })
  assert.equal(unresolved.status, 'quarantined'); assert.equal(unresolved.reasonCode, 'REMOTE_INTEGRATION_CONFLICT_UNRESOLVED')
  assert.equal(unresolved.reason, '충돌 해결 중 중단')
  assert.equal(await git(g.integration, ['rev-parse', 'HEAD']), failed.mainHead)
})
