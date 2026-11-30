import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { fixture, storageApi } from './helpers/storage-api-harness.mjs'
import { hashMachineToken } from '../server/lib/subMachines.mjs'

// 하위 카드 위임의 담당 머신 이동(primaryMachineChange, 2026-11-30 결정)을 실제 서버·모의 Runner로 확인한다.
// 메인 머신(isolated-storage)에 담당이 있는 카드를 맥북 AI가 맥북으로 옮긴다. 기본 위임 규칙의 하위 카드 기본 작업은 Codex gpt-6.1-sol·xhigh다.
const runnerToken = 'isolated-primary-machine-runner-token'
const options = (...values) => values.map((value) => ({ value, name: value }))
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const agents = [
  { id: 'codex', name: 'Codex CLI', backend: 'codex', installed: true, enabled: true,
    available_models: { available_models: options('gpt-6.1-sol') }, available_modes: { available_modes: options('full-access') },
    config_options: [{ category: 'thought_level', options: options('high', 'xhigh', 'max') }] },
  { id: 'claude', name: 'Claude Code', backend: 'claude', installed: true, enabled: true,
    available_models: { available_models: options('opus') }, available_modes: { available_modes: options('default') },
    config_options: [{ category: 'thought_level', options: options('high', 'max') }] },
]

test('담당 머신 이동은 사용자 근거가 있을 때만 요청한 머신으로 담당을 옮기고, 실행 중·실패·잘못된 요청에서는 담당을 유지한다', { timeout: 180_000 }, async (t) => {
  // 대화 상태: 머신·CLI·모델·사고 강도·실행 중 여부
  const conversations = new Map([
    ['coord-sub', { machine: 'macbook', backend: 'claude', model: 'opus' }],
    ...[1, 2, 3, 4, 5].map((card) => [`c${card}-main`, { machine: 'isolated-storage', backend: 'codex', model: 'gpt-6.1-sol', busy: card === 4 }]),
    ['c3-mac', { machine: 'macbook', backend: 'codex', model: 'gpt-6.1-sol' }],
  ])
  const posts = { 'isolated-storage': [], macbook: [] }
  const dispatches = new Map()
  const failDispatch = new Set(['move-card-5'])
  // 두 머신이 같은 AionCore 응답 규칙을 쓴다. 오류는 { error }로 돌려준다.
  const aion = (machine, method, pathname, body) => {
    const url = new URL(pathname, 'http://localhost').pathname
    if (url === '/api/agents/management') return { data: agents }
    if (url === '/api/internal/external-conversation-dispatches/capabilities') return { data: { schemaVersion: 3, workspaceLeaseVersion: 3,
      atomicWorkspaceRebind: true, remoteWorkspaceOwnership: true, releasesRuntimeOnTerminal: true, explicitCompletionAfterInterruption: true } }
    if (url === '/api/internal/conversation-runtimes/active') return { data: { items: [] } }
    if (url === '/api/internal/external-conversation-dispatches' && method === 'POST') {
      const payload = typeof body === 'string' ? JSON.parse(body) : body
      if (failDispatch.has(payload.operationId)) return { error: { code: 'DISPATCH_REJECTED', message: '시험용 전송 거부' }, status: 409 }
      posts[machine].push(payload)
      const id = payload.targetConversationId ?? `${machine}-new-${posts[machine].length}`
      if (payload.create) conversations.set(id, { machine, backend: payload.create.agentId, model: payload.create.modelId })
      const dispatch = { operationId: payload.operationId, conversationId: id, state: 'running', turnId: `turn-${id}` }
      dispatches.set(payload.operationId, dispatch)
      return { data: dispatch }
    }
    if (url.startsWith('/api/internal/external-conversation-dispatches/')) {
      const dispatch = dispatches.get(url.split('/').at(-1))
      return dispatch ? { data: dispatch } : { error: { code: 'NOT_FOUND', message: '없음' }, status: 404 }
    }
    const runtime = url.match(/^\/api\/conversations\/([^/]+)\/(runtime\/ensure|runtime-config|config-options\/([^/]+))$/)
    if (runtime && conversations.get(runtime[1])?.machine === machine) {
      const current = conversations.get(runtime[1])
      if (runtime[2] === 'runtime/ensure') return { data: { runtime: { state: current.busy ? 'running' : 'idle' }, config_options: [
        { id: 'model', category: 'model', options: options(current.backend === 'codex' ? 'gpt-6.1-sol' : 'opus') },
        { id: 'effort', category: 'thought_level', options: options('high', 'xhigh', 'max') }] } }
      if (runtime[2] === 'runtime-config') return { data: { model: { value: current.model, source: 'runtime' },
        thought_level: { value: current.effort ?? 'high', source: 'runtime' } } }
      const value = (typeof body === 'string' ? JSON.parse(body) : body)?.value
      if (runtime[3] === 'model') current.model = value
      else current.effort = value
      return { data: { confirmation: 'observed' } }
    }
    const conversation = url.match(/^\/api\/conversations\/([^/]+)$/)?.[1]
    if (conversation) {
      const current = conversations.get(conversation)
      if (!current || current.machine !== machine) return { error: { code: 'NOT_FOUND', message: '대화 없음' }, status: 404 }
      return { data: { id: conversation, name: conversation, type: 'acp',
        extra: { agent_id: current.backend, backend: current.backend, current_model_id: current.model, workspace: `/${machine}/workspace` },
        runtime: current.busy ? { state: 'running', is_processing: true, pending_confirmations: 0 } : { state: 'idle', is_processing: false, pending_confirmations: 0 } } }
    }
    if (/^\/api\/conversations\/[^/]+\/messages$/.test(url)) return { data: { items: [] } }
    return { data: [] }
  }
  const main = createServer(async (req, res) => {
    const chunks = []; for await (const chunk of req) chunks.push(chunk)
    const result = aion('isolated-storage', req.method, req.url, chunks.length ? Buffer.concat(chunks).toString() : null)
    res.writeHead(result.error ? result.status ?? 500 : 200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(result.error ? { success: false, msg: result.error.message, code: result.error.code } : { success: true, data: result.data }))
  })
  await new Promise((resolve) => main.listen(0, '127.0.0.1', resolve))
  t.after(() => { main.closeAllConnections(); main.close() })

  const link = (conversationId) => {
    const { machine, backend, model } = conversations.get(conversationId)
    return { conversationId, homeMachineId: machine, agent: { id: backend, label: backend }, model: { id: model, label: model },
      workspace: `/${machine}/workspace`, startedBy: { id: 'user-editor' } }
  }
  const api = await storageApi(t, { documents: 1,
    env: { MNP_AIONUI_URL: `http://127.0.0.1:${main.address().port}`, MNP_AI_DELEGATION_POLL_INTERVAL_MS: '600000' },
    seed: async ({ data, ids }) => {
      const map = fixture(ids[0])
      Object.assign(map.nodes[0].data, { aiConversationId: 'coord-sub', aiPrimaryConversationId: 'coord-sub', aiConversations: [link('coord-sub')] })
      for (const card of [1, 2, 3, 4, 5]) {
        const linked = card === 3 ? [link('c3-main'), link('c3-mac')] : [link(`c${card}-main`)]
        Object.assign(map.nodes[card].data, { aiConversationId: `c${card}-main`, aiPrimaryConversationId: `c${card}-main`, aiConversations: linked })
      }
      await writeFile(path.join(data, `${ids[0]}.json`), JSON.stringify(map))
      await writeFile(path.join(data, '_ai-conversation-origins.json'), JSON.stringify([...conversations].map(([conversationId, { machine }]) => ({
        mapId: ids[0], cardId: conversationId === 'coord-sub' ? 'card-0' : `card-${conversationId[1]}`, conversationId, homeMachineId: machine, startedBy: 'user-editor' }))))
      await writeFile(path.join(data, '_machines.json'), JSON.stringify([
        { machineId: 'isolated-storage', role: 'main', label: '메인' },
        { machineId: 'macbook', role: 'sub', label: '맥북', ownerUserId: 'user-editor', enabled: true, tokenHash: hashMachineToken(runnerToken) },
      ]))
      await writeFile(path.join(data, '_distributed-work-settings.json'), JSON.stringify([{ userId: 'user-editor', enabled: true, defaultMachineId: null }]))
    } })
  const [mapId] = api.ids

  let stopped = false
  const loop = (async () => {
    while (!stopped) {
      let claimed
      try { claimed = await api.call('/api/machines/macbook/runner/operations/claim', 'POST', { waitMs: 50, limit: 16 }, { Authorization: `Bearer ${runnerToken}` }) }
      catch { if (!stopped) await pause(30); continue }
      for (const operation of claimed.body.operations ?? []) {
        const result = aion('macbook', operation.request.method, operation.request.pathname, operation.request.body)
        await api.call(`/api/machines/macbook/runner/operations/${operation.operationId}/result`, 'POST',
          result.error ? { ok: false, error: result.error } : { ok: true, data: result.data },
          { Authorization: `Bearer ${runnerToken}`, 'X-MnP-Operation-Token': operation.resultToken }).catch(() => {})
      }
    }
  })()
  t.after(async () => { stopped = true; await loop })

  const origin = { 'X-MNP-AI-Conversation-Id': 'coord-sub', 'X-MNP-AI-Map-Id': mapId, 'X-MNP-AI-Card-Id': 'card-0' }
  const card = async (index) => (await api.call(`/api/maps/${mapId}`)).body.map.nodes.find((node) => node.id === `card-${index}`).data
  const delegate = async (index, key, extra = {}) => api.call(`/api/maps/${mapId}/ai-delegations`, 'POST', {
    targetCardId: `card-${index}`, strategy: 'new', instruction: `card-${index} 허브 연결을 진행하세요.`, decisionReason: '담당 머신 이동 검증',
    sourceRevision: (await api.call(`/api/maps/${mapId}`)).body.map.version, idempotencyKey: key, workType: 'other', analysisDepth: 'standard',
    machineId: 'macbook', ...extra,
  }, origin)
  const evidence = { evidence: '사용자: 이 카드 작업은 맥북에서 새로 진행해.' }

  // A. 근거 없이 머신만 적으면 기존처럼 담당 우선: 메인의 담당을 이어간다.
  const kept = await delegate(1, 'keep-card-1')
  assert.equal(kept.status, 202, JSON.stringify(kept.body))
  assert.equal(kept.body.targetHomeMachineId, 'isolated-storage')
  assert.equal(kept.body.delegation.targetConversationId, 'c1-main')
  assert.equal(kept.body.aiPolicy.primaryResolution.machineChange, undefined)
  assert.equal(posts.macbook.length, 0)

  // B. 근거가 있으면 맥북에 규칙 설정으로 새 대화를 만들고, 실행이 확인되면 담당을 옮긴다.
  const moved = await delegate(2, 'move-card-2', { primaryMachineChange: evidence })
  assert.equal(moved.status, 202, JSON.stringify(moved.body))
  assert.equal(moved.body.targetHomeMachineId, 'macbook')
  assert.deepEqual(moved.body.aiPolicy.primaryResolution.machineChange,
    { previousConversationId: 'c2-main', previousMachineId: 'isolated-storage', targetMachineId: 'macbook', evidence: evidence.evidence })
  assert.match(moved.body.aiPolicy.message, /담당을 메인의 c2-main에서 맥북로 옮깁니다/)
  const created = posts.macbook.find((post) => post.operationId === 'move-card-2')
  assert.deepEqual([created?.create?.agentId, created?.create?.modelId], ['codex', 'gpt-6.1-sol'], JSON.stringify(posts.macbook))
  assert.match(created.instruction, /# 담당 머신 이동[\s\S]*`c2-main`[\s\S]*# 상위 AI 지시\n\ncard-2 허브 연결을 진행하세요\./)
  const card2 = await card(2)
  assert.equal(card2.aiPrimaryConversationId, moved.body.delegation.targetConversationId)
  assert.equal(card2.aiConversations.find((item) => item.conversationId === card2.aiPrimaryConversationId).homeMachineId, 'macbook')

  // C. 맥북에 규칙 CLI의 연결 대화가 있으면 새로 만들지 않고 그 대화를 이어가며 담당으로 삼는다.
  const reused = await delegate(3, 'move-card-3', { primaryMachineChange: evidence })
  assert.equal(reused.status, 202, JSON.stringify(reused.body))
  assert.equal(reused.body.delegation.targetConversationId, 'c3-mac')
  assert.equal(reused.body.aiPolicy.primaryResolution.machineChange.reusedConversationId, 'c3-mac')
  assert.equal(posts.macbook.find((post) => post.operationId === 'move-card-3')?.create, undefined)
  assert.equal((await card(3)).aiPrimaryConversationId, 'c3-mac')

  // D. 이전 담당이 실행 중이면 두 대화가 동시에 일하지 않도록 옮기지 않는다.
  const busy = await delegate(4, 'move-card-4', { primaryMachineChange: evidence })
  assert.equal(busy.status, 409, JSON.stringify(busy.body))
  assert.equal(busy.body.reasonCode, 'AI_DELEGATION_PRIMARY_MACHINE_CHANGE_BLOCKED')
  assert.equal(posts.macbook.some((post) => post.operationId === 'move-card-4'), false)
  assert.equal((await card(4)).aiPrimaryConversationId, 'c4-main')

  // E. 실행을 시작하지 못하면 담당을 옮기지 않는다.
  const failed = await delegate(5, 'move-card-5', { primaryMachineChange: evidence })
  assert.notEqual(failed.status, 202, JSON.stringify(failed.body))
  assert.equal((await card(5)).aiPrimaryConversationId, 'c5-main')

  // F. 잘못된 요청: resume, 머신 없음, 규칙 예외와 함께 쓰기, 빈 근거
  for (const [extra, reasonCode] of [
    [{ strategy: 'resume', conversationId: 'c5-main' }, 'AI_DELEGATION_PRIMARY_MACHINE_CHANGE_INVALID'],
    [{ machineId: undefined }, 'AI_DELEGATION_PRIMARY_MACHINE_CHANGE_INVALID'],
    [{ aiPolicyOverride: { evidence: '사용자 지정' }, newConversation: { agentId: 'codex', modelId: 'gpt-6.1-sol' } }, 'AI_DELEGATION_PRIMARY_MACHINE_CHANGE_INVALID'],
    [{ primaryMachineChange: { evidence: ' ' } }, 'AI_DELEGATION_REQUEST_INVALID'],
  ]) {
    const rejected = await delegate(5, `invalid-${reasonCode.length}-${Object.keys(extra).join('-')}`, { primaryMachineChange: evidence, ...extra })
    assert.equal(rejected.status, 400, JSON.stringify(rejected.body))
    assert.equal(rejected.body.reasonCode, reasonCode, JSON.stringify(extra))
  }
})
