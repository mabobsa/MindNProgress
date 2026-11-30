import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {
  aiDelegationPolicy,
  aiDelegationPolicyRevision,
  aiDelegationPolicyView,
  aiDelegationMachineOverridesPublicView,
  createAiDelegationPolicyStore,
  normalizeAiDelegationMachineOverrides,
  resolveAiDelegationPolicyRule,
} from '../server/lib/aiDelegationPolicy.mjs'

const content = (policy) => ({
  rules: policy.rules.map(({ workType, cardLevel, analysisDepth, agent, modelId, thoughtLevelId }) =>
    ({ workType, cardLevel, analysisDepth, agent: { ...agent }, modelId, thoughtLevelId })),
  defaultModes: { ...policy.defaultModes },
})
// 맥북 전용 표: 하위 카드 기본 행만 Claude로 바꾼 표 전체.
const macbookTable = () => {
  const table = content(aiDelegationPolicy)
  const subRule = table.rules.find((rule) => rule.workType === 'other' && rule.cardLevel === 'sub-card' && rule.analysisDepth === 'standard')
  Object.assign(subRule, { agent: { backend: 'claude', label: 'Claude Code' }, modelId: 'sonnet', thoughtLevelId: 'high' })
  return table
}
const actor = { id: 'user-editor', name: '김용민' }

test('머신별 규칙은 머신 ID 형식·등록 여부와 표 전체의 조건 충족을 검증한다', () => {
  assert.deepEqual(Object.keys(normalizeAiDelegationMachineOverrides({ macbook: macbookTable() }, { allowedMachineIds: new Set(['macbook']) })), ['macbook'])
  assert.deepEqual(normalizeAiDelegationMachineOverrides(undefined), {})
  assert.throws(() => normalizeAiDelegationMachineOverrides({ 'Mac Book': macbookTable() }), /머신 ID가 올바르지 않습니다/)
  assert.throws(() => normalizeAiDelegationMachineOverrides({ ghost: macbookTable() }, { allowedMachineIds: new Set(['macbook']) }), /등록된 서브 머신이 아니어서/)
  const uncovered = macbookTable()
  uncovered.rules = uncovered.rules.slice(0, -1)
  assert.throws(() => normalizeAiDelegationMachineOverrides({ macbook: uncovered }), /macbook 머신 전용 규칙: 모든 조건이 정확히 한 행에 맞아야 합니다/)
  assert.throws(() => normalizeAiDelegationMachineOverrides([]), /형식이 올바르지 않습니다/)
})

test('저장소는 머신 규칙을 저장·선택·보존·삭제하고, 머신 규칙이 없으면 기존 버전 값을 유지한다', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'mnp-policy-machines-'))
  try {
    const store = await createAiDelegationPolicyStore({ dataDirectory: directory })
    const initial = store.get()
    assert.equal(initial.revision, aiDelegationPolicyRevision(aiDelegationPolicy), '머신 규칙이 없으면 기존과 같은 버전 값이다')
    assert.equal(store.forMachine('macbook').scope.kind, 'default')

    const allowedMachineIds = new Set(['macbook'])
    const saved = await store.set({ ...content(aiDelegationPolicy), machineOverrides: { macbook: macbookTable() } },
      { baseRevision: initial.revision, actor, allowedMachineIds })
    assert.notEqual(saved.revision, initial.revision, '머신 규칙도 동시 수정 감지 버전에 들어간다')
    const forMacbook = store.forMachine('macbook')
    assert.deepEqual(forMacbook.scope, { kind: 'machine', machineId: 'macbook' })
    assert.equal(resolveAiDelegationPolicyRule({ workType: 'other', analysisDepth: 'standard' }, 'sub-card', forMacbook.policy).modelId, 'sonnet')
    assert.equal(resolveAiDelegationPolicyRule({ workType: 'other', analysisDepth: 'standard' }, 'sub-card', store.forMachine('other-mac').policy).modelId,
      aiDelegationPolicy.rules.find((rule) => rule.cardLevel === 'sub-card' && rule.analysisDepth === 'standard').modelId, '규칙이 없는 머신은 기본 표를 쓴다')

    const file = path.join(directory, '_ai-delegation-policy.json')
    const stored = JSON.parse(await readFile(file, 'utf8'))
    assert.equal(stored.machineOverrides.macbook.updatedBy.name, '김용민')
    const firstOverrideAt = stored.machineOverrides.macbook.updatedAt

    // 다시 읽어도 같은 규칙·버전이다.
    const reloaded = await createAiDelegationPolicyStore({ dataDirectory: directory })
    assert.equal(reloaded.get().revision, saved.revision)
    assert.equal(reloaded.forMachine('macbook').scope.kind, 'machine')

    // 머신 규칙을 보내지 않은 저장(이전 화면)은 머신 규칙을 그대로 두고, 내용이 같은 머신 규칙은 저장 시각을 유지한다.
    const defaultOnly = content(aiDelegationPolicy)
    defaultOnly.defaultModes.codex = 'read-only'
    await new Promise((resolve) => setTimeout(resolve, 5))
    const keptByOldClient = await store.set(defaultOnly, { baseRevision: saved.revision, actor, allowedMachineIds })
    assert.equal(store.forMachine('macbook').scope.kind, 'machine')
    const resent = await store.set({ ...defaultOnly, machineOverrides: { macbook: macbookTable() } }, { baseRevision: keptByOldClient.revision, actor, allowedMachineIds })
    assert.equal(JSON.parse(await readFile(file, 'utf8')).machineOverrides.macbook.updatedAt, firstOverrideAt)
    assert.equal(aiDelegationMachineOverridesPublicView(resent.machineOverrides).macbook.policy.rules.length, macbookTable().rules.length)

    // 등록되지 않은 머신은 거부하고, 빈 객체는 머신 규칙을 모두 지운다.
    await assert.rejects(store.set({ ...defaultOnly, machineOverrides: { ghost: macbookTable() } }, { baseRevision: resent.revision, actor, allowedMachineIds }),
      /등록된 서브 머신이 아니어서/)
    const cleared = await store.set({ ...defaultOnly, machineOverrides: {} }, { baseRevision: resent.revision, actor, allowedMachineIds })
    assert.equal(store.forMachine('macbook').scope.kind, 'default')
    assert.equal(JSON.parse(await readFile(file, 'utf8')).machineOverrides, undefined, '머신 규칙이 없으면 파일에 키를 쓰지 않는다')

    // 머신 등록을 지우면 그 머신 규칙도 지운다.
    const again = await store.set({ ...defaultOnly, machineOverrides: { macbook: macbookTable() } }, { baseRevision: cleared.revision, actor, allowedMachineIds })
    assert.equal(again.machineOverrides.macbook.policy.rules.length > 0, true)
    await store.removeMachine('macbook')
    assert.equal(store.forMachine('macbook').scope.kind, 'default')
    assert.equal((await createAiDelegationPolicyStore({ dataDirectory: directory })).forMachine('macbook').scope.kind, 'default')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('위임 응답의 aiPolicy는 서브 머신 전용 표를 썼을 때만 그 머신을 알린다', () => {
  const request = { workType: 'other', analysisDepth: 'standard', override: null }
  const rule = resolveAiDelegationPolicyRule(request, 'sub-card', aiDelegationPolicy)
  const base = { request, cardLevel: 'sub-card', rule, selection: null, policy: aiDelegationPolicy }
  assert.equal(aiDelegationPolicyView({ ...base, scope: { kind: 'machine', machineId: 'macbook' } }).policyMachineId, 'macbook')
  assert.equal('policyMachineId' in aiDelegationPolicyView({ ...base, scope: { kind: 'default' } }), false)
  assert.equal('policyMachineId' in aiDelegationPolicyView(base), false)
})
