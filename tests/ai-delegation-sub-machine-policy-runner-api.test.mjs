import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { fixture, storageApi } from './helpers/storage-api-harness.mjs'
import { aiDelegationPolicy } from '../server/lib/aiDelegationPolicy.mjs'
import { hashMachineToken } from '../server/lib/subMachines.mjs'

// 서브 머신(맥북) AI의 위임과 그룹 문서 지시가 Runner를 거쳐 맥북에서 실행되고, 맥북 전용 위임 규칙 표를 쓰는지 확인한다.
// 맥북 표는 문서 루트·하위 카드의 기본 작업을 Claude Sonnet으로 바꾼다(기본 표는 루트 Opus, 하위 Codex Sol).
const runnerToken = 'isolated-macbook-runner-token'
const options = (...values) => values.map((value) => ({ value, name: value }))
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const agents = [
  { id: 'claude', name: 'Claude Code', backend: 'claude', installed: true, enabled: true,
    available_models: { available_models: options('opus', 'sonnet') }, available_modes: { available_modes: options('default', 'acceptEdits') },
    config_options: [{ category: 'thought_level', options: options('high', 'xhigh', 'max') }] },
  { id: 'codex', name: 'Codex CLI', backend: 'codex', installed: true, enabled: true,
    available_models: { available_models: options('gpt-6.1-sol') }, available_modes: { available_modes: options('full-access') },
    config_options: [{ category: 'thought_level', options: options('xhigh', 'max') }] },
]
const macbookTable = () => ({
  rules: aiDelegationPolicy.rules.map(({ workType, cardLevel, analysisDepth, agent, modelId, thoughtLevelId }) =>
    workType === 'other' && (cardLevel === 'document-root' || analysisDepth === 'standard')
      ? { workType, cardLevel, analysisDepth, agent: { backend: 'claude', label: 'Claude Code' }, modelId: 'sonnet', thoughtLevelId: 'high' }
      : { workType, cardLevel, analysisDepth, agent: { ...agent }, modelId, thoughtLevelId }),
  defaultModes: { ...aiDelegationPolicy.defaultModes },
})

test('서브 머신 AI의 위임·그룹 지시는 Runner로 같은 서브 머신에서 실행되고 그 머신 전용 규칙 표를 쓴다', { timeout: 120_000 }, async (t) => {
  // 메인 머신 AionUi: 여기에 새 대화가 만들어지면 안 된다.
  const mainPosts = []
  const main = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost').pathname
    for await (const chunk of req) void chunk
    if (url === '/api/internal/external-conversation-dispatches' && req.method === 'POST') mainPosts.push(url)
    const conversation = url.match(/^\/api\/conversations\/([^/]+)$/)?.[1]
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ success: true, data: url === '/api/agents/management' ? agents
      : url === '/api/internal/conversation-runtimes/active' ? { items: [] }
        : conversation ? { id: conversation, name: conversation, type: 'acp', extra: { agent_id: 'claude', backend: 'claude', current_model_id: 'opus', workspace: '/main/workspace' },
          runtime: { state: 'idle', is_processing: false, pending_confirmations: 0 } } : [] }))
  })
  await new Promise((resolve) => main.listen(0, '127.0.0.1', resolve))
  t.after(() => { main.closeAllConnections(); main.close() })

  const conversations = new Map([
    ['coord-sub', { backend: 'claude', model: 'opus' }],
    ['doc-sub', { backend: 'claude', model: 'sonnet' }],
  ])
  const link = (conversationId, model, homeMachineId = 'macbook') => ({ conversationId, homeMachineId, agent: { id: 'claude', label: 'Claude Code' },
    model: { id: model, label: model }, workspace: `/${homeMachineId}/workspace`, startedBy: { id: 'user-editor' } })
  const api = await storageApi(t, { documents: 2,
    env: { MNP_AIONUI_URL: `http://127.0.0.1:${main.address().port}`, MNP_AI_DELEGATION_POLL_INTERVAL_MS: '600000' },
    seed: async ({ data, ids }) => {
      const coordinator = fixture(ids[0])
      // 총괄 카드에는 맥북 대화와 메인 대화가 함께 연결돼 있다. 위임은 맥북 대화가, 그룹 지시는 메인 대화가 보낸다.
      Object.assign(coordinator.nodes[0].data, { aiConversationId: 'coord-main', aiPrimaryConversationId: 'coord-main',
        aiConversations: [link('coord-sub', 'opus'), link('coord-main', 'opus', 'isolated-storage')] })
      await writeFile(path.join(data, `${ids[0]}.json`), JSON.stringify(coordinator))
      const target = fixture(ids[1])
      Object.assign(target.nodes[0].data, { aiConversationId: 'doc-sub', aiPrimaryConversationId: 'doc-sub', aiConversations: [link('doc-sub', 'sonnet')] })
      await writeFile(path.join(data, `${ids[1]}.json`), JSON.stringify(target))
      await writeFile(path.join(data, '_ai-conversation-origins.json'), JSON.stringify([
        { mapId: ids[0], cardId: 'card-0', conversationId: 'coord-sub', homeMachineId: 'macbook', startedBy: 'user-editor' },
        { mapId: ids[0], cardId: 'card-0', conversationId: 'coord-main', homeMachineId: 'isolated-storage', startedBy: 'user-editor' },
        { mapId: ids[1], cardId: 'card-0', conversationId: 'doc-sub', homeMachineId: 'macbook', startedBy: 'user-editor' },
      ]))
      await writeFile(path.join(data, '_machines.json'), JSON.stringify([
        { machineId: 'isolated-storage', role: 'main', label: '메인' },
        { machineId: 'macbook', role: 'sub', label: '맥북', ownerUserId: 'user-editor', enabled: true, tokenHash: hashMachineToken(runnerToken) },
      ]))
      await writeFile(path.join(data, '_distributed-work-settings.json'), JSON.stringify([{ userId: 'user-editor', enabled: true, defaultMachineId: null }]))
      const actor = { id: 'user-editor', name: '김용민' }
      await writeFile(path.join(data, '_ai-delegation-policy.json'), JSON.stringify({ version: 1,
        rules: aiDelegationPolicy.rules, defaultModes: aiDelegationPolicy.defaultModes,
        machineOverrides: { macbook: { ...macbookTable(), updatedAt: '2026-11-30T00:00:00.000Z', updatedBy: actor } },
        updatedAt: '2026-11-30T00:00:00.000Z', updatedBy: actor }))
      await writeFile(path.join(data, '_map-order.json'), JSON.stringify({ version: 1,
        items: [{ type: 'group', id: 'group-macbook' }], groups: [{ id: 'group-macbook', name: '맥북 규칙 검증 그룹', mapIds: ids }] }))
      await mkdir(path.join(data, '_group-projects'), { recursive: true })
      await writeFile(path.join(data, '_group-projects/group-macbook.json'), JSON.stringify({ version: 1,
        coordinatorMapId: ids[0], sources: [], objective: '맥북 규칙 검증', instructions: '' }))
    } })
  const [mapId, targetMapId] = api.ids

  // 맥북 Runner: 서버가 맡긴 AionUi 호출을 가져가 결과를 돌려준다.
  const runnerPosts = []
  const modelChanges = []
  const dispatches = new Map()
  const resolve = ({ method, pathname, body }) => {
    const send = (data) => ({ ok: true, data })
    const url = new URL(pathname, 'http://localhost').pathname
    if (url === '/api/agents/management') return send(agents)
    if (url === '/api/internal/external-conversation-dispatches/capabilities') return send({ schemaVersion: 3, workspaceLeaseVersion: 3,
      atomicWorkspaceRebind: true, remoteWorkspaceOwnership: true, releasesRuntimeOnTerminal: true, explicitCompletionAfterInterruption: true })
    if (url === '/api/internal/conversation-runtimes/active') return send({ items: [] })
    if (url === '/api/internal/external-conversation-dispatches' && method === 'POST') {
      const payload = typeof body === 'string' ? JSON.parse(body) : body
      runnerPosts.push(payload)
      const id = payload.targetConversationId ?? `macbook-new-${runnerPosts.length}`
      if (payload.create) conversations.set(id, { backend: payload.create.agentId, model: payload.create.modelId })
      const dispatch = { operationId: payload.operationId, conversationId: id, state: 'running', turnId: `turn-${runnerPosts.length}` }
      dispatches.set(payload.operationId, dispatch)
      return send(dispatch)
    }
    if (url.startsWith('/api/internal/external-conversation-dispatches/')) return send(dispatches.get(url.split('/').at(-1)) ?? null)
    // 이어가기 전 실행 설정 확인·적용(ai-delegation-policy-api 시험과 같은 응답 형식).
    const runtime = url.match(/^\/api\/conversations\/([^/]+)\/(runtime\/ensure|runtime-config|config-options\/([^/]+))$/)
    if (runtime && conversations.has(runtime[1])) {
      const current = conversations.get(runtime[1])
      if (runtime[2] === 'runtime/ensure') return send({ runtime: { state: 'idle' }, config_options: [
        { id: 'model', category: 'model', options: options(...(current.backend === 'claude' ? ['opus', 'sonnet'] : ['gpt-6.1-sol'])) },
        { id: 'effort', category: 'thought_level', options: options('high', 'xhigh', 'max') }] })
      if (runtime[2] === 'runtime-config') return send({ model: { value: current.model, source: 'runtime' },
        thought_level: { value: current.effort ?? 'high', source: 'runtime' } })
      const value = (typeof body === 'string' ? JSON.parse(body) : body)?.value
      if (runtime[3] === 'model') current.model = value
      else current.effort = value
      modelChanges.push({ conversationId: runtime[1], option: runtime[3], value })
      return send({ confirmation: 'observed' })
    }
    const conversation = url.match(/^\/api\/conversations\/([^/]+)$/)
    if (conversation && conversations.has(conversation[1])) {
      const { backend, model } = conversations.get(conversation[1])
      return send({ id: conversation[1], name: conversation[1], type: 'acp',
        extra: { agent_id: backend, backend, current_model_id: model, workspace: '/macbook/workspace' },
        runtime: { state: 'idle', is_processing: false, pending_confirmations: 0 } })
    }
    if (/^\/api\/conversations\/[^/]+\/messages$/.test(url)) return send({ items: [] })
    return send([])
  }
  let stopped = false
  const loop = (async () => {
    while (!stopped) {
      let claimed
      try { claimed = await api.call('/api/machines/macbook/runner/operations/claim', 'POST', { waitMs: 50, limit: 16 }, { Authorization: `Bearer ${runnerToken}` }) }
      catch { if (!stopped) await pause(30); continue }
      for (const operation of claimed.body.operations ?? []) {
        await api.call(`/api/machines/macbook/runner/operations/${operation.operationId}/result`, 'POST', resolve(operation.request),
          { Authorization: `Bearer ${runnerToken}`, 'X-MnP-Operation-Token': operation.resultToken }).catch(() => {})
      }
    }
  })()
  t.after(async () => { stopped = true; await loop })

  const origin = { 'X-MNP-AI-Conversation-Id': 'coord-sub', 'X-MNP-AI-Map-Id': mapId, 'X-MNP-AI-Card-Id': 'card-0' }
  const version = async (id) => (await api.call(`/api/maps/${id}`)).body.map.version

  // 1. 위임: machineId를 생략해도 맥북에 새 대화를 만들고, 맥북 표의 하위 카드 규칙(Claude Sonnet)을 쓴다.
  const delegated = await api.call(`/api/maps/${mapId}/ai-delegations`, 'POST', {
    targetCardId: 'card-1', strategy: 'new', instruction: '맥북 규칙 검증용 조사만 수행하세요.', decisionReason: '맥북 규칙 검증',
    sourceRevision: await version(mapId), idempotencyKey: 'macbook-delegate', workType: 'other', analysisDepth: 'standard',
  }, origin)
  assert.equal(delegated.status, 202, JSON.stringify(delegated.body))
  assert.equal(delegated.body.targetHomeMachineId, 'macbook')
  assert.equal(delegated.body.targetMachineSource, 'requester-machine')
  assert.equal(delegated.body.aiPolicy.policyMachineId, 'macbook')
  assert.deepEqual([delegated.body.aiPolicy.applied.model, delegated.body.aiPolicy.applied.thoughtLevel], ['sonnet', 'high'])
  const created = runnerPosts.find((post) => post.create)
  assert.deepEqual([created?.create?.agentId, created?.create?.modelId], ['claude', 'sonnet'], JSON.stringify(runnerPosts))
  assert.equal(mainPosts.length, 0, '메인 머신에는 새 대화를 만들지 않았다')

  // 2. 그룹 문서 지시: 메인 머신의 총괄 대화가 보내도, 맥북에서 도는 현재 담당(Sonnet)은 맥북 표로 판단한다.
  // 맥북 표와 맞으므로 모델을 바꾸거나 담당을 교체하지 않고 이어간다. 총괄 대화 머신(메인)의 기본 표로 판단하면
  // 루트 규칙이 Opus라 담당 모델을 바꾸게 된다.
  const beforeGroup = runnerPosts.length
  const instruct = async (idempotencyKey, extra = {}) => api.call(`/api/maps/${mapId}/group-document-instructions`, 'POST', {
    targetMapId, targetRevision: await version(targetMapId), groupProjectVersion: 1, sourceRevision: await version(mapId),
    strategy: 'resume', instructionType: 'planning', approvalScope: 'analysis-only', approvalEvidence: '사용자가 맥북 규칙 검증용 분석을 요청했습니다.',
    instruction: '분석 결과를 정리하세요. 구현은 하지 마세요.', decisionReason: '맥북 담당 대화 이어가기',
    idempotencyKey, workType: 'other', analysisDepth: 'standard', ...extra,
  }, { ...origin, 'X-MNP-AI-Conversation-Id': 'coord-main' })
  // 담당을 그대로 이어가므로 문맥 상태 평가를 먼저 받는다. 평가 요청 단계에서 이미 맥북 규칙으로 담당을 판단했다.
  const assessment = await instruct('macbook-group-assessment')
  assert.equal(assessment.body.reasonCode, 'GROUP_DOCUMENT_INSTRUCTION_CONVERSATION_ASSESSMENT_REQUIRED', JSON.stringify(assessment.body))
  assert.equal(runnerPosts.length, beforeGroup)
  const group = await instruct('macbook-group', { conversationAssessmentId: assessment.body.contextHealth.assessmentId })
  assert.ok([200, 202].includes(group.status), JSON.stringify(group.body))
  assert.equal(group.body.aiPolicy.policyMachineId, 'macbook', JSON.stringify(group.body.aiPolicy))
  assert.equal(group.body.aiPolicy.primaryResolution, undefined, '담당이 규칙과 맞아 바꾸지 않았다')
  assert.equal(group.body.instruction.requestedConversationId, 'doc-sub')
  assert.equal(group.body.targetHomeMachineId, 'macbook')
  assert.equal(group.body.targetMachineSource, 'existing-conversation')
  const groupPost = runnerPosts.slice(beforeGroup).find((post) => post.targetConversationId === 'doc-sub')
  assert.ok(groupPost, JSON.stringify(runnerPosts.slice(beforeGroup)))
  assert.equal(groupPost.create, undefined, '새 대화를 만들지 않았다')
  assert.deepEqual(modelChanges.filter((change) => change.conversationId === 'doc-sub' && change.option === 'model'), [],
    '맥북 표의 모델(Sonnet)과 같아 기본 표의 Opus로 바꾸지 않았다')
  assert.equal(conversations.get('doc-sub').model, 'sonnet')
  assert.equal((await api.call(`/api/maps/${targetMapId}`)).body.map.nodes[0].data.aiPrimaryConversationId, 'doc-sub')
  assert.equal(mainPosts.length, 0)
})
