import assert from 'node:assert/strict'
import test from 'node:test'
import { chooseNewConversationMachine } from '../server/lib/newConversationMachine.mjs'

const main = 'main-pc'

test('새 대화 머신은 명시 > 기존 담당 머신 > 요청한 AI의 서브 머신 > 편집자 기본 순으로 고른다', () => {
  assert.deepEqual(chooseNewConversationMachine({ requestedMachineId: 'other', preferredMachineId: 'macbook', requesterMachineId: 'macbook', mainMachineId: main }),
    { machineId: 'other', machineSource: 'requested' })
  assert.deepEqual(chooseNewConversationMachine({ preferredMachineId: main, requesterMachineId: 'macbook', mainMachineId: main }),
    { machineId: main, machineSource: 'previous-primary' }, '그룹 지시는 기존 담당 대화의 머신을 먼저 쓴다')
  assert.deepEqual(chooseNewConversationMachine({ requesterMachineId: 'macbook', mainMachineId: main }),
    { machineId: 'macbook', machineSource: 'requester-machine' }, '서브 머신 AI의 요청은 같은 서브 머신에 만든다')
  assert.deepEqual(chooseNewConversationMachine({ requesterMachineId: main, mainMachineId: main }),
    { machineId: '', machineSource: 'editor-default' }, '메인 머신 AI의 요청은 기존처럼 편집자 기본 머신을 쓴다')
  assert.deepEqual(chooseNewConversationMachine({ mainMachineId: main }), { machineId: '', machineSource: 'editor-default' })
})

test('빈 값·공백·형식이 틀린 머신 ID는 우선 머신으로 보지 않는다', () => {
  assert.deepEqual(chooseNewConversationMachine({ requestedMachineId: '   ', requesterMachineId: 'macbook', mainMachineId: main }),
    { machineId: 'macbook', machineSource: 'requester-machine' })
  assert.deepEqual(chooseNewConversationMachine({ preferredMachineId: 'Not Valid!', requesterMachineId: 'MacBook', mainMachineId: main }),
    { machineId: 'macbook', machineSource: 'requester-machine' }, '대소문자는 정규화해 같은 머신으로 본다')
  // 명시한 값은 형식 검증을 서버의 머신 확인에 맡긴다(잘못된 값이면 거기서 거부한다).
  assert.deepEqual(chooseNewConversationMachine({ requestedMachineId: 'Not Valid!', mainMachineId: main }),
    { machineId: 'Not Valid!', machineSource: 'requested' })
})
