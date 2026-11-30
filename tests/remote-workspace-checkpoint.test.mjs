import assert from 'node:assert/strict'
import { mkdir, rm, stat, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { git } from '../server/lib/remoteWorkspaceProtocol.mjs'
import { fixture, message } from './helpers/remote-workspace-test-fixture.mjs'

test('원격 Fork는 무시 규칙 아래 추적 파일 삭제를 체크포인트하고 통합한다', async (t) => {
  const f = await fixture(t)
  const lease = await f.acquire()
  await writeFile(path.join(f.worker, '.gitignore'), '.ai-session.json\n/feature.txt\n')
  await unlink(path.join(f.worker, 'feature.txt'))
  const checkpoint = await f.checkpoint(lease, ['.gitignore', 'feature.txt'])
  assert.deepEqual(checkpoint.checkpoint.paths, ['.gitignore', 'feature.txt'])
  const result = await f.remote.finalize(lease.leaseId, { childStatus: 'completed' })
  assert.equal(result.status, 'completed')
  await assert.rejects(stat(path.join(f.integration, 'feature.txt')), { code: 'ENOENT' })
  assert.equal(await git(f.integration, ['status', '--porcelain']), '')
})

test('원격 Fork 체크포인트 제목은 Runner registry의 commitPrefix를 우선하고 없으면 전달된 계정 이름을 쓴다', async (t) => {
  for (const [remoteCommitPrefix, expectedTitle] of [['[원격팀]', `[원격팀] ${message.summary}`], [undefined, `[김용민] ${message.summary}`]]) {
    const f = await fixture(t, { remoteCommitPrefix }), lease = await f.acquire()
    await writeFile(path.join(f.worker, 'feature.txt'), 'remote prefix change\n')
    const result = await f.remote.checkpoint(lease.leaseId, { requestId: 'checkpoint-prefix', jobId: lease.jobId, mapId: 'map', cardId: 'card',
      conversationId: 'conversation-1', paths: ['feature.txt'], commitMessage: message, commitAuthorName: '김용민' })
    assert.equal(await git(f.worker, ['log', '-1', '--format=%s']), expectedTitle)
    assert.equal(result.checkpoint.commitPrefix, expectedTitle.slice(0, expectedTitle.indexOf(']') + 1))
  }
})

test('원격 Fork 체크포인트도 로컬과 같은 knowledge-inbox 경로 거부를 적용한다', async (t) => {
  const f = await fixture(t), lease = await f.acquire()
  const head = await git(f.worker, ['rev-parse', 'HEAD'])
  await mkdir(path.join(f.worker, 'knowledge-inbox'), { recursive: true })
  await writeFile(path.join(f.worker, 'knowledge-inbox', 'job-1.md'), 'proposal\n')
  await assert.rejects(() => f.checkpoint(lease, ['knowledge-inbox/job-1.md'], 'checkpoint-inbox'), (error) => {
    assert.equal(error.reasonCode, 'AI_WORKSPACE_CHECKPOINT_PATH_REJECTED')
    assert.match(error.message, /knowledge-inbox\/job-1\.md/)
    return true
  })
  assert.equal(await git(f.worker, ['rev-parse', 'HEAD']), head, '거부된 경로는 커밋하지 않는다')
  assert.match(await git(f.worker, ['status', '--porcelain=v1', '--untracked-files=all']), /knowledge-inbox\/job-1\.md/)

  // Runner HTTP 응답처럼 code만 전달돼도 같은 reasonCode로 보고한다.
  const callRunner = f.remote.callRunner
  f.remote.callRunner = async (...args) => {
    try { return await callRunner(...args) } catch (error) {
      throw Object.assign(new Error(error.message), { code: error.reasonCode ?? error.code, reasonCode: 'REMOTE_REQUEST_FAILED' })
    }
  }
  await assert.rejects(() => f.checkpoint(lease, ['knowledge-inbox/job-1.md'], 'checkpoint-inbox-http'), { reasonCode: 'AI_WORKSPACE_CHECKPOINT_PATH_REJECTED' })
  f.remote.callRunner = callRunner

  await rm(path.join(f.worker, 'knowledge-inbox'), { recursive: true, force: true })
  await writeFile(path.join(f.worker, 'feature.txt'), 'remote change\n')
  const checkpoint = await f.checkpoint(lease, ['feature.txt'], 'checkpoint-after-inbox')
  assert.ok(checkpoint.checkpoint?.commit, '다른 경로는 새 requestId로 정상 체크포인트한다')
})

test('무변경 체크포인트는 빈 결과 bundle 없이 완료하고 worker를 반환한다', async (t) => {
  const f = await fixture(t), lease = await f.acquire()
  const checkpoint = await f.remote.checkpoint(lease.leaseId, { requestId: 'no-change', jobId: lease.jobId,
    mapId: 'map', cardId: 'card', conversationId: 'conversation-1', paths: [], confirmNoChanges: true })
  assert.equal(checkpoint.noChanges, true)
  const result = await f.remote.finalize(lease.leaseId, { childStatus: 'completed' })
  assert.equal(result.status, 'completed')
  assert.equal(f.remote.state.leases[lease.leaseId].resultMode, 'present')
  assert.equal(f.remote.state.leases[lease.leaseId].releaseMode, 'present')
  assert.equal(await git(f.worker, ['rev-parse', 'HEAD']), lease.baseCommit)
  await assert.rejects(() => stat(f.remote.artifacts.file(lease.leaseId, 'result')), { code: 'ENOENT' })
})

test('체크포인트 requestId는 중복 커밋을 방지하고 새 변경과 입력 충돌을 구분한다', async (t) => {
  const f = await fixture(t), lease = await f.acquire()
  await writeFile(path.join(f.worker, 'feature.txt'), 'first\n')
  const first = await f.checkpoint(lease)
  assert.deepEqual((await f.checkpoint(lease)).checkpoint, first.checkpoint)
  await assert.rejects(() => f.checkpoint(lease, ['another.txt']), /OPERATION_CONFLICT/)
  await writeFile(path.join(f.worker, 'feature.txt'), 'second\n')
  const second = await f.checkpoint(lease, ['feature.txt'], 'checkpoint-2')
  assert.notEqual(first.checkpoint.commit, second.checkpoint.commit)
  assert.equal(f.agent().state.leases[lease.leaseId].checkpoints.length, 2)
})

test('빈 변경 체크포인트는 개수를 늘리지 않고 격리 후 재시도로 lease를 활성화하지 않는다', async (t) => {
  const f = await fixture(t), lease = await f.acquire()
  const empty = await f.checkpoint(lease)
  assert.equal(empty.checkpoint, null)
  assert.equal(empty.lease.checkpointCount, 0)
  assert.equal(f.agent().state.leases[lease.leaseId].checkpoints.length, 0)
  await f.remote.quarantine(lease.leaseId, '실행 확인 필요')
  await assert.rejects(() => f.checkpoint(lease), /RECOVERY_REQUIRED/)
  assert.equal(f.remote.state.leases[lease.leaseId].status, 'quarantined')
  assert.equal(f.agent().state.leases[lease.leaseId].status, 'quarantined')
})
