import assert from 'node:assert/strict'
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { git, jsonFile } from '../server/lib/remoteWorkspaceProtocol.mjs'
import { commitMain, fixture } from './helpers/remote-workspace-test-fixture.mjs'

test('실제 Git: 원격 prepare → checkpoint → Git 객체 통합 → 반환 확인', async (t) => {
  const f = await fixture(t)
  const localBefore = JSON.stringify(f.local.state.leases)
  const lease = await f.acquire()
  assert.equal(lease.ownership.machineId, 'macbook')
  assert.equal(lease.projectRoot, f.worker)
  assert.equal(lease.baselineMode, 'present')
  assert.equal(await jsonFile(path.join(f.remote.artifacts.directory(lease.leaseId, 'baseline'), 'manifest.json')), null)
  const snapshot = f.facade.publicSnapshot({ machineId: 'macbook', conversationId: 'conversation-1' })
  assert.equal(snapshot.workspaces.length, 1)
  assert.equal(snapshot.workspaces[0].assignedToCurrentConversation, true)
  assert.equal(snapshot.workspaces[0].projectRoot, f.worker)
  await f.agent().validateDispatch({ workspaceLease: lease, strategy: 'resume', targetConversationId: 'conversation-1' })
  await writeFile(path.join(f.worker, 'feature.txt'), 'remote change\n')
  const checkpoint = await f.checkpoint(lease)
  assert.equal(checkpoint.lease.ownership.generation, 1)
  const result = await f.remote.finalize(lease.leaseId, { childStatus: 'completed' })
  assert.equal(result.status, 'completed'); assert.equal(result.remoteReleased, true)
  assert.equal(f.remote.state.leases[lease.leaseId].cleanupPending, false)
  assert.equal(f.agent().state.leases[lease.leaseId].cleanupPending, false)
  await assert.rejects(() => stat(path.join(f.remote.artifacts.root, lease.leaseId)), { code: 'ENOENT' })
  await assert.rejects(() => stat(path.join(f.root, 'remote-shared', 'remote-runner', 'artifacts', lease.leaseId)), { code: 'ENOENT' })
  await assert.rejects(() => stat(path.join(f.remote.root, 'staging', lease.leaseId)), { code: 'ENOENT' })
  await assert.rejects(() => stat(f.remote.integrationStore(lease.leaseId)), { code: 'ENOENT' })
  assert.equal(await readFile(path.join(f.integration, 'feature.txt'), 'utf8'), 'remote change\n')
  assert.equal(await jsonFile(path.join(f.worker, '.ai-session.json')), null)
  assert.equal(JSON.stringify(f.local.state.leases), localBefore)
  assert.equal(f.local.state.integrationLeaseId, null)
  await f.observe()
  const next = await f.acquire('delegation-2')
  assert.equal(next.ownership.generation, 2)
  assert.notEqual(next.leaseId, lease.leaseId)
})

test('원격 통합은 메인 서버에 작업 트리를 만들지 않고 통합 저장소는 완료 후 정리한다', async (t) => {
  const f = await fixture(t), lease = await f.acquire()
  await writeFile(path.join(f.worker, 'incoming.txt'), 'remote file\n'); await f.checkpoint(lease, ['incoming.txt'])
  // 메인에 같은 경로의 미추적 파일이 있으면 통합하지 않고 기다린다. 그동안 통합 저장소를 확인한다.
  await writeFile(path.join(f.integration, 'incoming.txt'), 'user untracked\n')
  const waiting = await f.remote.finalize(lease.leaseId, { childStatus: 'completed' })
  assert.equal(waiting.status, 'waiting-integration'); assert.equal(waiting.reasonCode, 'integration-untracked-collision')
  assert.deepEqual(waiting.untrackedChanges, ['incoming.txt'])
  assert.equal(waiting.integrationHeadCommit, undefined, '로컬 전용 결과 정정 복구를 원격 결과에 제시하지 않는다')
  const store = f.remote.integrationStore(lease.leaseId)
  assert.equal(await git(store, ['rev-parse', '--is-bare-repository']), 'true')
  for (const name of ['incoming.txt', 'feature.txt', '.gitignore']) await assert.rejects(() => stat(path.join(store, name)), { code: 'ENOENT' })
  await assert.rejects(() => stat(path.join(f.remote.root, 'staging', lease.leaseId)), { code: 'ENOENT' })
  assert.equal(await readFile(path.join(f.integration, 'incoming.txt'), 'utf8'), 'user untracked\n')
  assert.equal(f.local.state.integrationLeaseId, null, '대기 중에는 메인 통합 잠금을 잡지 않는다')
  await rm(path.join(f.integration, 'incoming.txt'))
  const result = await f.remote.finalize(lease.leaseId, { childStatus: 'completed' })
  assert.equal(result.status, 'completed'); assert.equal(result.remoteReleased, true); assert.equal(result.replayed, false)
  assert.equal(await readFile(path.join(f.integration, 'incoming.txt'), 'utf8'), 'remote file\n')
  assert.equal(await git(f.integration, ['rev-parse', 'HEAD']), f.remote.state.leases[lease.leaseId].headCommit, '메인이 그대로면 체크포인트 커밋을 그대로 반영한다')
  await assert.rejects(() => stat(store), { code: 'ENOENT' })
})

test('메인이 진행했으면 원격 결과를 Git 객체로 다시 쌓고 CRLF 기준선·속성과 원 작성자·메시지를 유지한다', async (t) => {
  const f = await fixture(t)
  const relative = 'ProjectSettings/AudioManager.asset'
  const attributes = `${relative} -text -eol\n`
  const baseline = '%YAML 1.1\r\nAudioManager:\r\n  m_Volume: 1\r\n'
  await mkdir(path.join(f.integration, 'ProjectSettings'))
  await writeFile(path.join(f.integration, '.gitattributes'), '*.txt text eol=lf\n*.asset merge=unityyamlmerge eol=lf\n')
  await writeFile(path.join(f.integration, '.git', 'info', 'attributes'), attributes)
  await writeFile(path.join(f.integration, relative), baseline)
  await git(f.integration, ['add', '.']); await git(f.integration, ['commit', '-m', '[김용민] 기존 CRLF 기준선 검증'])
  await writeFile(path.join(f.worker, '.git', 'info', 'attributes'), attributes)
  await git(f.worker, ['fetch', f.integration, 'main']); await git(f.worker, ['merge', '--ff-only', 'FETCH_HEAD'])
  await f.observe()
  const lease = await f.acquire()
  await writeFile(path.join(f.worker, 'feature.txt'), 'attribute-safe result\n'); await f.checkpoint(lease)
  const mainMoved = await commitMain(f, 'other.txt', 'main progressed\n')
  // 통합 저장소에 신원이 없으면 원 커밋의 신원으로 다시 쌓는다.
  await git(f.integration, ['config', '--unset', 'user.name']); await git(f.integration, ['config', '--unset', 'user.email'])
  await writeFile(path.join(f.integration, relative), baseline.replace('m_Volume: 1', 'm_Volume: 2'))
  assert.equal((await f.remote.finalize(lease.leaseId, { childStatus: 'completed' })).status, 'waiting-integration')
  assert.match(await readFile(path.join(f.integration, relative), 'utf8'), /m_Volume: 2/)
  await writeFile(path.join(f.integration, relative), baseline)
  const result = await f.remote.finalize(lease.leaseId, { childStatus: 'completed' })
  assert.equal(result.status, 'completed'); assert.equal(result.replayed, true)
  assert.equal(result.integrationBaseCommit, mainMoved)
  assert.equal(await git(f.integration, ['rev-parse', 'HEAD^']), mainMoved)
  assert.equal(await readFile(path.join(f.integration, relative), 'utf8'), baseline)
  assert.equal(await readFile(path.join(f.integration, 'feature.txt'), 'utf8'), 'attribute-safe result\n')
  assert.equal(await readFile(path.join(f.integration, 'other.txt'), 'utf8'), 'main progressed\n')
  assert.equal(await git(f.integration, ['status', '--porcelain', '--untracked-files=all']), '')
  const format = '--format=%an%n%ae%n%ad%n%cn%n%ce%n%B'
  const original = await git(f.worker, ['log', '-1', '--date=raw', format, f.remote.state.leases[lease.leaseId].headCommit])
  assert.equal(await git(f.integration, ['log', '-1', '--date=raw', format, 'HEAD']), original)
})

test('원격 결과 통합은 최신 main 미커밋 변경을 보존하고 자동 대기한다', async (t) => {
  const f = await fixture(t), lease = await f.acquire()
  await writeFile(path.join(f.worker, 'feature.txt'), 'remote change\n'); await f.checkpoint(lease)
  await writeFile(path.join(f.integration, 'feature.txt'), 'user uncommitted\n')
  const result = await f.remote.finalize(lease.leaseId, { childStatus: 'completed' })
  assert.equal(result.status, 'waiting-integration')
  assert.equal(await readFile(path.join(f.integration, 'feature.txt'), 'utf8'), 'user uncommitted\n')
  assert.ok(await jsonFile(path.join(f.worker, '.ai-session.json')))
})

test('fast-forward 뒤 기록 전에 중단돼도 같은 후보를 다시 쌓지 않고 반환만 이어간다', async (t) => {
  const f = await fixture(t), lease = await f.acquire()
  await writeFile(path.join(f.worker, 'feature.txt'), 'remote change\n'); await f.checkpoint(lease)
  await commitMain(f, 'other.txt', 'main progressed\n')
  await git(f.integration, ['config', 'user.name', 'MnP integration'])
  await git(f.integration, ['config', 'user.email', 'integration@example.invalid'])
  const release = f.remote.release
  f.remote.release = async () => { throw new Error('simulated stop after fast-forward') }
  await assert.rejects(() => f.remote.finalize(lease.leaseId, { childStatus: 'completed' }), /simulated stop/)
  const applied = await git(f.integration, ['rev-parse', 'HEAD'])
  assert.equal(await readFile(path.join(f.integration, 'feature.txt'), 'utf8'), 'remote change\n')
  assert.equal(await git(f.integration, ['log', '-1', '--format=%an <%ae>%n%cn <%ce>']),
    'MnP test <mnp@example.invalid>\nMnP integration <integration@example.invalid>')
  f.remote.release = release
  const result = await f.remote.finalize(lease.leaseId, { childStatus: 'completed' })
  assert.equal(result.status, 'completed'); assert.equal(result.integratedCommit, applied)
  assert.equal(await git(f.integration, ['rev-parse', 'HEAD']), applied, '같은 변경을 다시 쌓지 않는다')
})

test('메인에 이미 같은 변경이 있으면 빈 커밋을 만들지 않고 기록만 남긴 뒤 반환한다', async (t) => {
  const f = await fixture(t), lease = await f.acquire()
  await writeFile(path.join(f.worker, 'feature.txt'), 'same change\n'); await f.checkpoint(lease)
  const mainHead = await commitMain(f, 'feature.txt', 'same change\n')
  const result = await f.remote.finalize(lease.leaseId, { childStatus: 'completed' })
  assert.equal(result.status, 'completed'); assert.equal(result.integratedCommit, mainHead)
  assert.deepEqual(result.droppedCommits, [f.remote.state.leases[lease.leaseId].headCommit])
  assert.equal(await git(f.integration, ['rev-parse', 'HEAD']), mainHead)
  assert.equal(await git(f.worker, ['rev-parse', 'HEAD']), mainHead)
})
