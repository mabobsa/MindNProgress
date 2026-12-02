import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { writeFileSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import test from 'node:test'
import {
  DEFAULT_UNIT_TEST_CONCURRENCY,
  UNIT_TEST_CONCURRENCY_ENV,
  runUnitTests,
} from '../scripts/run-unit-tests.mjs'

const execFileAsync = promisify(execFile)
const projectDirectory = path.resolve(import.meta.dirname, '..')
const runnerPath = path.join(projectDirectory, 'scripts', 'run-unit-tests.mjs')

function entry(name, isFile = true) {
  return { name, isFile: () => isFile }
}

function exitingChild(exitCode) {
  const child = new EventEmitter()
  queueMicrotask(() => child.emit('close', exitCode))
  return child
}

async function fixtureDirectory(t) {
  const directory = await mkdtemp(path.join(tmpdir(), 'mnp-unit-runner-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  return directory
}

test('unit runner는 첫 실행에서 파일 이름순으로 시작하고 이후 측정된 시간이 긴 파일을 우선 실행한다', async (t) => {
  const rootDirectory = await fixtureDirectory(t)
  const calls = []
  const logs = []

  const options = {
    environment: {},
    output: { log: (message) => logs.push(message) },
    readDirectory: async (directory, options) => {
      assert.equal(directory, path.join(rootDirectory, 'tests'))
      assert.deepEqual(options, { withFileTypes: true })
      return [entry('zeta.test.mjs'), entry('notes.md'), entry('nested.test.mjs', false), entry('alpha.test.mjs'), entry('gamma.test.mjs')]
    },
    rootDirectory,
    spawnProcess: (command, args, options) => {
      calls.push({ command, args, options })
      const reportPath = args[2]
      writeFileSync(reportPath, JSON.stringify({ 'alpha.test.mjs': 2, 'zeta.test.mjs': 100 }))
      return exitingChild(0)
    },
  }

  assert.equal(await runUnitTests(options), 0)
  assert.deepEqual(JSON.parse(await readFile(path.join(rootDirectory, '.tmp', 'unit-test-durations.json'), 'utf8')), {
    'alpha.test.mjs': 2,
    'zeta.test.mjs': 100,
  })
  assert.equal(await runUnitTests(options), 0)

  for (const call of calls) {
    assert.equal(call.command, process.execPath)
    assert.deepEqual(call.options, { cwd: rootDirectory, stdio: 'inherit' })
    assert.equal(call.args[0], path.join(projectDirectory, 'scripts', 'run-unit-test-phase.mjs'))
    assert.equal(call.args[1], String(DEFAULT_UNIT_TEST_CONCURRENCY))
    assert.equal(path.basename(call.args[2]), 'phase-0.json')
  }
  assert.deepEqual(calls.map(({ args }) => args.slice(3).map((file) => path.relative(rootDirectory, file))), [
    ['alpha.test.mjs', 'gamma.test.mjs', 'zeta.test.mjs'].map((name) => path.join('tests', name)),
    ['zeta.test.mjs', 'alpha.test.mjs', 'gamma.test.mjs'].map((name) => path.join('tests', name)),
  ])
  assert.deepEqual(logs, Array(2).fill(`[unit runner] files=3, concurrency=${DEFAULT_UNIT_TEST_CONCURRENCY}`))
})

test('unit runner는 명시적 동시성 override와 자식 종료 코드를 보존한다', async (t) => {
  let receivedArgs
  const exitCode = await runUnitTests({
    environment: { [UNIT_TEST_CONCURRENCY_ENV]: '2' },
    output: { log: () => {} },
    readDirectory: async () => [entry('only.test.mjs')],
    rootDirectory: await fixtureDirectory(t),
    spawnProcess: (_command, args) => {
      receivedArgs = args
      return exitingChild(7)
    },
  })

  assert.equal(receivedArgs[1], '2')
  assert.equal(exitCode, 7)
})

test('동시 저장 계약을 먼저 실행하고 런타임·나머지 저장 시험은 병렬 단계 뒤에 격리하며 실패를 보존한다', async (t) => {
  const names = [
    'runtime-task-host.test.mjs',
    'storage-remote-outcome-api.test.mjs',
    'beta.test.mjs',
    'runtime-supervisor.test.mjs',
    'alpha.test.mjs',
    'content-preconditions-api.test.mjs',
    'runtime-entrypoints.test.mjs',
    'storage-integration-external-api.test.mjs',
    'runtime-force-recovery.test.mjs',
  ]
  const calls = []
  const exitCode = await runUnitTests({
    environment: {},
    output: { log: () => {} },
    readDirectory: async () => names.map((name) => entry(name)),
    rootDirectory: await fixtureDirectory(t),
    spawnProcess: (_command, args) => {
      calls.push(args)
      return exitingChild(calls.length === 1 ? 7 : 0)
    },
  })

  assert.equal(exitCode, 7)
  assert.deepEqual(calls.map((args) => [args[1], ...args.slice(3).map((file) => path.basename(file))]), [
    ['1', 'content-preconditions-api.test.mjs'],
    [String(DEFAULT_UNIT_TEST_CONCURRENCY), 'alpha.test.mjs', 'beta.test.mjs'],
    ['1', 'runtime-entrypoints.test.mjs'],
    ['1', 'runtime-force-recovery.test.mjs'],
    ['1', 'runtime-supervisor.test.mjs'],
    ['1', 'runtime-task-host.test.mjs'],
    ['1', 'storage-integration-external-api.test.mjs'],
    ['1', 'storage-remote-outcome-api.test.mjs'],
  ])
})

test('unit runner는 잘못된 동시성 값을 테스트 실행 전에 거부한다', async () => {
  const invalidOverrides = [
    { value: '', message: /1 이상의 정수/ },
    { value: '0', message: /1 이상의 정수/ },
    { value: '-1', message: /1 이상의 정수/ },
    { value: '1.5', message: /1 이상의 정수/ },
    { value: 'four', message: /1 이상의 정수/ },
    { value: ' 4 ', message: /1 이상의 정수/ },
    { value: '9007199254740992', message: /안전한 정수 범위/ },
  ]

  for (const { value, message } of invalidOverrides) {
    let readAttempted = false
    let spawnAttempted = false
    await assert.rejects(
      runUnitTests({
        environment: { [UNIT_TEST_CONCURRENCY_ENV]: value },
        output: { log: () => {} },
        readDirectory: async () => {
          readAttempted = true
          return [entry('only.test.mjs')]
        },
        spawnProcess: () => {
          spawnAttempted = true
          return exitingChild(0)
        },
      }),
      message,
    )
    assert.equal(readAttempted, false)
    assert.equal(spawnAttempted, false)
  }
})

test('unit runner CLI는 잘못된 override를 명확한 오류와 실패 코드로 반환한다', async () => {
  const invalidOverrides = [
    { value: 'invalid', message: /1 이상의 정수/ },
    { value: '9007199254740992', message: /안전한 정수 범위/ },
  ]

  for (const { value, message } of invalidOverrides) {
    await assert.rejects(
      execFileAsync(process.execPath, [runnerPath], {
        cwd: projectDirectory,
        env: { ...process.env, [UNIT_TEST_CONCURRENCY_ENV]: value },
        windowsHide: true,
      }),
      (error) => {
        assert.equal(error.code, 1)
        assert.match(error.stderr, message)
        assert.match(error.stderr, new RegExp(value))
        return true
      },
    )
  }
})
