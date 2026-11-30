import assert from 'node:assert/strict'
import { scryptSync } from 'node:crypto'
import { createServer } from 'node:http'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { storageApi } from './helpers/storage-api-harness.mjs'

// 「AI 위임 규칙」 화면의 서브 머신 전용 규칙과 머신별 기본 Claude 계정 저장을 실제 서버로 확인한다.
const editorPassword = 'MachineRules!2026'
const options = (...values) => values.map((value) => ({ value, name: value }))

test('위임 규칙 화면은 서브 머신 전용 표를 저장·검증·정리하고, 머신별 기본 Claude 계정을 그 머신의 계정 목록으로 확인해 저장한다', { timeout: 90_000 }, async (t) => {
  const backend = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost').pathname
    for await (const chunk of req) void chunk
    const send = (data, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ success: status < 400, data })) }
    if (url === '/api/agents/management') return send([
      { id: 'claude', name: 'Claude Code', backend: 'claude', installed: true, enabled: true,
        available_models: { available_models: options('opus', 'sonnet') }, available_modes: { available_modes: options('default', 'bypassPermissions') },
        config_options: [{ category: 'thought_level', options: options('high', 'xhigh', 'max') }],
        claude_accounts: [{ id: 'default', number: 1, label: '회사 Team' }, { id: 'personal', number: 2, label: '개인 Max' }] },
      { id: 'codex', name: 'Codex CLI', backend: 'codex', installed: true, enabled: true,
        available_models: { available_models: options('gpt-6.1-sol') }, available_modes: { available_modes: options('full-access') },
        config_options: [{ category: 'thought_level', options: options('xhigh') }] },
    ])
    if (url === '/api/internal/conversation-runtimes/active') return send({ items: [] })
    return send([])
  })
  await new Promise((resolve) => backend.listen(0, '127.0.0.1', resolve))
  t.after(() => { backend.closeAllConnections(); backend.close() })
  const api = await storageApi(t, { documents: 1, env: { MNP_AIONUI_URL: `http://127.0.0.1:${backend.address().port}`, MNP_AI_DELEGATION_POLL_INTERVAL_MS: '600000' },
    seed: async ({ data }) => {
      await writeFile(path.join(data, '_users.json'), JSON.stringify([{ id: 'user-editor', name: '김용민', email: 'editor@mind.local', role: 'editor', active: true,
        salt: 'fixture', passwordHash: scryptSync(editorPassword, 'fixture', 64).toString('hex') }]))
      await writeFile(path.join(data, '_machines.json'), JSON.stringify([
        { machineId: 'isolated-storage', role: 'main', enabled: true },
        { machineId: 'macbook', label: '맥북', role: 'sub', ownerUserId: 'user-editor', enabled: true },
      ]))
      await writeFile(path.join(data, '_distributed-work-settings.json'), JSON.stringify([{ userId: 'user-editor', enabled: true, defaultMachineId: null }]))
    } })

  const login = await fetch(api.base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'editor@mind.local', password: editorPassword }) })
  assert.equal(login.status, 200)
  const cookie = login.headers.get('set-cookie').split(';')[0]
  const call = async (pathname, method = 'GET', body) => {
    const response = await fetch(api.base + pathname, { method, headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
    return { status: response.status, body: await response.json() }
  }
  const policyPath = '/api/account/ai-delegation-policy'

  // 화면은 메인(기본 규칙)과 등록된 서브 머신 목록을 받는다.
  const initial = await call(policyPath)
  assert.equal(initial.status, 200, JSON.stringify(initial.body))
  assert.equal(initial.body.mainMachineId, 'isolated-storage')
  assert.deepEqual(initial.body.machines.map(({ machineId, role, label }) => [machineId, role, label]),
    [['isolated-storage', 'main', 'isolated-storage'], ['macbook', 'sub', '맥북']])
  assert.deepEqual(initial.body.machineOverrides, {})

  const macbookTable = structuredClone(initial.body.policy)
  const subRule = macbookTable.rules.find((rule) => rule.workType === 'other' && rule.cardLevel === 'sub-card' && rule.analysisDepth === 'standard')
  Object.assign(subRule, { agent: { backend: 'claude', label: 'Claude Code' }, modelId: 'sonnet', thoughtLevelId: 'high' })

  // 메인 머신과 등록되지 않은 머신은 전용 규칙 대상이 아니다. 표 전체가 조건을 덮지 않으면 저장하지 않는다.
  for (const machineId of ['isolated-storage', 'ghost']) {
    const rejected = await call(policyPath, 'PUT', { ...initial.body.policy, machineOverrides: { [machineId]: macbookTable }, baseRevision: initial.body.revision })
    assert.equal(rejected.status, 400, `${machineId}: ${JSON.stringify(rejected.body)}`)
  }
  const partial = { ...macbookTable, rules: macbookTable.rules.slice(1) }
  const uncovered = await call(policyPath, 'PUT', { ...initial.body.policy, machineOverrides: { macbook: partial }, baseRevision: initial.body.revision })
  assert.equal(uncovered.status, 400, JSON.stringify(uncovered.body))
  assert.match(uncovered.body.error, /macbook 머신 전용 규칙/)
  assert.equal((await call(policyPath)).body.revision, initial.body.revision, '거부된 요청은 아무것도 저장하지 않았다')

  const saved = await call(policyPath, 'PUT', { ...initial.body.policy, machineOverrides: { macbook: macbookTable }, baseRevision: initial.body.revision })
  assert.equal(saved.status, 200, JSON.stringify(saved.body))
  assert.equal(saved.body.machineOverrides.macbook.updatedBy.name, '김용민')
  assert.equal(saved.body.machineOverrides.macbook.policy.rules
    .find((rule) => rule.cardLevel === 'sub-card' && rule.workType === 'other' && rule.analysisDepth === 'standard').modelId, 'sonnet')
  assert.equal((await api.read('_ai-delegation-policy.json')).machineOverrides.macbook.rules.length, macbookTable.rules.length)
  const stale = await call(policyPath, 'PUT', { ...initial.body.policy, machineOverrides: {}, baseRevision: initial.body.revision })
  assert.equal(stale.status, 409, '머신 규칙 저장도 다른 곳의 먼저 저장을 덮지 않는다')

  // 머신별 기본 Claude 계정: 그 머신의 계정 목록에 있는 계정만 저장한다.
  const accountPath = '/api/account/claude-account-policy'
  assert.equal((await call(accountPath, 'PUT', { machineId: 'isolated-storage', role: 'reviewer', accountId: 'personal' })).status, 400)
  assert.equal((await call(accountPath, 'PUT', { machineId: 'ghost', role: 'others', accountId: 'personal' })).status, 404)
  const unknownAccount = await call(accountPath, 'PUT', { machineId: 'isolated-storage', role: 'others', accountId: 'missing' })
  assert.equal(unknownAccount.status, 409, JSON.stringify(unknownAccount.body))
  const others = await call(accountPath, 'PUT', { machineId: 'isolated-storage', role: 'others', accountId: 'personal' })
  assert.equal(others.status, 200, JSON.stringify(others.body))
  assert.deepEqual(others.body.claudeAccountPolicy, { others: 'personal' })
  const coordinator = await call(accountPath, 'PUT', { machineId: 'isolated-storage', role: 'coordinator', accountId: 'default' })
  assert.deepEqual(coordinator.body.claudeAccountPolicy, { others: 'personal', coordinator: 'default' })
  assert.deepEqual((await api.read('_ai-claude-account-policy.json')).machines['isolated-storage'], { others: 'personal', coordinator: 'default' })
  const options_ = await call('/api/integrations/aionui/options?machineId=isolated-storage')
  assert.deepEqual(options_.body.claudeAccountPolicy, { others: 'personal', coordinator: 'default' }, '새 대화 화면도 같은 기본 계정을 받는다')
  const cleared = await call(accountPath, 'PUT', { machineId: 'isolated-storage', role: 'coordinator', accountId: '' })
  assert.deepEqual(cleared.body.claudeAccountPolicy, { others: 'personal' })

  // 서브 머신(맥북)은 계정 목록을 확인하지 못하면 저장하지 않고, 지정 해제는 목록 없이 할 수 있다.
  const subUnreachable = await call(accountPath, 'PUT', { machineId: 'macbook', role: 'others', accountId: 'personal' })
  assert.equal(subUnreachable.status, 503, JSON.stringify(subUnreachable.body))
  assert.match(subUnreachable.body.error, /맥북의 Claude 계정 목록을 확인하지 못해/)
  assert.equal((await api.read('_ai-claude-account-policy.json')).machines.macbook, undefined)
  assert.equal((await call(accountPath, 'PUT', { machineId: 'macbook', role: 'others', accountId: '' })).status, 200)

  // 서브 머신 등록을 지우면 그 머신 전용 규칙도 지워 기본 규칙으로 돌아간다.
  const removed = await call('/api/machines', 'DELETE', { machineId: 'macbook' })
  assert.equal(removed.status, 200, JSON.stringify(removed.body))
  const afterRemove = await call(policyPath)
  assert.deepEqual(afterRemove.body.machineOverrides, {})
  assert.deepEqual(afterRemove.body.machines.map(({ machineId }) => machineId), ['isolated-storage'])
  assert.equal((await api.read('_ai-delegation-policy.json')).machineOverrides, undefined)
})
