import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'

const host = '127.0.0.1'
const maxAttempts = 5
const operatingPorts = new Set([4175, 4176])
const portErrorCodes = new Set(['EADDRINUSE', 'EACCES'])

export async function listenOnTestPort(server) {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    server.listen(0, host)
    try {
      await once(server, 'listening')
    } catch (error) {
      if (!portErrorCodes.has(error.code) || attempt === maxAttempts - 1) throw error
      continue
    }

    const { port } = server.address()
    if (!operatingPorts.has(port)) return port
    await closeListener(server)
  }
  throw new Error('시험 전용 TCP 포트를 배정하지 못했습니다.')
}

async function closeListener(server) {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve())
  })
}

async function availableTestPort() {
  const probe = createServer()
  const port = await listenOnTestPort(probe)
  await closeListener(probe)
  return port
}

async function waitForListen(server, port, timeoutMs, diagnostics) {
  const address = `[Mind & Progress API] http://${host}:${port}\n`
  let stdout = ''
  let cleanup
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`시험 API가 ${port} 포트에서 제한 시간 안에 시작되지 않았습니다.\n${diagnostics()}`))
    }, timeoutMs)
    const onStdout = (chunk) => {
      stdout += chunk
      if (stdout.includes(address)) resolve()
    }
    const onClose = (code, signal) => {
      const stderr = diagnostics()
      const conflict = stderr.match(new RegExp(`Error: listen (EADDRINUSE|EACCES):[^\\r\\n]*:${port}(?:\\r?\\n|$)`))
      const error = new Error(`시험 API 기동 실패 (포트 ${port}, 종료 ${code ?? signal})\n${stderr}`)
      error.code = conflict?.[1]
      reject(error)
    }

    server.stdout.on('data', onStdout)
    server.once('error', reject)
    server.once('close', onClose)
    cleanup = () => {
      clearTimeout(timer)
      server.stdout.off('data', onStdout)
      server.stdout.resume()
      server.off('error', reject)
      server.off('close', onClose)
    }
  }).finally(() => cleanup())
}

export async function startTestApi(optionsForPort, { port, timeoutMs = 15_000 } = {}) {
  const deadline = performance.now() + timeoutMs
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    port ??= await availableTestPort()
    if (operatingPorts.has(port)) throw new Error(`운영 포트 ${port}는 시험에 사용할 수 없습니다.`)

    const baseUrl = `http://${host}:${port}`
    const options = optionsForPort(port)
    const server = spawn(process.execPath, ['server/index.mjs'], {
      ...options,
      env: {
        ...options.env,
        MNP_API_HOST: host,
        MNP_API_PORT: String(port),
        MNP_WEB_PORT: String(port),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const closed = new Promise((resolve) => server.once('close', resolve))
    let stderr = ''
    server.stderr.setEncoding('utf8')
    server.stderr.on('data', (chunk) => { stderr += chunk })
    const diagnostics = () => stderr

    try {
      await waitForListen(server, port, Math.max(1, deadline - performance.now()), diagnostics)
      return { server, port, baseUrl, diagnostics }
    } catch (error) {
      if (server.exitCode === null && server.signalCode === null) server.kill()
      await closed
      if (!portErrorCodes.has(error.code) || attempt === maxAttempts - 1 || performance.now() >= deadline) throw error
      port = undefined
    }
  }
}