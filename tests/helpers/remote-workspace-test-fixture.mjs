import assert from 'node:assert/strict'
import { mkdtemp, mkdir, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { WorkspacePoolManager } from '../../server/lib/workspacePool.mjs'
import { RemoteWorkspacePool, remoteWorkspaceFacade } from '../../server/lib/remoteWorkspacePool.mjs'
import { createWorkspaceAgent } from '../../runner/lib/workspaceAgent.mjs'
import { git, saveJson } from '../../server/lib/remoteWorkspaceProtocol.mjs'
import { emptyGlobalGitConfig } from './isolated-git-config.mjs'

export const message = { summary: '원격 Fork 기능 검증', background: '원격 작업 결과를 안전하게 전달해야 합니다.', cause: '머신 간 작업공간이 분리되어 있습니다.', changes: '의도한 기능 파일만 체크포인트로 전달했습니다.' }

const globalGitConfigByTest = new WeakMap()

export async function fixture(t, { remoteCommitPrefix, remoteWorkers = 1 } = {}) {
  const root = await realpath(await mkdtemp(path.join(tmpdir(), 'mnp-remote-test-')))
  // 파일별 시험 프로세스에서 사용자 설정만 격리하고 시스템의 CRLF 설정은 유지한다.
  // 같은 시험의 모든 fixture는 첫 루트의 빈 설정을 공유해 종료 시 원래 값을 한 번 복원한다.
  if (!globalGitConfigByTest.has(t)) {
    const previous = process.env.GIT_CONFIG_GLOBAL
    t.after(() => {
      if (previous === undefined) delete process.env.GIT_CONFIG_GLOBAL
      else process.env.GIT_CONFIG_GLOBAL = previous
    })
    globalGitConfigByTest.set(t, emptyGlobalGitConfig(root).then(file => { process.env.GIT_CONFIG_GLOBAL = file }))
  }
  t.after(() => rm(root, { recursive: true, force: true }))
  await globalGitConfigByTest.get(t)
  const integration = path.join(root, 'integration'), localRoot = path.join(root, 'local-worker'), worker = path.join(root, 'remote-worker')
  // 추가 원격 worker는 fork2부터 같은 기준선으로 만든다.
  const extraWorkers = Array.from({ length: remoteWorkers - 1 }, (_, index) => path.join(root, `remote-worker-${index + 2}`))
  await mkdir(integration)
  await git(integration, ['init', '-b', 'main'])
  await git(integration, ['config', 'user.name', 'MnP test'])
  await git(integration, ['config', 'user.email', 'mnp@example.invalid'])
  await writeFile(path.join(integration, '.gitignore'), '.ai-session.json\n')
  await writeFile(path.join(integration, '.gitattributes'), '*.txt text eol=lf\n')
  await writeFile(path.join(integration, 'feature.txt'), 'baseline\n')
  await git(integration, ['add', '.']); await git(integration, ['commit', '-m', '[김용민] 테스트 기준선'])
  const originUrl = 'https://example.invalid/project.git'
  await git(integration, ['remote', 'add', 'origin', originUrl])
  for (const clone of [localRoot, worker, ...extraWorkers]) {
    await git(integration, ['clone', integration, clone])
    await git(clone, ['remote', 'set-url', 'origin', originUrl])
    await git(clone, ['config', 'user.name', 'MnP test']); await git(clone, ['config', 'user.email', 'mnp@example.invalid'])
  }
  const registryFile = path.join(root, 'local.json')
  await saveJson(registryFile, { schemaVersion: 1, poolId: 'main-pool', sharedRoot: path.join(root, 'local-shared'), originUrl,
    workspaces: [{ id: 'integration', root: integration, role: 'integration' }, { id: 'fork1', root: localRoot, role: 'worker' }] })
  const local = new WorkspacePoolManager({ registryFile, stateFile: path.join(root, 'local-state.json') })
  await local.initialize()
  let agent, lostAction = null, active = false
  // 모의 Runner는 정기 보고를 보내지 않는다. 실제 Git 실행 속도가 보고 만료 검증에 섞이지 않게 한다.
  const reportTime = Date.now()
  const remote = new RemoteWorkspacePool({ local, now: () => reportTime, stateFile: path.join(root, 'remote-state.json'), mainMachineId: () => 'main',
    callRunner: async (machineId, pathname, { body }) => {
      assert.equal(machineId, 'macbook'); assert.equal(pathname, '/mnp/workspaces')
      const result = await agent.execute(body)
      if (lostAction === body.action) { lostAction = null; throw new Error('simulated lost response') }
      return result
    } })
  await remote.initialize()
  const remoteRegistry = path.join(root, 'remote.json')
  await saveJson(remoteRegistry, { schemaVersion: 1, coordinatorId: remote.state.coordinatorId, poolId: 'mac-pool', originUrl,
    sharedRoot: path.join(root, 'remote-shared'), workspaces: [{ id: 'fork1', root: worker, role: 'worker' },
      ...extraWorkers.map((extra, index) => ({ id: `fork${index + 2}`, root: extra, role: 'worker' }))],
    ...(remoteCommitPrefix === undefined ? {} : { commitPrefix: remoteCommitPrefix }) })
  const buildAgent = () => createWorkspaceAgent({ registryFile: remoteRegistry, machineId: 'macbook', runtimeIdle: async () => !active,
    request: (pathname, body, method) => {
      const match = /^\/api\/machines\/([^/]+)\/runner\/workspace-artifacts\/([^/]+)\/([^/]+)\/(.*)$/.exec(pathname)
      return remote.artifactRequest(match[1], match[2], match[3], match[4], method, body)
    } })
  agent = await buildAgent()
  const observe = () => agent.report().then((report) => remote.observe('macbook', report))
  await observe()
  const report = remote.report('macbook')
  await remote.approve('macbook', { poolId: report.poolId, registryDigest: report.registryDigest, enabled: true })
  const acquire = (requestId = 'delegation-1') => remote.acquire({ machineId: 'macbook', requestId, mapId: 'map', cardId: 'card', conversationId: 'conversation-1', cardLabel: '검증' })
  const checkpoint = (lease, paths = ['feature.txt'], requestId = 'checkpoint-1') => remote.checkpoint(lease.leaseId, { requestId, jobId: lease.jobId, mapId: 'map', cardId: 'card', conversationId: 'conversation-1', paths, commitMessage: message })
  return { root, integration, localRoot, worker, extraWorkers, local, remote, acquire, checkpoint, observe, facade: remoteWorkspaceFacade(local, remote),
    agent: () => agent, restartAgent: async () => { agent = await buildAgent() }, lose: (action) => { lostAction = action }, active: (value) => { active = value } }
}

export async function commitMain(f, file, text) {
  await writeFile(path.join(f.integration, file), text)
  await git(f.integration, ['add', file]); await git(f.integration, ['commit', '-m', '[김용민] 메인 진행'])
  return git(f.integration, ['rev-parse', 'HEAD'])
}

// 원격 결과와 메인이 같은 줄을 바꾼 충돌 상황을 만든다.
export async function remoteConflict(f) {
  const lease = await f.acquire()
  await writeFile(path.join(f.worker, 'feature.txt'), 'remote change\n'); await f.checkpoint(lease)
  const mainHead = await commitMain(f, 'feature.txt', 'main change\n')
  return { lease, mainHead, awaiting: await f.remote.finalize(lease.leaseId, { childStatus: 'completed' }) }
}
