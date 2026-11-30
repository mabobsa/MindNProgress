import { aiConversationLinksFromData, primaryAiConversationIdFromData } from '../../src/utils/aiConversations.mjs'
import { aiDelegationResumeModelMatches } from './aiDelegationPolicy.mjs'

// 같은 CLI는 담당 대화를 유지하고 실행 직전에 모델을 바꾼다. 다른 CLI 후보만 최신순으로 확인한다.
// 조회 실패를 일치 모델 없음으로 취급하면 중복 대화가 생기므로 실패는 호출자에게 그대로 전달한다.
export async function resolvePrimaryConversationPolicy(data, rule, readModel, { handoffOnBackendChange = false } = {}) {
  const primaryConversationId = primaryAiConversationIdFromData(data)
  const links = aiConversationLinksFromData(data)
  const primary = links.find((link) => link.conversationId === primaryConversationId)
  if (!primary || !rule) return null
  const current = await readModel(primary)
  const currentModelId = typeof current === 'object' && current ? current.modelId : current
  if (handoffOnBackendChange) {
    if (!current?.backend) throw new Error('현재 담당 대화의 CLI를 확인할 수 없습니다.')
    if (current.backend !== rule.agent.backend) return {
      previousConversationId: primaryConversationId, conversationId: null,
      currentModelId, expectedModelId: rule.modelId, strategy: 'new', requiresHandoff: true,
      previousBackend: current.backend, nextBackend: rule.agent.backend,
    }
  }
  if (rule.agent?.backend && current?.backend === rule.agent.backend
    && aiDelegationResumeModelMatches(rule, currentModelId) !== true) return {
    previousConversationId: primaryConversationId, conversationId: primaryConversationId,
    currentModelId, expectedModelId: rule.modelId, strategy: 'resume', modelChange: true,
  }
  if (aiDelegationResumeModelMatches(rule, currentModelId) === true) return null
  for (const candidate of [...links].reverse()) {
    if (candidate.conversationId === primaryConversationId) continue
    const candidateModel = await readModel(candidate)
    const modelId = typeof candidateModel === 'object' && candidateModel ? candidateModel.modelId : candidateModel
    if (aiDelegationResumeModelMatches(rule, modelId) === true) return {
      previousConversationId: primaryConversationId, conversationId: candidate.conversationId,
      currentModelId, expectedModelId: rule.modelId, strategy: 'resume',
    }
  }
  return { previousConversationId: primaryConversationId, conversationId: null, currentModelId, expectedModelId: rule.modelId, strategy: 'new' }
}

const delegationPrimaryError = (reasonCode, message) => Object.assign(new Error(message), { status: 409, reasonCode })

export async function resolveAiDelegationPrimary(data, rule, readModel, request) {
  const expectedConversationId = primaryAiConversationIdFromData(data)
  const links = aiConversationLinksFromData(data)
  if (links.length && !links.some((link) => link.conversationId === expectedConversationId)) {
    throw delegationPrimaryError('AI_DELEGATION_PRIMARY_REQUIRED', '담당 대화가 없습니다. AI 대화 선택 목록에서 담당을 체크해 주세요.')
  }
  const resolution = await resolvePrimaryConversationPolicy(data, rule, readModel)
  const conversationId = resolution ? resolution.conversationId : expectedConversationId
  return { expectedConversationId, modelId: rule.modelId,
    requestedStrategy: request.strategy, requestedConversationId: request.conversationId,
    strategy: conversationId ? 'resume' : 'new', conversationId,
    ...(resolution ? { resolution } : {}) }
}

// 사용자가 담당 머신 이동을 지정한 위임(2026-11-30 결정). 담당이 다른 머신에 있으면 요청한 머신에 연결된 대화 중
// 규칙 CLI의 최신 대화를 이어가고, 없으면 그 머신에 새 대화를 만든다. 담당은 실행이 확인된 뒤 호출자가 옮긴다.
// 담당이 없거나 이미 요청한 머신에 있으면 null을 돌려 기존 담당 선택을 그대로 쓴다.
export async function resolveAiDelegationMachineChange(data, rule, readModel, { targetMachineId, homeMachineOf, strategy, conversationId }) {
  const expectedConversationId = primaryAiConversationIdFromData(data)
  const links = aiConversationLinksFromData(data)
  if (links.length && !links.some((link) => link.conversationId === expectedConversationId)) {
    throw delegationPrimaryError('AI_DELEGATION_PRIMARY_REQUIRED', '담당 대화가 없습니다. AI 대화 선택 목록에서 담당을 체크해 주세요.')
  }
  const primary = links.find((link) => link.conversationId === expectedConversationId)
  if (!primary) return null
  const previousMachineId = homeMachineOf(primary)
  if (previousMachineId === targetMachineId) return null
  let reused = null
  for (const candidate of [...links].reverse()) {
    if (candidate.conversationId === expectedConversationId || homeMachineOf(candidate) !== targetMachineId) continue
    const current = await readModel(candidate)
    if (!current) continue
    const sameCli = rule.agent?.backend ? current.backend === rule.agent.backend : aiDelegationResumeModelMatches(rule, current.modelId) === true
    if (sameCli) { reused = { conversationId: candidate.conversationId, currentModelId: current.modelId }; break }
  }
  return { expectedConversationId, modelId: rule.modelId, requestedStrategy: strategy, requestedConversationId: conversationId,
    strategy: reused ? 'resume' : 'new', conversationId: reused?.conversationId ?? null,
    machineChange: { previousConversationId: expectedConversationId, previousMachineId, targetMachineId,
      ...(reused ? { reusedConversationId: reused.conversationId, reusedModelId: reused.currentModelId } : {}) } }
}

export function assertAiDelegationPrimaryUnchanged(data, selection) {
  if (selection && primaryAiConversationIdFromData(data) !== selection.expectedConversationId) {
    throw delegationPrimaryError('AI_DELEGATION_PRIMARY_CHANGED', '위임 준비 중 담당 대화가 변경되었습니다. 최신 담당과 위임 규칙으로 다시 요청해 주세요.')
  }
}

// 담당 선택과 새 대화 생성을 분리하여 보조 대화로 지시가 임의 전달되지 않도록 한다.
export function resolveGroupInstructionConversation(data, { strategy, conversationId = '', targetConversationRole = 'primary', overrideEvidence }) {
  const links = aiConversationLinksFromData(data)
  const primaryConversationId = primaryAiConversationIdFromData(data)
  const fail = (code, message) => ({ valid: false, reasonCode: `GROUP_DOCUMENT_INSTRUCTION_${code}`, message, primaryConversationId })
  if (!['primary', 'auxiliary'].includes(targetConversationRole)) return fail('CONVERSATION_ROLE_INVALID', '대화 역할은 primary 또는 auxiliary여야 합니다.')
  if (targetConversationRole === 'auxiliary') {
    if (!String(overrideEvidence ?? '').trim()) return fail('AUXILIARY_APPROVAL_REQUIRED', '보조 대화에 지시하려면 이번 보조 AI 사용을 지정한 사용자 요청을 aiPolicyOverride.evidence에 전달하세요.')
    if (strategy === 'resume' && !links.some((link) => link.conversationId === conversationId)) return fail('CONVERSATION_INVALID', '보조 대화는 대상 카드에 연결된 conversationId를 지정해야 합니다.')
    return { valid: true, conversationId, primaryConversationId }
  }
  if (strategy === 'new') {
    if (links.length) return fail('PRIMARY_CONVERSATION_EXISTS', '이미 연결된 대화가 있습니다. AI 대화 선택에서 담당을 선택하거나 명시적인 인계 도구로 담당을 교체하세요. 새 보조 대화를 자동 생성하지 않습니다.')
    return { valid: true, conversationId: '', primaryConversationId: null }
  }
  if (!primaryConversationId || !links.some((link) => link.conversationId === primaryConversationId)) return fail('PRIMARY_CONVERSATION_REQUIRED', '담당 대화가 없습니다. AI 대화 선택 목록에서 담당 대화를 체크해 주세요.')
  if (conversationId && conversationId !== primaryConversationId) return fail('PRIMARY_CONVERSATION_MISMATCH', '지정한 대화는 현재 담당이 아닙니다. primaryConversationId의 담당 대화를 사용하거나 AI 대화 선택에서 담당을 변경해 주세요.')
  return { valid: true, conversationId: primaryConversationId, primaryConversationId }
}
