import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import { run } from 'node:test'
import { spec } from 'node:test/reporters'

const [concurrency, reportPath, ...files] = process.argv.slice(2)
const durations = new Map()
// CLI의 경로 패턴 탐색은 이름순으로 정렬한다. files로 넘기면 계산한 우선순위를 유지한다.
const stream = run({ files, concurrency: Number(concurrency) })
stream.on('test:summary', ({ file, duration_ms, success }) => {
  if (file) durations.set(path.basename(file), duration_ms)
  if (!success) process.exitCode = 1
})
stream.on('test:complete', ({ file, name, details }) => {
  // 파일이 시험 요약을 내기 전에 종료되면 부모 실행기가 기록한 시간을 쓴다.
  if (file && path.resolve(name) === file && !durations.has(path.basename(file))) {
    durations.set(path.basename(file), details.duration_ms)
  }
})
await pipeline(stream, new spec(), process.stdout, { end: false })
if (reportPath) {
  try {
    await writeFile(reportPath, JSON.stringify(Object.fromEntries(durations)))
  } catch (error) {
    console.warn(`[unit runner] 단계별 시험 시간 기록을 저장하지 못했습니다. ${error.message}`)
  }
}