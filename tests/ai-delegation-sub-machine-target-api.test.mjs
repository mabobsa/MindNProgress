import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { fixture, storageApi } from './helpers/storage-api-harness.mjs'

// 서브 머신에서 도는 AI 대화가 machineId 없이 위임하면, 새 대화를 메인이 아니라 같은 서브 머신에 만드는지 실제 서버로 확인한다.
// 서브 머신(macbook)은 Runner 토큰이 없어 호출이 바로 거부되므로, 서버가 고른 머신을 접수 실패 기록의 targetHomeMachineId로 확인한다.
const options = (...values) => values.map((value) => ({ value, name: value }))

async function environment(t, { distributedWorkEnabled }) {
  const posted = []
  const backend = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost').pathname
    const chunks = []; for await (const chunk of req) chunks.push(chunk)
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks)) : null
    const send = (data, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ success: status < 400, data })) }
    if (url.endsWith('/capabilities')) return send({ schemaVersion: 3, workspaceLeaseVersion: 3, atomicWorkspaceRebind: true,
      remoteWorkspaceOwnership: true, releasesRuntimeOnTerminal: true, explicitCompletionAfterInterruption: true })
    if (url === '/api/internal/conversation-runtimes/active') return send({ items: [] })
    if (url === '/api/agents/management') return send([{ id: 'codex', name: 'Codex CLI', backend: 'codex', installed: true, enabled: true,
      available_models: { available_models: options('gpt-6.1-sol') }, available_modes: { available_modes: options('full-access') },
      config_options: [{ category: 'thought_level', options: options('xhigh') }] }])
    if (url === '/api/internal/external-conversation-dispatches' && req.method === 'POST') {
      posted.push(body)
      return send({ operationId: body.operationId, conversationId: `created-${posted.length}`, state: 'running', turnId: `turn-${posted.length}` }, 202)
    }
    if (url.startsWith('/api/internal/external-conversation-dispatches/')) return send({}, 404)
    if (url.startsWith('/api/conversations/')) {
      const id = url.split('/')[3]
      return send({ id, name: id, type: 'acp', extra: { agent_id: 'codex', backend: 'codex', current_model_id: 'gpt-6.1-sol', workspace: '/main/workspace' },
        runtime: { state: 'idle', is_processing: false, pending_confirmations: 0 } })
    }
    return send([])
  })
  await new Promise((resolve) => backend.listen(0, '127.0.0.1', resolve))
  t.after(() => { backend.closeAllConnections(); backend.close() })
  const link = (conversationId, homeMachineId) => ({ conversationId, homeMachineId, agent: { id: 'codex', label: 'Codex CLI' },
    model: { id: 'gpt-6.1-sol', label: 'gpt-6.1-sol' }, workspace: '/main/workspace', startedBy: { id: 'user-editor' } })
  const api = await storageApi(t, { documents: 1, env: { MNP_AIONUI_URL: `http://127.0.0.1:${backend.address().port}`, MNP_AI_DELEGATION_POLL_INTERVAL_MS: '60000' },
    seed: async ({ data, ids }) => {
      const map = fixture(ids[0])
      // 루트 카드에 맥북 대화와 메인 대화를 함께 연결한다. 어느 대화가 요청했는지에 따라 새 대화 머신이 갈려야 한다.
      Object.assign(map.nodes[0].data, { aiConversationId: 'parent-main', aiPrimaryConversationId: 'parent-main',
        aiConversations: [link('parent-sub', 'macbook'), link('parent-main', 'isolated-storage')] })
      await writeFile(path.join(data, `${ids[0]}.json`), JSON.stringify(map))
      await writeFile(path.join(data, '_ai-conversation-origins.json'), JSON.stringify([
        { conversationId: 'parent-sub', homeMachineId: 'macbook', startedBy: 'user-editor', mapId: ids[0], cardId: 'card-0' },
        { conversationId: 'parent-main', homeMachineId: 'isolated-storage', startedBy: 'user-editor', mapId: ids[0], cardId: 'card-0' },
      ]))
      await writeFile(path.join(data, '_machines.json'), JSON.stringify([
        { machineId: 'isolated-storage', role: 'main', enabled: true },
        { machineId: 'macbook', label: '맥북', role: 'sub', ownerUserId: 'user-editor', enabled: true },
      ]))
      await writeFile(path.join(data, '_distributed-work-settings.json'), JSON.stringify([
        { userId: 'user-editor', enabled: distributedWorkEnabled, defaultMachineId: null },
      ]))
    } })
  const mapId = api.ids[0]
  const version = async () => (await api.call(`/api/maps/${mapId}`)).body.map.version
  const delegate = async (conversationId, targetCardId, key, extra = {}) => api.call(`/api/maps/${mapId}/ai-delegations`, 'POST', {
    targetCardId, strategy: 'new', instruction: '머신 선택만 확인합니다.', decisionReason: '새 대화 머신 선택 검증',
    sourceRevision: await version(), idempotencyKey: key, ...extra,
  }, { 'X-MNP-AI-Conversation-Id': conversationId, 'X-MNP-AI-Map-Id': mapId, 'X-MNP-AI-Card-Id': 'card-0' })
  return { api, posted, delegate }
}

test('서브 머신 대화의 위임은 machineId를 생략하면 같은 서브 머신에, 명시하면 그 머신에, 메인 대화는 기존처럼 편집자 기본 머신에 만든다', { timeout: 90_000 }, async (t) => {
  const { posted, delegate } = await environment(t, { distributedWorkEnabled: true })

  const fromSub = await delegate('parent-sub', 'card-1', 'sub-default')
  assert.equal(fromSub.status, 503, JSON.stringify(fromSub.body))
  assert.equal(fromSub.body.reasonCode, 'AIONCORE_EXPLICIT_COMPLETION_UNAVAILABLE')
  assert.match(fromSub.body.message ?? fromSub.body.error ?? '', /맥북/)
  assert.equal(fromSub.body.requestFailure?.targetHomeMachineId, 'macbook', '메인이 아니라 요청한 대화의 서브 머신을 골랐다')
  assert.equal(posted.length, 0, '메인 머신에 새 대화를 만들지 않았다')

  const explicitMain = await delegate('parent-sub', 'card-2', 'sub-explicit-main', { machineId: 'isolated-storage' })
  assert.equal(explicitMain.status, 202, JSON.stringify(explicitMain.body))
  assert.equal(explicitMain.body.targetHomeMachineId, 'isolated-storage')
  assert.equal(explicitMain.body.targetMachineSource, 'requested')

  const fromMain = await delegate('parent-main', 'card-3', 'main-default')
  assert.equal(fromMain.status, 202, JSON.stringify(fromMain.body))
  assert.equal(fromMain.body.targetHomeMachineId, 'isolated-storage')
  assert.equal(fromMain.body.targetMachineSource, 'editor-default', '메인 머신 대화의 위임은 기존 동작을 유지한다')
})

test('요청한 대화의 서브 머신을 쓸 수 없으면 메인으로 바꾸지 않고 이유를 알려 거부한다', { timeout: 90_000 }, async (t) => {
  const { posted, delegate } = await environment(t, { distributedWorkEnabled: false })
  const rejected = await delegate('parent-sub', 'card-1', 'sub-disabled')
  assert.equal(rejected.status, 400, JSON.stringify(rejected.body))
  assert.equal(rejected.body.reasonCode, 'AI_DELEGATION_MACHINE_INVALID')
  assert.match(rejected.body.message ?? rejected.body.error ?? '', /현재 AI 대화가 실행 중인 맥북에 새 대화를 만들 수 없습니다/)
  assert.equal(posted.length, 0)
})
