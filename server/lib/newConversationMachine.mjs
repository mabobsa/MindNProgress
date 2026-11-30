import { normalizeMachineId } from './subMachines.mjs'

// 위임·그룹 문서 지시가 새 대화를 만들 머신의 우선순위다. 머신을 실제로 쓸 수 있는지는 호출부가 확인한다.
// 1) 요청에 명시한 머신
// 2) 호출부가 넘긴 우선 머신(그룹 지시에서 대상 문서의 기존 담당 대화가 있던 머신)
// 3) 요청한 AI 대화가 서브 머신에서 돌면 같은 서브 머신
//    (서브 머신 AI가 하위 카드 작업을 메인 머신의 새 대화로 넘기지 않게 한다)
// 4) 그 밖에는 편집자 기본 머신(machineId가 빈 값이면 호출부가 편집자 기본값을 쓴다)
export function chooseNewConversationMachine({ requestedMachineId = '', preferredMachineId = '', requesterMachineId = '', mainMachineId = '' } = {}) {
  const requested = String(requestedMachineId ?? '').trim()
  // 명시한 값은 형식 검증을 호출부의 머신 확인에 맡기기 위해 그대로 넘긴다.
  if (requested) return { machineId: requested, machineSource: 'requested' }
  const preferred = normalizeMachineId(preferredMachineId)
  if (preferred) return { machineId: preferred, machineSource: 'previous-primary' }
  const requester = normalizeMachineId(requesterMachineId)
  if (requester && requester !== normalizeMachineId(mainMachineId)) return { machineId: requester, machineSource: 'requester-machine' }
  return { machineId: '', machineSource: 'editor-default' }
}
