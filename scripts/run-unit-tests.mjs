import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const projectDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const scriptPath = fileURLToPath(import.meta.url)
const phasePath = fileURLToPath(new URL('./run-unit-test-phase.mjs', import.meta.url))

export const UNIT_TEST_CONCURRENCY_ENV = 'MNP_UNIT_TEST_CONCURRENCY'
export const DEFAULT_UNIT_TEST_CONCURRENCY = 4
const contentPreconditionsTestName = 'content-preconditions-api.test.mjs'
const isolatedTestNames = new Set([
  // 잠금 대기와 응답 기한을 검증하는 저장 시험을 다른 파일과 겹치지 않게 실행한다.
  contentPreconditionsTestName,
  'storage-integration-external-api.test.mjs',
  'storage-remote-outcome-api.test.mjs',
  'runtime-entrypoints.test.mjs',
  'runtime-force-recovery.test.mjs',
  'runtime-supervisor.test.mjs',
  'runtime-task-host.test.mjs',
])

export function resolveUnitTestConcurrency(environment = process.env) {
  const rawValue = environment[UNIT_TEST_CONCURRENCY_ENV]
  if (rawValue === undefined) return DEFAULT_UNIT_TEST_CONCURRENCY
  if (!/^[1-9]\d*$/.test(rawValue)) {
    throw new Error(`${UNIT_TEST_CONCURRENCY_ENV}는 1 이상의 정수여야 합니다. 입력값: ${JSON.stringify(rawValue)}`)
  }

  const concurrency = Number(rawValue)
  if (!Number.isSafeInteger(concurrency)) {
    throw new Error(`${UNIT_TEST_CONCURRENCY_ENV}는 안전한 정수 범위여야 합니다. 입력값: ${JSON.stringify(rawValue)}`)
  }
  return concurrency
}

async function readDurations(file) {
  try {
    const data = JSON.parse(await readFile(file, 'utf8'))
    return new Map(Object.entries(data).filter(([, duration]) => Number.isFinite(duration) && duration >= 0))
  } catch {
    return new Map()
  }
}

export async function runUnitTests({
  environment = process.env,
  nodeExecutable = process.execPath,
  output = console,
  readDirectory = readdir,
  rootDirectory = projectDirectory,
  spawnProcess = spawn,
} = {}) {
  const concurrency = resolveUnitTestConcurrency(environment)
  const testsDirectory = path.join(rootDirectory, 'tests')
  const testNames = (await readDirectory(testsDirectory, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && entry.name.endsWith('.test.mjs'))
    .map((entry) => entry.name)
    .sort()

  if (testNames.length === 0) throw new Error('실행할 단위 테스트를 찾지 못했습니다.')

  const cacheDirectory = path.join(rootDirectory, '.tmp')
  const cachePath = path.join(cacheDirectory, 'unit-test-durations.json')
  const durations = await readDurations(cachePath)
  const parallelNames = testNames.filter((name) => !isolatedTestNames.has(name))
    .sort((a, b) => (durations.get(b) ?? -1) - (durations.get(a) ?? -1))
  const isolatedNames = testNames.filter((name) => isolatedTestNames.has(name))
  const phases = [
    // 시작 시점의 호스트 상태에서 동시 저장 계약을 먼저 검증한다.
    ...(isolatedNames.includes(contentPreconditionsTestName) ? [{ names: [contentPreconditionsTestName], concurrency: 1 }] : []),
    ...(parallelNames.length > 0 ? [{ names: parallelNames, concurrency }] : []),
    ...isolatedNames.filter((name) => name !== contentPreconditionsTestName).map((name) => ({ names: [name], concurrency: 1 })),
  ]
  output.log(`[unit runner] files=${testNames.length}, concurrency=${concurrency}${isolatedNames.length > 0 ? `, isolated=${isolatedNames.length}` : ''}`)

  let reportDirectory
  try {
    await mkdir(cacheDirectory, { recursive: true })
    reportDirectory = await mkdtemp(path.join(cacheDirectory, 'unit-test-report-'))
  } catch (error) {
    output.warn?.(`[unit runner] 시험 시간 기록을 준비하지 못했습니다. ${error.message}`)
  }

  let exitCode = 0
  let measuredFiles = 0
  try {
    for (const [index, phase] of phases.entries()) {
      if (isolatedNames.length > 0) output.log(`[unit runner] phase=${index + 1}/${phases.length}, files=${phase.names.length}, concurrency=${phase.concurrency}`)

      const reportPath = reportDirectory && path.join(reportDirectory, 'phase-' + index + '.json')
      const args = [phasePath, String(phase.concurrency), reportPath ?? '',
        ...phase.names.map((name) => path.join(testsDirectory, name))]

      const child = spawnProcess(nodeExecutable, args, { cwd: rootDirectory, stdio: 'inherit' })
      const phaseExitCode = await new Promise((resolve, reject) => {
        child.once('error', reject)
        child.once('close', (code) => resolve(code))
      })
      if (exitCode === 0 && phaseExitCode !== 0) exitCode = phaseExitCode ?? 1

      if (reportPath) {
        const measured = await readDurations(reportPath)
        for (const name of phase.names) {
          if (measured.has(name)) {
            durations.set(name, measured.get(name))
            measuredFiles++
          }
        }
      }
    }

    if (measuredFiles > 0) {
      try {
        const entries = testNames.filter((name) => durations.has(name)).map((name) => [name, durations.get(name)])
        const pendingPath = path.join(reportDirectory, 'durations.json')
        await writeFile(pendingPath, JSON.stringify(Object.fromEntries(entries), null, 2) + '\n')
        await rename(pendingPath, cachePath)
      } catch (error) {
        output.warn?.(`[unit runner] 시험 시간 기록을 저장하지 못했습니다. ${error.message}`)
      }
    }
  } finally {
    if (reportDirectory) {
      await rm(reportDirectory, { recursive: true, force: true }).catch((error) => {
        output.warn?.(`[unit runner] 임시 시험 시간 기록을 정리하지 못했습니다. ${error.message}`)
      })
    }
  }
  return exitCode
}

if (process.argv[1] && path.resolve(process.argv[1]) === scriptPath) {
  try {
    process.exitCode = await runUnitTests()
  } catch (error) {
    console.error(`[unit runner] ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  }
}
