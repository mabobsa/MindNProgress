import { useCallback, useEffect, useMemo, useState } from 'react'
import './AiDelegationPolicyDialog.css'

// 하위 카드 위임·그룹 문서 지시의 새 대화 CLI·모델·사고 강도를 정하는 서버 위임 규칙 편집 화면.
// 저장하면 다음 위임부터 서버가 적용하며 AI 대화에는 알리지 않는다(server/lib/aiDelegationPolicy.mjs).
// 서브 머신 탭에서는 그 머신에서 새 대화를 만들 때 쓸 전용 규칙(표 전체)과 머신별 기본 Claude 계정을 정한다.

type WorkType = 'review' | 'other'
type CardLevel = 'any' | 'document-root' | 'sub-card'
type AnalysisDepth = 'any' | 'standard' | 'deep'
type PolicyRule = {
  workType: WorkType
  cardLevel: CardLevel
  analysisDepth: AnalysisDepth
  agent: { backend: string; label: string }
  modelId: string
  thoughtLevelId: string
}
type PolicyContent = { rules: PolicyRule[]; defaultModes: Record<string, string> }
type Actor = { id: string; name: string } | null
type MachineInfo = { machineId: string; label: string; role: string; enabled: boolean }
type MachineOverrideView = { policy: PolicyContent; updatedAt: string | null; updatedBy: Actor }
type PolicyResponse = {
  policy: PolicyContent
  revision: string
  source: 'default' | 'saved'
  updatedAt: string | null
  updatedBy: Actor
  defaults: PolicyContent
  machineOverrides?: Record<string, MachineOverrideView>
  mainMachineId?: string
  machines?: MachineInfo[]
}
type AionOption = { id: string; label: string }
type ClaudeAccount = { id: string; number: number; label: string }
type AionAgent = {
  id: string
  name: string
  backend: string
  models: AionOption[]
  thoughtLevels: AionOption[]
  modes: AionOption[]
  defaultModelId?: string
  defaultThoughtLevel?: string
  defaultMode?: string
  claudeAccounts?: ClaudeAccount[]
}
type ClaudeRolePolicy = { coordinator?: string; others?: string }
type MachineOptions = { loading: boolean; agents: AionAgent[]; error: string; claudeAccountPolicy: ClaudeRolePolicy }

const WORK_TYPES: { id: WorkType; label: string }[] = [{ id: 'review', label: '검수' }, { id: 'other', label: '검수 외' }]
const CARD_LEVELS: { id: CardLevel; label: string }[] = [{ id: 'any', label: '모두' }, { id: 'document-root', label: '문서 루트' }, { id: 'sub-card', label: '하위 카드' }]
const ANALYSIS_DEPTHS: { id: AnalysisDepth; label: string }[] = [{ id: 'any', label: '모두' }, { id: 'standard', label: '기본' }, { id: 'deep', label: '대규모·복잡한 분석' }]
const CLAUDE_ROLES: { id: keyof ClaudeRolePolicy; label: string }[] = [
  { id: 'others', label: '문서·카드 대화와 AI 위임' },
  { id: 'coordinator', label: '그룹 총괄 대화' },
]

class PolicyRequestError extends Error {
  readonly status: number
  readonly body: { current?: PolicyResponse }
  constructor(message: string, status: number, body: { current?: PolicyResponse }) {
    super(message)
    this.status = status
    this.body = body
  }
}

async function policyRequest<T>(pathname: string, init?: RequestInit) {
  const response = await fetch(pathname, {
    ...init,
    credentials: 'include',
    headers: { ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...init?.headers },
  })
  const body = await response.json().catch(() => ({})) as T & { error?: string; current?: PolicyResponse }
  if (!response.ok) throw new PolicyRequestError(body.error ?? '요청을 처리하지 못했습니다.', response.status, body)
  return body
}

/** 서버 검증과 같은 기준으로, 모든 조건이 정확히 한 행에 맞는지 미리 알린다. */
function coverageProblems(rules: PolicyRule[]) {
  const problems: string[] = []
  for (const workType of WORK_TYPES) for (const cardLevel of CARD_LEVELS.slice(1)) for (const depth of ANALYSIS_DEPTHS.slice(1)) {
    const count = rules.filter((rule) => rule.workType === workType.id && ['any', cardLevel.id].includes(rule.cardLevel)
      && ['any', depth.id].includes(rule.analysisDepth)).length
    if (count !== 1) problems.push(`${workType.label}·${cardLevel.label}·${depth.label} (${count === 0 ? '맞는 행 없음' : `${count}개 행이 겹침`})`)
  }
  return problems
}

const sameContent = (left: PolicyContent | null | undefined, right: PolicyContent | null | undefined) => JSON.stringify(left ?? null) === JSON.stringify(right ?? null)
const cloneContent = (content: PolicyContent): PolicyContent => JSON.parse(JSON.stringify(content))
const usedBackendsOf = (content: PolicyContent) => [...new Set(content.rules.map((rule) => rule.agent.backend))]
// 저장할 때는 표에서 쓰는 CLI의 기본 권한 모드만 보낸다.
const payloadOf = (content: PolicyContent) => ({
  rules: content.rules,
  defaultModes: Object.fromEntries(usedBackendsOf(content).flatMap((backend) => content.defaultModes[backend] ? [[backend, content.defaultModes[backend]]] : [])),
})
const formatActor = (actor: Actor, at: string | null) => `${actor?.name ?? '알 수 없음'} · ${at ? new Date(at).toLocaleString('ko-KR') : '시각 없음'}`

// AionUi에서 확인되지 않은 저장값도 지우지 않고 그대로 보여준다.
const optionsWithCurrent = (options: AionOption[], current: string) =>
  options.some((option) => option.id === current) || !current ? options : [{ id: current, label: `${current} (AionUi에서 확인 안 됨)` }, ...options]

/** 규칙 표 한 개(기본 표 또는 서브 머신 전용 표)의 편집 영역. 선택지는 그 머신의 AionUi 목록을 쓴다. */
function PolicyTableEditor({ content, savedContent, resetContent, resetLabel, agents, editable, onChange }: {
  content: PolicyContent
  savedContent: PolicyContent | null
  resetContent: PolicyContent | null
  resetLabel: string
  agents: AionAgent[]
  editable: boolean
  onChange: (content: PolicyContent) => void
}) {
  // CLI는 AionUi 에이전트의 backend로 고른다. 같은 backend가 여럿이면 첫 에이전트의 모델·사고 강도 목록을 쓴다.
  const agentsByBackend = useMemo(() => {
    const map = new Map<string, AionAgent>()
    for (const agent of agents) if (agent.backend && !map.has(agent.backend)) map.set(agent.backend, agent)
    return map
  }, [agents])
  const problems = useMemo(() => coverageProblems(content.rules), [content])
  const usedBackends = useMemo(() => usedBackendsOf(content), [content])

  const updateRule = (index: number, patch: Partial<PolicyRule>) =>
    onChange({ ...content, rules: content.rules.map((rule, position) => position === index ? { ...rule, ...patch } : rule) })

  const changeBackend = (index: number, backend: string) => {
    const agent = agentsByBackend.get(backend)
    if (!agent) return
    const current = content.rules[index]
    const modelId = agent.models.some((model) => model.id === agent.defaultModelId) ? agent.defaultModelId! : agent.models[0]?.id ?? ''
    const thoughtLevelId = agent.thoughtLevels.some((level) => level.id === current.thoughtLevelId) ? current.thoughtLevelId
      : agent.thoughtLevels.some((level) => level.id === agent.defaultThoughtLevel) ? agent.defaultThoughtLevel! : agent.thoughtLevels[0]?.id ?? current.thoughtLevelId
    updateRule(index, { agent: { backend, label: agent.name }, modelId, thoughtLevelId })
  }

  const addRule = () => {
    const base = content.rules.at(-1)
    if (!base) return
    onChange({ ...content, rules: [...content.rules, { ...base, agent: { ...base.agent } }] })
  }

  return (
    <>
      <div className="ai-delegation-policy-table-wrap">
        <table className="ai-delegation-policy-table">
          <thead>
            <tr><th>업무 유형</th><th>카드 구분</th><th>분석 규모</th><th>CLI</th><th>모델</th><th>사고 강도</th><th aria-label="행 삭제" /></tr>
          </thead>
          <tbody>
            {content.rules.map((rule, index) => {
              const agent = agentsByBackend.get(rule.agent.backend)
              const backendOptions = optionsWithCurrent([...agentsByBackend.values()].map((candidate) => ({ id: candidate.backend, label: candidate.name })), rule.agent.backend)
              return (
                <tr key={index}>
                  <td>
                    <select aria-label={`${index + 1}번째 행 업무 유형`} value={rule.workType} disabled={!editable} onChange={(event) => updateRule(index, { workType: event.target.value as WorkType })}>
                      {WORK_TYPES.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                    </select>
                  </td>
                  <td>
                    <select aria-label={`${index + 1}번째 행 카드 구분`} value={rule.cardLevel} disabled={!editable} onChange={(event) => updateRule(index, { cardLevel: event.target.value as CardLevel })}>
                      {CARD_LEVELS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                    </select>
                  </td>
                  <td>
                    <select aria-label={`${index + 1}번째 행 분석 규모`} value={rule.analysisDepth} disabled={!editable} onChange={(event) => updateRule(index, { analysisDepth: event.target.value as AnalysisDepth })}>
                      {ANALYSIS_DEPTHS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                    </select>
                  </td>
                  <td>
                    <select aria-label={`${index + 1}번째 행 CLI`} value={rule.agent.backend} disabled={!editable} onChange={(event) => changeBackend(index, event.target.value)}>
                      {backendOptions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                    </select>
                  </td>
                  <td>
                    <select aria-label={`${index + 1}번째 행 모델`} value={rule.modelId} disabled={!editable || !agent} onChange={(event) => updateRule(index, { modelId: event.target.value })}>
                      {optionsWithCurrent(agent?.models ?? [], rule.modelId).map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                    </select>
                  </td>
                  <td>
                    <select aria-label={`${index + 1}번째 행 사고 강도`} value={rule.thoughtLevelId} disabled={!editable || !agent} onChange={(event) => updateRule(index, { thoughtLevelId: event.target.value })}>
                      {optionsWithCurrent(agent?.thoughtLevels ?? [], rule.thoughtLevelId).map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                    </select>
                  </td>
                  <td>
                    <button type="button" className="ai-delegation-policy-remove" disabled={!editable || content.rules.length <= 1}
                      onClick={() => onChange({ ...content, rules: content.rules.filter((_, position) => position !== index) })}
                      aria-label={`${index + 1}번째 행 삭제`}>삭제</button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="ai-delegation-policy-row-actions">
        <button type="button" disabled={!editable} onClick={addRule}>행 추가</button>
        <button type="button" disabled={!editable || !resetContent || sameContent(resetContent, content)} onClick={() => { if (resetContent) onChange(cloneContent(resetContent)) }}>{resetLabel}</button>
        <button type="button" disabled={!editable || !savedContent || sameContent(savedContent, content)} onClick={() => { if (savedContent) onChange(cloneContent(savedContent)) }}>변경 취소</button>
      </div>

      {problems.length > 0
        ? <div className="password-error" role="alert">모든 조건이 정확히 한 행에 맞아야 저장할 수 있습니다. 확인할 조건: {problems.join(', ')}</div>
        : <p className="ai-delegation-policy-hint">조건 8개({WORK_TYPES.map((option) => option.label).join('·')} × 문서 루트·하위 카드 × 기본·대규모 분석)가 모두 한 행에 맞습니다.</p>}

      <section className="ai-delegation-policy-modes">
        <h4>기본 권한 모드</h4>
        <p>규칙에는 권한 모드가 없습니다. 같은 CLI의 요청값이나 기존 대화의 모드가 없을 때만 이 값을 씁니다. 다른 CLI의 모드는 물려받지 않습니다.</p>
        {usedBackends.map((backend) => {
          const agent = agentsByBackend.get(backend)
          const current = content.defaultModes[backend] ?? ''
          return (
            <label key={backend} className="distributed-work-field">
              <span>{agent?.name ?? content.rules.find((rule) => rule.agent.backend === backend)?.agent.label ?? backend}</span>
              <select value={current} disabled={!editable || !agent} onChange={(event) => onChange({ ...content, defaultModes: { ...content.defaultModes, [backend]: event.target.value } })}>
                <option value="">지정 안 함 (AionUi 기본값)</option>
                {optionsWithCurrent(agent?.modes ?? [], current).map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
              </select>
            </label>
          )
        })}
      </section>
    </>
  )
}

export function AiDelegationPolicyDialog({ onClose }: { onClose: () => void }) {
  const [saved, setSaved] = useState<PolicyResponse | null>(null)
  const [draft, setDraft] = useState<PolicyContent | null>(null)
  // 서브 머신별 전용 규칙 초안. null이면 기본 규칙을 쓴다.
  const [overrideDrafts, setOverrideDrafts] = useState<Record<string, PolicyContent | null>>({})
  const [tab, setTab] = useState('')
  const [machineOptions, setMachineOptions] = useState<Record<string, MachineOptions>>({})
  const [claudeDrafts, setClaudeDrafts] = useState<Record<string, ClaudeRolePolicy>>({})
  const [claudeSaving, setClaudeSaving] = useState(false)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const mainMachineId = saved?.mainMachineId ?? ''
  const subMachines = useMemo(() => (saved?.machines ?? []).filter((machine) => machine.role === 'sub'), [saved])
  const activeMachineId = tab || mainMachineId
  const onMainTab = !tab || tab === mainMachineId

  const applySaved = useCallback((payload: PolicyResponse) => {
    setSaved(payload)
    setDraft(cloneContent(payload.policy))
    setOverrideDrafts(Object.fromEntries((payload.machines ?? []).filter((machine) => machine.role === 'sub').map((machine) => {
      const override = payload.machineOverrides?.[machine.machineId]
      return [machine.machineId, override ? cloneContent(override.policy) : null]
    })))
  }, [])

  // 머신마다 AionUi 에이전트·모델·Claude 계정 목록이 달라 탭을 열 때 그 머신의 목록을 불러온다.
  const loadMachineOptions = useCallback((machineId: string) => {
    setMachineOptions((current) => ({ ...current, [machineId]: { loading: true, agents: current[machineId]?.agents ?? [], error: '', claudeAccountPolicy: current[machineId]?.claudeAccountPolicy ?? {} } }))
    const query = machineId ? `?machineId=${encodeURIComponent(machineId)}` : ''
    void policyRequest<{ agents?: AionAgent[]; claudeAccountPolicy?: ClaudeRolePolicy }>(`/api/integrations/aionui/options${query}`).then((options) => {
      const policy = options.claudeAccountPolicy ?? {}
      setMachineOptions((current) => ({ ...current, [machineId]: { loading: false, agents: options.agents ?? [], error: '', claudeAccountPolicy: policy } }))
      setClaudeDrafts((current) => ({ ...current, [machineId]: { others: policy.others ?? '', coordinator: policy.coordinator ?? '' } }))
    }).catch((loadError) => {
      setMachineOptions((current) => ({ ...current, [machineId]: { loading: false, agents: [], claudeAccountPolicy: {},
        error: loadError instanceof Error ? loadError.message : 'AionUi 에이전트 목록을 불러오지 못했습니다.' } }))
    })
  }, [])

  useEffect(() => {
    let active = true
    void policyRequest<PolicyResponse>('/api/account/ai-delegation-policy').then((payload) => {
      if (!active) return
      applySaved(payload)
      loadMachineOptions(payload.mainMachineId ?? '')
    }).catch((loadError) => {
      if (active) setError(loadError instanceof Error ? loadError.message : 'AI 위임 규칙을 불러오지 못했습니다.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [applySaved, loadMachineOptions])

  const openTab = (machineId: string) => {
    setTab(machineId)
    setNotice('')
    if (!machineOptions[machineId]) loadMachineOptions(machineId)
  }

  const savedOverride = (machineId: string) => saved?.machineOverrides?.[machineId]?.policy ?? null
  const dirty = Boolean(saved && draft && (!sameContent(saved.policy, draft)
    || subMachines.some((machine) => !sameContent(savedOverride(machine.machineId), overrideDrafts[machine.machineId]))))
  const allProblems = useMemo(() => [
    ...(draft ? coverageProblems(draft.rules) : []),
    ...subMachines.flatMap((machine) => {
      const content = overrideDrafts[machine.machineId]
      return content && coverageProblems(content.rules).length > 0 ? [`${machine.label} 전용 규칙`] : []
    }),
  ], [draft, overrideDrafts, subMachines])

  const requestClose = useCallback(() => {
    if (dirty && !window.confirm('저장하지 않은 위임 규칙 변경을 버릴까요?')) return
    onClose()
  }, [dirty, onClose])

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') requestClose() }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [requestClose])

  const save = async () => {
    if (!saved || !draft || allProblems.length > 0) return
    setSubmitting(true)
    setError('')
    setNotice('')
    try {
      const machineOverrides = Object.fromEntries(Object.entries(overrideDrafts).flatMap(([machineId, content]) => content ? [[machineId, payloadOf(content)]] : []))
      const result = await policyRequest<PolicyResponse>('/api/account/ai-delegation-policy', {
        method: 'PUT',
        body: JSON.stringify({ ...payloadOf(draft), machineOverrides, baseRevision: saved.revision }),
      })
      applySaved(result)
      setNotice('위임 규칙을 저장했습니다. 다음 위임부터 적용되며 AI 대화에는 따로 알리지 않습니다.')
    } catch (saveError) {
      if (saveError instanceof PolicyRequestError && saveError.status === 409 && saveError.body.current) {
        setSaved(saveError.body.current)
      }
      setError(saveError instanceof Error ? saveError.message : '위임 규칙을 저장하지 못했습니다.')
    } finally {
      setSubmitting(false)
    }
  }

  const activeOptions = machineOptions[activeMachineId]
  const activeAgents = activeOptions?.agents ?? []
  const editable = activeAgents.length > 0 && !submitting
  const activeMachine = (saved?.machines ?? []).find((machine) => machine.machineId === activeMachineId)
  const activeOverride = onMainTab ? null : overrideDrafts[activeMachineId] ?? null
  const savedActiveOverride = onMainTab ? null : saved?.machineOverrides?.[activeMachineId] ?? null

  const toggleOverride = (enabled: boolean) => {
    if (!draft || onMainTab) return
    if (!enabled && activeOverride && !window.confirm(`${activeMachine?.label ?? activeMachineId}의 전용 규칙을 끄고 기본 규칙을 쓸까요? 저장해야 반영됩니다.`)) return
    setOverrideDrafts((current) => ({ ...current, [activeMachineId]: enabled ? cloneContent(draft) : null }))
    setNotice('')
  }

  // 머신별 기본 Claude 계정. 계정이 2개 이상인 머신에서만 고를 수 있다.
  const claudeAccounts = useMemo(() => {
    const seen = new Map<string, ClaudeAccount>()
    for (const agent of activeOptions?.agents ?? []) for (const account of agent.claudeAccounts ?? []) if (!seen.has(account.id)) seen.set(account.id, account)
    return [...seen.values()].sort((left, right) => left.number - right.number)
  }, [activeOptions])
  const claudeDraft = claudeDrafts[activeMachineId] ?? {}
  const savedClaude = activeOptions?.claudeAccountPolicy ?? {}
  const claudeDirty = CLAUDE_ROLES.some((role) => (claudeDraft[role.id] ?? '') !== (savedClaude[role.id] ?? ''))
  const saveClaudeAccounts = async () => {
    setClaudeSaving(true)
    setError('')
    setNotice('')
    try {
      for (const role of CLAUDE_ROLES) {
        if ((claudeDraft[role.id] ?? '') === (savedClaude[role.id] ?? '')) continue
        await policyRequest('/api/account/claude-account-policy', {
          method: 'PUT', body: JSON.stringify({ machineId: activeMachineId, role: role.id, accountId: claudeDraft[role.id] ?? '' }),
        })
      }
      loadMachineOptions(activeMachineId)
      setNotice(`${activeMachine?.label ?? activeMachineId}의 기본 Claude 계정을 저장했습니다. 다음 새 대화부터 적용됩니다.`)
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : '기본 Claude 계정을 저장하지 못했습니다.')
    } finally {
      setClaudeSaving(false)
    }
  }

  return (
    <div className="history-modal-backdrop" onPointerDown={(event) => { if (event.target === event.currentTarget) requestClose() }}>
      <section className="history-modal ai-delegation-policy-modal" role="dialog" aria-modal="true" aria-label="AI 위임 규칙">
        <header>
          <div><span>내 계정</span><strong>AI 위임 규칙</strong></div>
          <button onClick={requestClose} aria-label="AI 위임 규칙 닫기">
            <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
          </button>
        </header>

        {loading ? (
          <div className="ai-delegation-policy-loading" role="status">위임 규칙을 불러오는 중…</div>
        ) : (
          <div className="ai-delegation-policy-body">
            <p className="ai-delegation-policy-intro">
              하위 카드 위임과 그룹 문서 지시로 새 AI 대화를 만들 때 서버가 이 표에서 한 행을 골라 CLI·모델·사고 강도를 정합니다.
              업무 유형(검수 여부)을 먼저 보며, 문서 루트만 상위 카드이고 하위에 다시 위임하는 중간 카드도 하위 카드입니다.
              이어가려는 대화의 모델이 규칙과 다르면 새 대화로 실행합니다. 저장하면 다음 위임부터 적용되며 AI 대화에는 따로 알리지 않습니다.
              {subMachines.length > 0 && ' 서브 머신 탭에서 그 머신에서 새 대화를 만들 때 쓸 전용 규칙을 켤 수 있으며, 전용 규칙이 없으면 기본 규칙을 씁니다.'}
            </p>

            {subMachines.length > 0 && (
              <div className="ai-delegation-policy-tabs" role="tablist" aria-label="규칙을 편집할 머신">
                <button type="button" role="tab" aria-selected={onMainTab} className={onMainTab ? 'active' : ''} onClick={() => openTab(mainMachineId)}>
                  기본 규칙<small>{(saved?.machines ?? []).find((machine) => machine.machineId === mainMachineId)?.label ?? mainMachineId}</small>
                </button>
                {subMachines.map((machine) => (
                  <button key={machine.machineId} type="button" role="tab" aria-selected={activeMachineId === machine.machineId}
                    className={activeMachineId === machine.machineId ? 'active' : ''} onClick={() => openTab(machine.machineId)}>
                    {machine.label}<small>{overrideDrafts[machine.machineId] ? '전용 규칙' : '기본 규칙 사용'}</small>
                  </button>
                ))}
              </div>
            )}

            {activeOptions?.error && <div className="password-error" role="alert">{activeOptions.error} 목록을 불러오기 전에는 이 머신의 규칙을 바꿀 수 없습니다.</div>}
            {activeOptions?.loading && <div className="ai-delegation-policy-hint" role="status">{activeMachine?.label ?? '실행 머신'}의 AionUi 목록을 불러오는 중…</div>}
            {error && <div className="password-error" role="alert">{error}</div>}
            {notice && <div className="distributed-work-notice" role="status">{notice}</div>}

            {draft && onMainTab && (
              <>
                <PolicyTableEditor content={draft} savedContent={saved?.policy ?? null} resetContent={saved?.defaults ?? null} resetLabel="기본값 불러오기"
                  agents={activeAgents} editable={editable} onChange={(content) => { setDraft(content); setNotice('') }} />
                <p className="ai-delegation-policy-meta">
                  {saved?.source === 'saved'
                    ? `마지막 저장: ${formatActor(saved.updatedBy, saved.updatedAt)}`
                    : '아직 저장한 적이 없어 기본 규칙(2026-11-09 결정)을 쓰고 있습니다.'}
                  {saved && <> · 규칙 버전 <code>{saved.revision}</code></>}
                </p>
              </>
            )}

            {draft && !onMainTab && (
              <>
                <label className="ai-delegation-policy-override-toggle">
                  <input type="checkbox" checked={Boolean(activeOverride)} disabled={submitting || (!activeOverride && !editable)}
                    onChange={(event) => toggleOverride(event.target.checked)} />
                  <span>{activeMachine?.label ?? activeMachineId} 전용 규칙 사용</span>
                </label>
                {activeOverride ? (
                  <>
                    <PolicyTableEditor content={activeOverride} savedContent={savedActiveOverride?.policy ?? null} resetContent={draft} resetLabel="기본 규칙 복사"
                      agents={activeAgents} editable={editable}
                      onChange={(content) => { setOverrideDrafts((current) => ({ ...current, [activeMachineId]: content })); setNotice('') }} />
                    <p className="ai-delegation-policy-meta">
                      {savedActiveOverride ? `전용 규칙 마지막 저장: ${formatActor(savedActiveOverride.updatedBy, savedActiveOverride.updatedAt)}` : '아직 저장하지 않은 전용 규칙입니다. 저장하면 이 머신의 다음 새 대화부터 적용됩니다.'}
                    </p>
                  </>
                ) : (
                  <p className="ai-delegation-policy-hint">이 머신에서 새 대화를 만들 때 기본 규칙을 씁니다. 이 머신의 CLI·모델이 다르면 전용 규칙을 켜세요.</p>
                )}
              </>
            )}

            {draft && activeOptions && !activeOptions.loading && !activeOptions.error && claudeAccounts.length >= 2 && (
              <section className="ai-delegation-policy-claude">
                <h4>{activeMachine?.label ?? activeMachineId} 기본 Claude 계정</h4>
                <p>이 머신에서 새 Claude Code 대화를 만들 때 계정을 지정하지 않으면 이 계정을 씁니다. 지정하지 않으면 1번(기본) 계정을 씁니다.</p>
                    {CLAUDE_ROLES.map((role) => (
                      <label key={role.id} className="distributed-work-field">
                        <span>{role.label}</span>
                        <select aria-label={`${role.label} 기본 Claude 계정`} value={claudeDraft[role.id] ?? ''} disabled={claudeSaving}
                          onChange={(event) => { setClaudeDrafts((current) => ({ ...current, [activeMachineId]: { ...current[activeMachineId], [role.id]: event.target.value } })); setNotice('') }}>
                          <option value="">지정 안 함 (1번 기본 계정)</option>
                          {claudeAccounts.map((account) => <option key={account.id} value={account.id}>{account.number}번 · {account.label}</option>)}
                        </select>
                      </label>
                    ))}
                    <div className="ai-delegation-policy-row-actions">
                      <button type="button" disabled={claudeSaving || !claudeDirty} onClick={() => void saveClaudeAccounts()}>{claudeSaving ? '저장 중…' : '기본 계정 저장'}</button>
                    </div>
              </section>
            )}
          </div>
        )}

        <footer className="distributed-work-footer">
          <div className="password-actions">
            <button type="button" onClick={requestClose}>닫기</button>
            <button type="submit" disabled={submitting || !dirty || allProblems.length > 0 || !saved} onClick={() => void save()}>{submitting ? '저장 중…' : '저장'}</button>
          </div>
        </footer>
      </section>
    </div>
  )
}
