import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { RemoteWorkspaceArtifacts } from '../server/lib/remoteWorkspaceArtifacts.mjs'
import { fixture } from './helpers/remote-workspace-test-fixture.mjs'

test('결과 bundle은 기준 커밋 이후 변경만 담고 완료 후 모두 정리한다', async (t) => {
  const f = await fixture(t), lease = await f.acquire()
  await writeFile(path.join(f.worker, 'feature.txt'), 'small result\n')
  await f.checkpoint(lease)
  const sealed = await f.remote.command(f.remote.state.leases[lease.leaseId], 'seal', { checkpointRound: 1 })
  assert.equal(sealed.status, 'sealed')
  assert.equal(sealed.manifest.size < 100_000, true)
  assert.equal((await stat(f.remote.artifacts.file(lease.leaseId, 'result'))).size, sealed.manifest.size)
  const result = await f.remote.finalize(lease.leaseId, { childStatus: 'completed' })
  assert.equal(result.status, 'completed')
  await assert.rejects(() => stat(f.remote.artifacts.file(lease.leaseId, 'result')), { code: 'ENOENT' })
})

test('봉인 전에 접수된 대기 중 chunk는 완료 시 거절되고 정리 후 산출물을 재생성하지 않는다', async (t) => {
  const f = await fixture(t), lease = await f.acquire()
  await writeFile(path.join(f.worker, 'feature.txt'), 'late duplicate chunk\n'); await f.checkpoint(lease)
  const sealed = await f.remote.command(f.remote.state.leases[lease.leaseId], 'seal', { checkpointRound: 1 })
  const chunk = await f.remote.artifacts.chunk(lease.leaseId, 'result', 0)
  let resume, cleanupStarted
  // 큐 구현의 변경에 맞춰 접수 직후 스케줄러를 정지한다. 기한 시험은 storage-budgets가 맡고
  // 여기서는 기존의 완료 후 재검증·파일 재생성 금지 판정을 그대로 확인한다.
  const acquire = f.remote.artifactLocks.acquire
  f.remote.artifactLocks.acquire = (key, ...args) => {
    if (key !== `state:remote-artifact/${lease.leaseId}:result`) return acquire(key, ...args)
    f.remote.artifactLocks.acquire = acquire
    return new Promise((resolve) => { resume = () => resolve(acquire(key, ...args)) })
  }
  const cleaning = new Promise((resolve) => { cleanupStarted = resolve })
  const cleanup = f.remote.cleanupCompletedLease.bind(f.remote)
  f.remote.cleanupCompletedLease = (stored) => { cleanupStarted(); return cleanup(stored) }
  const pendingUpload = f.remote.artifactRequest('macbook', lease.leaseId, 'result', 'chunks/0', 'POST',
    { manifest: sealed.manifest, chunk }).catch((error) => error)
  const finalizing = f.remote.finalize(lease.leaseId, { childStatus: 'completed' })
  try {
    await cleaning
    assert.equal(f.remote.state.leases[lease.leaseId].cleanupPending, true)
    assert.ok(await stat(path.join(f.remote.artifacts.root, lease.leaseId)))
  } finally { resume() }
  assert.equal((await pendingUpload).code, 'REMOTE_WORKSPACE_ARTIFACT_LEASE_COMPLETED')
  assert.equal((await finalizing).status, 'completed')
  assert.equal(f.remote.state.leases[lease.leaseId].cleanupPending, false)
  await assert.rejects(() => stat(path.join(f.remote.artifacts.root, lease.leaseId)), { code: 'ENOENT' })
  assert.equal(f.remote.artifactQueues.has(`${lease.leaseId}:result`), false)
})

test('이미 실행 중인 chunk 저장을 기다린 뒤 완료 산출물을 정리한다', async (t) => {
  const f = await fixture(t), lease = await f.acquire()
  await writeFile(path.join(f.worker, 'feature.txt'), 'in-flight duplicate chunk\n'); await f.checkpoint(lease)
  const sealed = await f.remote.command(f.remote.state.leases[lease.leaseId], 'seal', { checkpointRound: 1 })
  const chunk = await f.remote.artifacts.chunk(lease.leaseId, 'result', 0)
  let resume, uploadStarted, cleanupStarted
  const blocked = new Promise((resolve) => { resume = resolve })
  const uploading = new Promise((resolve) => { uploadStarted = resolve })
  const cleaning = new Promise((resolve) => { cleanupStarted = resolve })
  const receive = f.remote.artifacts.receive.bind(f.remote.artifacts)
  f.remote.artifacts.receive = async (...args) => { uploadStarted(); await blocked; return receive(...args) }
  const cleanup = f.remote.cleanupCompletedLease.bind(f.remote)
  f.remote.cleanupCompletedLease = (stored) => { cleanupStarted(); return cleanup(stored) }
  const pendingUpload = f.remote.artifactRequest('macbook', lease.leaseId, 'result', 'chunks/0', 'POST', { manifest: sealed.manifest, chunk })
  await uploading
  const finalizing = f.remote.finalize(lease.leaseId, { childStatus: 'completed' })
  try {
    await cleaning
    assert.equal(f.remote.state.leases[lease.leaseId].cleanupPending, true)
    assert.ok(await stat(path.join(f.remote.artifacts.root, lease.leaseId)))
  } finally { resume() }
  assert.equal((await pendingUpload).received, true)
  assert.equal((await finalizing).status, 'completed')
  await assert.rejects(() => stat(path.join(f.remote.artifacts.root, lease.leaseId)), { code: 'ENOENT' })
})

test('완료 정리·Runner 재시작 후 receipt 재조회는 파일 없이 멱등하고 새 전송은 차단한다', async (t) => {
  const f = await fixture(t), lease = await f.acquire()
  await writeFile(path.join(f.worker, 'feature.txt'), 'receipt replay\n'); await f.checkpoint(lease)
  const result = await f.remote.finalize(lease.leaseId, { childStatus: 'completed' })
  const release = Object.values(f.remote.state.leases[lease.leaseId].operations).find((operation) => operation.action === 'release')
  await f.restartAgent()
  assert.equal((await f.agent().execute(release)).released, true)
  assert.deepEqual(await f.remote.finalize(lease.leaseId, { childStatus: 'completed' }), result)
  await assert.rejects(() => f.remote.artifactRequest('macbook', lease.leaseId, 'result', 'complete', 'POST'), /ARTIFACT_LEASE_COMPLETED/)
  await assert.rejects(() => f.remote.artifactRequest('macbook', lease.leaseId, 'release', 'manifest', 'GET'), /ARTIFACT_LEASE_COMPLETED/)
  await assert.rejects(() => stat(path.join(f.remote.artifacts.root, lease.leaseId)), { code: 'ENOENT' })
})

test('artifact 크기·hash·chunk 중복/변조·경로 탈출을 검증한다', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'mnp-artifact-test-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const sender = new RemoteWorkspaceArtifacts(path.join(root, 'send')), receiver = new RemoteWorkspaceArtifacts(path.join(root, 'receive'))
  await mkdir(path.dirname(sender.file('lease-1', 'result')), { recursive: true })
  await writeFile(sender.file('lease-1', 'result'), Buffer.alloc(300_000, 42))
  const manifest = await sender.publish('lease-1', 'result')
  const first = await sender.chunk('lease-1', 'result', 0)
  await receiver.receive('lease-1', 'result', manifest, first)
  await receiver.receive('lease-1', 'result', manifest, first)
  await assert.rejects(() => receiver.receive('lease-1', 'result', manifest, { ...first, sha256: 'a'.repeat(64) }), /HASH_MISMATCH/)
  await assert.rejects(() => receiver.finish('lease-1', 'result'))
  await receiver.receive('lease-1', 'result', manifest, await sender.chunk('lease-1', 'result', 1))
  assert.deepEqual(await receiver.finish('lease-1', 'result'), manifest)
  assert.throws(() => receiver.file('../escape', 'result'), /ID_INVALID/)
  assert.throws(() => receiver.validate({ size: 9 * 1024 ** 3, sha256: 'a'.repeat(64) }), /MANIFEST_INVALID/)
})
