import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'

// 실제 사용자 데이터·AionUi·브라우저 프로필 없이 팝업과 제품 테마를 함께 검증한다.
const fixture = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import '/src/index.css';
import { AiConversationPickerDialog } from '/src/components/AiConversationPickerDialog.tsx';
import '/src/dark.css';
import { applyUiTheme } from '/src/theme.ts';
window.setTheme = theme => applyUiTheme(theme);
window.setTheme('light');
const originalFetch = window.fetch.bind(window);
const conversations = ['running','waiting-confirmation','idle','unknown','unavailable','locked'].map((state,index)=>({
  conversationId:'conversation-'+index,name:'작업공간 설정 검토 · '+(index+1),
  homeMachineLabel:'개발 PC',homeMachineRole:'main',accessible:state!=='locked',machineOnline:true,
  available:state!=='unavailable',linkMissing:state==='unavailable',
  archived:state==='unknown',archivedAt:state==='unknown'?'2026-11-30T03:00:00Z':null,
  runtime:{state:state==='locked'?'idle':state},agent:{label:'Codex'},model:{label:'테스트 모델'},
  mode:{label:'작업공간 쓰기'},thoughtLevel:{label:'높음'},
  requestPreview:'문서와 그룹의 작업공간 기준을 확인하고 승인한 범위에서 개선합니다.',
  workspace:'C:/Git/ExampleProject',skills:[{label:'개발 지침'}],mcpServers:[{label:'MindNProgress'},{label:'테스트 MCP'}],
  startedBy:{label:'테스트 편집자'},startedAt:'2026-09-13T01:30:00Z',
}));
window.audit={selected:null,started:0,closed:0};
window.deletion={calls:[],confirm:false,fail:false,pending:false,release:null};
window.primary={calls:[],fail:false,pending:false,release:null};
window.confirm=()=>window.deletion.confirm;
window.pickerFetch={requests:[],releaseDetails:null};
window.fetch = (url,init) => {
  if (!String(url).startsWith('/api/maps/')) return originalFetch(url,init);
  window.pickerFetch.requests.push(String(url));
  if (String(url).includes('?view=linked')) return Promise.resolve(new Response(JSON.stringify({
    latestConversationId:'conversation-0',
    conversations:conversations.map(item=>({...item,available:false,linkMissing:false,archived:undefined,archivedAt:undefined,liveStatusChecked:false})),
  })));
  return new Promise(resolve=>{window.pickerFetch.releaseDetails=()=>resolve(new Response(JSON.stringify({
    latestConversationId:'conversation-0',conversations,
  })))});
};
createRoot(document.getElementById('root')).render(React.createElement(AiConversationPickerDialog,{
  mapId:'test-map',cardId:'root',cardTitle:'문서 작업공간 개선',onClose:()=>window.audit.closed++,
  onSelect:c=>window.audit.selected=c.conversationId,onStartNew:()=>window.audit.started++,
  onSetPrimaryConversation:async(id,cardId,expected)=>{
    window.primary.calls.push({id,cardId,expected});
    if(window.primary.fail) throw Error('담당 저장 실패: 선택을 유지합니다.');
    if(window.primary.pending) await new Promise(resolve=>window.primary.release=resolve);
    return {primaryConversationId:id};
  },
  onDeleteConversation:async(id)=>{
    window.deletion.calls.push(id);
    if(window.deletion.fail) throw Error('보관 확인 실패: 연결을 유지합니다.');
    if(window.deletion.pending) await new Promise(resolve=>window.deletion.release=resolve);
    return {latestConversationId:'conversation-0'};
  },
}));
// 텍스트 자신의 배경뿐 아니라 투명한 부모를 통과한 실제 배경과 대비를 계산한다.
window.textContrast = () => {
  const rgba = value => value.match(/[\\d.]+/g).map(Number);
  const over = (front,back) => front.slice(0,3).map((v,i)=>v*(front[3]??1)+back[i]*(1-(front[3]??1)));
  const background = el => el ? over(rgba(getComputedStyle(el).backgroundColor),background(el.parentElement)) : [255,255,255];
  const luminance = rgb => rgb.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
  return [...document.querySelectorAll('.ai-conversation-picker *')].filter(el=>[...el.childNodes].some(n=>n.nodeType===Node.TEXT_NODE&&n.textContent.trim())).map(el=>{
    const style=getComputedStyle(el),bg=background(el),fg=over(rgba(style.color),bg),a=luminance(fg),b=luminance(bg);
    return {text:el.textContent.trim(),className:el.className,color:style.color,background:bg,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
  });
};
`

test('대화 선택 목록의 보조 정보는 다크모드·호버·비활성 상태에서도 읽을 수 있다', {
  skip: process.env.MNP_BROWSER_TEST !== '1', timeout: 90_000,
}, async (t) => {
  const { createServer } = await import('vite')
  const react = (await import('@vitejs/plugin-react')).default
  const directory = await mkdtemp(path.join(tmpdir(), 'mnp-picker-browser-'))
  const removeProfile = async () => {
    assert.equal(path.dirname(path.resolve(directory)), path.resolve(tmpdir()))
    assert.ok(path.basename(directory).startsWith('mnp-picker-browser-'))
    await rm(directory, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 })
  }
  const server = await createServer({ configFile: false, root: path.resolve(import.meta.dirname, '..'), logLevel: 'error',
    cacheDir: path.join(directory, 'vite-cache'),
    optimizeDeps: { entries: [], include: ['react', 'react-dom/client', 'react/jsx-dev-runtime'] },
    server: { host: '127.0.0.1', port: 0, hmr: false, watch: null }, plugins: [react(), {
      name: 'picker-fixture', resolveId: id => id === '/picker-fixture.js' ? '\0picker-fixture' : null,
      load: id => id === '\0picker-fixture' ? fixture : null,
      configureServer(vite) { vite.middlewares.use('/picker-check', async (_req, res) => {
        res.setHeader('Content-Type', 'text/html')
        res.end(await vite.transformIndexHtml('/picker-check', '<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script type="module" src="/picker-fixture.js"></script></body></html>'))
      }) },
    }],
  })
  let browser, socket, send
  const pending = new Map()
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms))
  const waitFor = async fn => {
    let lastError
    for (let i = 0; i < 100; i++) {
      try { const value = await fn(); if (value) return value } catch (error) { lastError = error }
      await delay(100)
    }
    throw lastError ?? Error('대화 선택 팝업 검증 대기 시간 초과')
  }
  try {
    await server.listen()
    browser = spawn(process.env.MNP_TEST_BROWSER_EXE ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', [
      '--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--disable-extensions', '--disable-background-networking',
      '--remote-debugging-port=0', `--user-data-dir=${directory}`, '--window-size=1000,1000', 'about:blank',
    ], { stdio: 'ignore', windowsHide: true })
    let spawnError
    browser.on('error', error => { spawnError = error })
    const port = await waitFor(async () => { if (spawnError) throw spawnError; return (await readFile(path.join(directory, 'DevToolsActivePort'), 'utf8')).split('\n')[0] })
    const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json()
    socket = new WebSocket(target.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })
    let sequence = 0
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data), item = pending.get(message.id)
      if (!item) return
      pending.delete(message.id); clearTimeout(item.timer)
      if (message.error) item.reject(Error(message.error.message)); else item.resolve(message.result)
    }
    send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++sequence, timer = setTimeout(() => { pending.delete(id); reject(Error(method)) }, 10000)
      pending.set(id, { resolve, reject, timer }); socket.send(JSON.stringify({ id, method, params }))
    })
    const evaluate = async expression => {
      const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true })
      if (result.exceptionDetails) throw Error(JSON.stringify(result.exceptionDetails))
      return result.result.value
    }
    await send('Page.navigate', { url: `http://127.0.0.1:${server.httpServer.address().port}/picker-check` })
    await waitFor(() => evaluate('document.querySelectorAll(".ai-conversation-choice").length===6'))
    assert.equal(await evaluate('document.querySelector(".ai-conversation-choice-status").textContent'), '상태 확인 중')
    assert.equal(await evaluate('document.querySelectorAll(".ai-conversation-choice-delete").length'), 0)
    await waitFor(() => evaluate('typeof window.pickerFetch.releaseDetails==="function"'))
    const checked = () => evaluate('[...document.querySelectorAll(".ai-conversation-primary-choice input")].flatMap((el,i)=>el.checked?[i]:[])')
    const touchPrimaryCorners = async index => {
      await evaluate(`document.querySelectorAll('.ai-conversation-primary-choice')[${index}].scrollIntoView({block:'nearest'})`)
      await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
      try {
        for (const [right, bottom] of [[false, false], [true, false], [false, true], [true, true]]) {
          const bounds = await evaluate(`(()=>{const r=document.querySelectorAll('.ai-conversation-primary-choice')[${index}].getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}})()`)
          assert.ok(bounds.width >= 76 && bounds.height >= 44, '담당 터치 영역은 가로 76px, 세로 44px 이상이다')
          const point = { x: bounds.x + (right ? bounds.width - 3 : 3), y: bounds.y + (bottom ? bounds.height - 3 : 3) }
          assert.equal(await evaluate(`document.elementFromPoint(${point.x},${point.y})?.closest('.ai-conversation-primary-choice')===document.querySelectorAll('.ai-conversation-primary-choice')[${index}]`), true, '영역 가장자리도 대화 열기 버튼과 분리한다')
          await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...point, radiusX: 1, radiusY: 1, force: 1, id: 1 }] })
          await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
          await waitFor(async () => (await checked())[0] === index)
          assert.equal(await evaluate('window.audit.selected'), null, '담당 영역의 모서리를 터치해도 대화를 열지 않는다')
        }
      } finally {
        await send('Emulation.setTouchEmulationEnabled', { enabled: false })
      }
    }
    assert.deepEqual(await checked(), [0], '기존 목록은 최신 대화 하나만 담당으로 체크한다')
    await touchPrimaryCorners(1)
    await waitFor(async () => (await checked())[0] === 1)
    assert.deepEqual(await evaluate('window.primary.calls'), [{id:'conversation-1',cardId:'root',expected:'conversation-0'}])
    assert.equal(await evaluate('window.audit.selected'), null, '담당 체크만 바꾸면 대화를 열지 않는다')
    await evaluate('window.pickerFetch.releaseDetails()')
    await waitFor(() => evaluate('document.querySelector(".ai-conversation-choice-status").textContent==="AI 작업 중"'))
    assert.deepEqual(await checked(), [1], '늦게 도착한 상세 조회가 담당 선택을 덮어쓰지 않는다')
    await evaluate('window.primary.fail=true;document.querySelectorAll(".ai-conversation-primary-choice input")[2].click()')
    await waitFor(() => evaluate('document.querySelector("[role=alert]")?.textContent.includes("담당 저장 실패")'))
    assert.deepEqual(await checked(), [1], '저장 실패 시 이전 선택 유지')
    await evaluate('window.primary.fail=false;window.primary.pending=true;document.querySelectorAll(".ai-conversation-primary-choice input")[2].click()')
    await waitFor(() => evaluate('typeof window.primary.release==="function"'))
    assert.equal(await evaluate('[...document.querySelectorAll(".ai-conversation-primary-choice input")].every(el=>el.disabled)'), true)
    await evaluate('window.primary.release();window.primary.pending=false')
    await waitFor(async () => (await checked())[0] === 2)
    await evaluate('document.querySelectorAll(".ai-conversation-primary-choice input")[0].click()')
    await waitFor(async () => (await checked())[0] === 0)
    assert.equal(await evaluate('window.pickerFetch.requests.length'), 2)
    assert.equal(await evaluate('window.pickerFetch.requests[0].endsWith("?view=linked")'), true)
    const typography = () => evaluate('[...document.querySelectorAll(".ai-conversation-choice:first-child *")].map(el=>getComputedStyle(el).fontSize)')
    const lightTypography = await typography()
    const lightColors = await evaluate('window.textContrast().map(item=>item.color)')
    const artifacts = await mkdtemp(path.join(tmpdir(), 'mnp-picker-screenshots-'))
    t.diagnostic(`화면 캡처: ${artifacts}`)
    const screenshot = async name => {
      const result = await send('Page.captureScreenshot', { format: 'png' })
      await writeFile(path.join(artifacts, name), Buffer.from(result.data, 'base64'))
    }
    await screenshot('light.png')
    const archivedScreenshot = async name => {
      await evaluate('document.querySelector("[data-conversation-id=\\"conversation-3\\"]").scrollIntoView({block:"center"})')
      await delay(120)
      await screenshot(name)
      await evaluate('document.querySelector(".ai-conversation-picker-content").scrollTop=0')
    }
    await archivedScreenshot('light-archived.png')
    await evaluate('window.setTheme("dark")')
    await delay(180)
    await archivedScreenshot('dark-archived.png')
    const assertContrast = async label => {
      const measurements = await evaluate('window.textContrast()')
      assert.ok(measurements.length > 80, '모델·옵션·요청·작업공간·스킬/MCP·날짜·모든 상태를 측정한다')
      assert.deepEqual(measurements.filter(item => item.ratio < 4.5), [], label)
      return Math.min(...measurements.map(item => item.ratio))
    }
    const minimum = await assertContrast('다크모드의 작은 글자는 실제 배경 대비 4.5:1 이상')
    assert.deepEqual(await typography(), lightTypography, '테마 변경으로 글자 크기를 변경하지 않는다')
    assert.equal(await evaluate('getComputedStyle(document.querySelector(".ai-conversation-choice-open:disabled")).opacity'), '1')
    await screenshot('dark.png')
    await evaluate('document.querySelector(".ai-conversation-picker-content").scrollTop=99999')
    await screenshot('dark-unavailable.png')
    await evaluate('document.querySelector(".ai-conversation-picker-content").scrollTop=0')
    // 실제 포인터로 카드 호버 배경이 적용된 상태도 검사한다.
    const point = await evaluate('(()=>{const r=document.querySelector(".ai-conversation-choice").getBoundingClientRect();return {x:r.x+20,y:r.y+20}})()')
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point })
    await delay(180)
    assert.equal(await evaluate('document.querySelector(".ai-conversation-choice").matches(":hover")'), true)
    const hoverMinimum = await assertContrast('호버 중에도 모든 보조 정보의 대비 유지')
    await screenshot('dark-hover.png')
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
    await delay(180)
    await assertContrast('좁은 화면에서도 보조 정보의 대비 유지')
    assert.equal(await evaluate('(()=>{const el=document.querySelector(".ai-conversation-picker"),r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&el.scrollWidth<=el.clientWidth})()'), true)
    await touchPrimaryCorners(0)
    await screenshot('dark-mobile.png')
    await evaluate('window.setTheme("light")')
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 })
    await delay(180)
    assert.deepEqual(await evaluate('window.textContrast().map(item=>item.color)'), lightColors, '라이트모드 색상 유지')
    await evaluate('document.querySelector(".ai-conversation-choice-open").click();document.querySelector(".ai-conversation-picker-actions .primary").click()')
    assert.deepEqual(await evaluate('window.audit'), { selected: 'conversation-0', started: 1, closed: 0 })
    assert.deepEqual(await evaluate('[...document.querySelectorAll(".ai-conversation-choice-delete")].map(el=>el.closest("[data-conversation-id]").dataset.conversationId)'),
      ['conversation-3', 'conversation-4'], 'Aion 보관함 대화와 없어진 대화 옆에 삭제 버튼을 둔다')
    assert.deepEqual(await evaluate('[...document.querySelectorAll(".ai-conversation-archive-badge")].map(el=>[el.closest("[data-conversation-id]").dataset.conversationId,el.textContent,el.title.includes("보관함으로 옮긴 대화")])'),
      [['conversation-3', '보관함', true]], '보관함으로 옮긴 대화에만 보관함 표시를 한다')
    assert.deepEqual(await evaluate('[...document.querySelectorAll(".ai-conversation-choice")].filter(el=>!el.querySelector(".ai-conversation-primary-choice")).map(el=>el.dataset.conversationId)'),
      ['conversation-3', 'conversation-4'], '보관함 대화와 없어진 대화에는 담당 체크박스를 두지 않는다')
    const openMenu = async () => {
      await evaluate('document.querySelectorAll(".ai-conversation-choice")[2].scrollIntoView({block:"center"})')
      await delay(100)
      const point = await evaluate('(()=>{const r=document.querySelectorAll(".ai-conversation-choice")[2].getBoundingClientRect();return {x:r.x+24,y:r.y+28}})()')
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'right', buttons: 2, clickCount: 1, ...point })
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'right', buttons: 0, clickCount: 1, ...point })
      await waitFor(() => evaluate('!!document.querySelector("[role=menuitem]")'))
    }
    await openMenu()
    assert.deepEqual(await evaluate('window.deletion.calls'), [], '우클릭만으로 삭제하지 않는다')
    assert.equal(await evaluate('window.audit.selected'), 'conversation-0', '우클릭으로 대화를 열지 않는다')
    assert.equal(await evaluate('(()=>{const r=document.querySelector("[role=menu]").getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight})()'), true)
    await screenshot('context-menu-mobile.png')
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' })
    await waitFor(() => evaluate('!document.querySelector("[role=menu]")'))
    assert.equal(await evaluate('window.audit.closed'), 0, 'Escape는 메뉴를 먼저 닫는다')
    await openMenu()
    await evaluate('document.querySelector("[role=menuitem]").click()')
    assert.deepEqual(await evaluate('window.deletion.calls'), [], '확인 취소 시 삭제 요청 없음')
    await evaluate('window.deletion.confirm=true;window.deletion.fail=true')
    await openMenu()
    await evaluate('document.querySelector("[role=menuitem]").click()')
    await waitFor(() => evaluate('document.querySelector("[role=alert]")?.textContent.includes("보관 확인 실패")'))
    assert.equal(await evaluate('document.querySelectorAll(".ai-conversation-choice").length'), 6, '실패한 항목을 유지한다')
    await evaluate('window.deletion.fail=false;window.deletion.pending=true')
    await openMenu()
    await evaluate('document.querySelector("[role=menuitem]").click()')
    await waitFor(() => evaluate('typeof window.deletion.release==="function"'))
    assert.equal(await evaluate('document.querySelectorAll(".ai-conversation-choice-open")[2].disabled'), true)
    await evaluate('window.deletion.release();window.deletion.pending=false')
    await waitFor(() => evaluate('document.querySelectorAll(".ai-conversation-choice").length===5'))
    await evaluate('window.confirmMessages=[];window.confirm=message=>{window.confirmMessages.push(message);return true}')
    await evaluate('document.querySelector("[data-conversation-id=\\"conversation-3\\"] .ai-conversation-choice-delete").click()')
    await waitFor(() => evaluate('document.querySelectorAll(".ai-conversation-choice").length===4'))
    assert.deepEqual(await evaluate('window.deletion.calls'), ['conversation-2', 'conversation-2', 'conversation-3'], '우클릭과 행 옆 버튼은 같은 삭제 경로를 사용한다')
    assert.match(await evaluate('window.confirmMessages[0]'), /Aion 보관함에 있습니다[\s\S]*보관함의 대화는 그대로 남습니다/, '보관함 대화는 연결 기록만 지운다고 알린다')
    t.diagnostic(`다크모드 최소 대비 ${minimum.toFixed(2)}:1, 호버 최소 대비 ${hoverMinimum.toFixed(2)}:1`)
  } finally {
    if (send && socket?.readyState === WebSocket.OPEN) await send('Browser.close').catch(() => {})
    for (const item of pending.values()) clearTimeout(item.timer)
    socket?.close()
    if (browser?.pid && browser.exitCode === null) { const exited = new Promise(resolve => browser.once('exit', resolve)); browser.kill(); await exited }
    await server.close()
    await removeProfile()
  }
})
