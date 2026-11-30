/**
 * dsh-wakapi — Host half.
 *
 * A lean plugin: it (1) serves the Web dashboard panel data via one owner-authenticated
 * `/api` route (reads your self-hosted Wakapi), and (2) continuously reports local file
 * activity to Wakapi through the local `wakatime-cli`. The API key lives only in the DSH
 * credential store and is resolved on demand; it is never written to config, logs, or output.
 *
 * It intentionally exposes NO agent-callable tools.
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { credentialRef } from '@deepseek-ai/dsh-credentials'
import Schema from '@deepseek-ai/schemastery'

const PLUGIN_VERSION = '1.0.0'
const HOSTNAME = (() => { try { return os.hostname() } catch { return '' } })()
// WakaTime-style UA so Wakapi can identify the client on any write path.
function defaultUserAgent() {
  const plat = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'macos' : 'linux'
  let rel = ''
  try { rel = os.release() } catch {}
  return 'wakatime/v2.28.4 (' + plat + (rel ? '-' + rel : '') + '-' + process.arch + ') DeepSeek-Harness/' + PLUGIN_VERSION
}

export const name = 'dsh-wakapi'
export const inject = ['credentials', 'connection']

export const Config = Schema.object({
  baseUrl: Schema.string().default('http://localhost:3000').description('Wakapi 服务器根地址(不含 /api),例如 http://192.168.1.4:3000'),
  apiKeyRef: Schema.string().default('WAKAPI_API_KEY').description('存放 Wakapi API Key 的 credential 引用名'),
  timeoutMs: Schema.number().default(15000).description('单次 HTTP 请求超时(毫秒)'),
  enablePanel: Schema.boolean().default(true).description('是否注册 Web 仪表盘面板与其数据路由'),
  autoStart: Schema.boolean().default(true).description('DSH 启动时若已持久化监听目录则自动恢复持续统计'),
  trackingPaths: Schema.string().default('').description('持续统计监听目录:多个绝对路径用分号或换行分隔'),
  wakatimeCliPath: Schema.string().default('').description('wakatime-cli 可执行文件路径;留空则自动探测 ~/.wakatime 或 PATH'),
  heartbeatRateLimitSeconds: Schema.number().default(120).description('心跳同步到 API 的最小间隔(秒),其余缓存到 CLI 离线库'),
})

// ---------------------------------------------------------------- utilities

const trimSlash = (s) => String(s || '').replace(/\/+$/, '')
const asJson = (v) => JSON.stringify(v, null, 2)

export function apply(ctx, config) {
  const apiRoot = () => trimSlash(config.baseUrl) + '/api'
  const ref = () => credentialRef(config.apiKeyRef)

  async function getKey() {
    const hit = await ctx.credentials.resolve(ref())
    if (!hit || !hit.value) {
      throw new Error(
        'Wakapi API Key 未配置:请在 DSH credential store 配置「' + config.apiKeyRef + '」',
      )
    }
    return hit.value
  }

  async function request(path, opts = {}) {
    const { method = 'GET', query, body, signal } = opts
    const key = await getKey()
    let url = apiRoot() + (path.startsWith('/') ? path : '/' + path)
    if (query) {
      const qs = new URLSearchParams()
      for (const [k, v] of Object.entries(query)) {
        if (v === undefined || v === null || v === '') continue
        if (Array.isArray(v)) { for (const x of v) qs.append(k, String(x)) }
        else qs.append(k, String(v))
      }
      const s = qs.toString()
      if (s) url += '?' + s
    }
    const headers = {
      authorization: 'Basic ' + Buffer.from(key, 'utf8').toString('base64'),
      accept: '*/*',
      'user-agent': defaultUserAgent(),
      'x-machine-name': HOSTNAME,
    }
    const init = { method, headers }
    if (body !== undefined) {
      headers['content-type'] = 'application/json'
      init.body = typeof body === 'string' ? body : JSON.stringify(body)
    }
    const timeout = AbortSignal.timeout(config.timeoutMs)
    init.signal = signal ? AbortSignal.any([signal, timeout]) : timeout
    const res = await fetch(url, init)
    const ct = res.headers.get('content-type') || ''
    const text = await res.text()
    let data
    if (ct.includes('application/json')) {
      try { data = JSON.parse(text) } catch { data = text }
    } else {
      data = text
    }
    if (!res.ok) {
      const snippet = (typeof data === 'string' ? data : asJson(data)).slice(0, 400)
      throw new Error('Wakapi ' + method + ' ' + path + ' -> HTTP ' + res.status + (snippet ? ': ' + snippet : ''))
    }
    return { status: res.status, contentType: ct, data }
  }

  // -------------------------------------- continuous tracking (wakatime-cli)
  // A file watcher feeds heartbeats to the local wakatime-cli, which detects
  // language/project, buffers to its offline db, and rate-limits API sync.
  const TRACKING_STATE = path.join(os.homedir(), '.dsh', 'dsh-wakapi', 'tracking.json')
  const CODE_EXT = new Set(('js,jsx,mjs,cjs,ts,tsx,py,pyw,go,rs,java,kt,kts,scala,cs,c,cpp,cc,h,hpp,m,mm,rb,php,swift,dart,lua,r,pl,pm,sh,bash,zsh,ps1,psm1,bat,cmd,sql,html,htm,css,scss,sass,less,styl,vue,svelte,astro,json,jsonc,yaml,yml,toml,ini,cfg,conf,xml,gradle,md,mdx,tex,proto,graphql,gql,ex,exs,erl,hrl,clj,cljs,hs,elm,vim,zig,nim,jl,mk,cmake,tf,hcl').split(','))
  const EXCLUDE_SEG = new Set(['.git', 'node_modules', 'dist', 'build', 'out', '.next', '.nuxt', 'target', 'coverage', 'vendor', '__pycache__', '.venv', 'venv', '.idea', '.gradle', '.cache', '.turbo', '.svelte-kit', '.angular'])
  const DEBOUNCE_MS = 8000
  const MIN_SPAWN_INTERVAL_MS = 5000 // at most one wakatime-cli spawn per 5s
  const MAX_QUEUE = 200

  const tracking = {
    watchers: [], enabled: false, paths: [],
    queue: [], active: 0, sent: 0,
    lastSentAt: null, lastError: null, lastEventAt: null,
    timers: new Map(), lastKey: '', lastSpawnAtMs: 0,
  }

  function maskSecrets(s) {
    let out = String(s == null ? '' : s)
    if (tracking.lastKey) out = out.split(tracking.lastKey).join('***')
    return out
  }

  function loadTrackingState() {
    try { return JSON.parse(fs.readFileSync(TRACKING_STATE, 'utf8')) } catch { return null }
  }
  function saveTrackingState(enabled, paths) {
    try {
      fs.mkdirSync(path.dirname(TRACKING_STATE), { recursive: true })
      fs.writeFileSync(TRACKING_STATE, JSON.stringify({ enabled: !!enabled, paths: paths || [] }, null, 2), 'utf8')
    } catch (e) { tracking.lastError = '保存状态失败: ' + maskSecrets(e.message) }
  }

  function detectCli() {
    const candidates = []
    if (config.wakatimeCliPath) candidates.push(config.wakatimeCliPath)
    const home = os.homedir()
    candidates.push(path.join(home, '.wakatime', 'wakatime-cli.exe'))
    candidates.push(path.join(home, '.wakatime', 'wakatime-cli-windows-amd64.exe'))
    candidates.push(path.join(home, '.wakatime', 'wakatime-cli'))
    try {
      const envPath = process.env.PATH || process.env.Path || ''
      for (const dir of envPath.split(path.delimiter)) {
        if (!dir) continue
        candidates.push(path.join(dir, 'wakatime-cli.exe'))
        candidates.push(path.join(dir, 'wakatime-cli'))
      }
    } catch {}
    for (const c of candidates) { try { if (c && fs.existsSync(c)) return c } catch {} }
    return null
  }

  function parsePathsInput(v) {
    if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean)
    if (typeof v === 'string') return v.split(/[\n;]/).map((x) => x.trim()).filter(Boolean)
    return []
  }

  function isTrackable(abs) {
    const base = path.basename(abs)
    if (!base || base.startsWith('.')) return false
    const lower = base.toLowerCase()
    const ext = path.extname(base).slice(1).toLowerCase()
    if (!CODE_EXT.has(ext) && lower !== 'dockerfile' && lower !== 'makefile') return false
    for (const s of abs.split(/[\\/]/)) if (EXCLUDE_SEG.has(s.toLowerCase())) return false
    return true
  }

  let pumpTimer = null
  function enqueueHeartbeat(entity, write) {
    // Coalesce: don't stack duplicates of the same file.
    if (!tracking.queue.some((j) => j.entity === entity)) {
      tracking.queue.push({ entity, write: !!write })
      if (tracking.queue.length > MAX_QUEUE) tracking.queue.splice(0, tracking.queue.length - MAX_QUEUE)
    }
    pumpQueue()
  }

  async function pumpQueue() {
    if (tracking.active >= 1) return
    // Throttle CLI spawns: never more than one per MIN_SPAWN_INTERVAL_MS (CLI itself rate-limits API at 120s and buffers offline).
    const wait = (tracking.lastSpawnAtMs || 0) + MIN_SPAWN_INTERVAL_MS - Date.now()
    if (wait > 0) {
      if (!pumpTimer) pumpTimer = setTimeout(() => { pumpTimer = null; pumpQueue() }, wait)
      return
    }
    const job = tracking.queue.shift()
    if (!job) return
    tracking.active++
    tracking.lastSpawnAtMs = Date.now()
    try {
      await sendViaCli(job.entity, job.write, config.heartbeatRateLimitSeconds ?? 120)
      tracking.sent++
      tracking.lastSentAt = new Date().toISOString()
      tracking.lastError = null
    } catch (e) {
      tracking.lastError = maskSecrets(e && e.message ? e.message : e)
    } finally {
      tracking.active--
      if (tracking.queue.length) pumpQueue()
    }
  }

  async function sendViaCli(entity, write, rateLimit) {
    const cli = detectCli()
    if (!cli) throw new Error('未找到 wakatime-cli(可配置 wakatimeCliPath,或放到 ~/.wakatime/wakatime-cli.exe)')
    const key = await getKey()
    tracking.lastKey = key
    const apiUrl = trimSlash(config.baseUrl) + '/api/v1/'
    const args = [
      '--entity', entity,
      '--time', (Date.now() / 1000).toFixed(6),
      '--plugin', 'DeepSeek-Harness/' + PLUGIN_VERSION,
      '--category', 'coding',
      '--api-url', apiUrl,
      '--key', key,
      '--heartbeat-rate-limit-seconds', String(rateLimit),
      '--sync-offline-activity', '1000',
      '--sync-ai-disabled',
      '--timeout', '30',
    ]
    if (write) args.push('--write')
    const r = await runCli(cli, args)
    if (r.code !== 0) {
      throw new Error('wakatime-cli 退出码 ' + r.code + (r.stderr ? ': ' + maskSecrets(r.stderr).slice(0, 300) : ''))
    }
    return { cli, code: r.code, stdout: maskSecrets(r.stdout).slice(0, 300) }
  }

  function runCli(cli, args) {
    return new Promise((resolve, reject) => {
      let stdout = '', stderr = ''
      let child
      try { child = spawn(cli, args, { windowsHide: true }) } catch (e) { reject(e); return }
      const timer = setTimeout(() => { try { child.kill() } catch {} }, 60000)
      if (child.stdout) child.stdout.on('data', (d) => { if (stdout.length < 8000) stdout += d.toString() })
      if (child.stderr) child.stderr.on('data', (d) => { if (stderr.length < 8000) stderr += d.toString() })
      child.on('error', (e) => { clearTimeout(timer); reject(e) })
      child.on('close', (code) => { clearTimeout(timer); resolve({ code, stdout, stderr }) })
    })
  }

  function onWatchEvent(root, filename, eventType) {
    if (!filename) return
    let abs
    try { abs = path.isAbsolute(String(filename)) ? String(filename) : path.resolve(root, String(filename)) } catch { return }
    if (!isTrackable(abs)) return
    tracking.lastEventAt = new Date().toISOString()
    const prev = tracking.timers.get(abs)
    if (prev) clearTimeout(prev)
    const timer = setTimeout(() => {
      tracking.timers.delete(abs)
      let write = eventType === 'change'
      try { const st = fs.statSync(abs); if (!st.isFile()) return; if (eventType === 'rename') write = true } catch { return }
      enqueueHeartbeat(abs, write)
    }, DEBOUNCE_MS)
    tracking.timers.set(abs, timer)
  }

  function stopWatchersInternal() {
    for (const w of tracking.watchers) { try { w.close() } catch {} }
    tracking.watchers = []
    for (const t of tracking.timers.values()) clearTimeout(t)
    tracking.timers.clear()
    if (pumpTimer) { clearTimeout(pumpTimer); pumpTimer = null }
    tracking.queue.length = 0
    tracking.enabled = false
  }

  function startWatchers(paths) {
    stopWatchersInternal()
    const started = []
    for (const root of paths) {
      try {
        if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) { tracking.lastError = '目录不存在: ' + root; continue }
        const w = fs.watch(root, { recursive: true }, (evt, fn) => onWatchEvent(root, fn, evt))
        w.on('error', (e) => { tracking.lastError = '监听错误(' + root + '): ' + maskSecrets(e.message) })
        tracking.watchers.push(w)
        started.push(root)
      } catch (e) {
        tracking.lastError = '无法监听 ' + root + ': ' + maskSecrets(e.message)
      }
    }
    tracking.enabled = true
    tracking.paths = started.slice()
    return started
  }

  function trackingStatus() {
    const cli = detectCli()
    return {
      enabled: tracking.enabled,
      running: tracking.watchers.length > 0,
      paths: tracking.paths,
      cliPath: cli,
      cliAvailable: !!cli,
      queued: tracking.queue.length,
      active: tracking.active,
      sent: tracking.sent,
      lastSentAt: tracking.lastSentAt,
      lastEventAt: tracking.lastEventAt,
      lastError: tracking.lastError,
      rateLimitSeconds: config.heartbeatRateLimitSeconds ?? 120,
    }
  }

  // -------------------------------------------------------- dashboard data

  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : Number(v) || 0)
  const topList = (arr) => (Array.isArray(arr) ? arr : [])
    .map((x) => ({ name: String(x.key ?? x.name ?? ''), seconds: num(x.total ?? x.total_seconds) }))
    .filter((x) => x.name)
    .sort((a, b) => b.seconds - a.seconds)
    .slice(0, 5)
  const monthKeys = () => {
    const now = new Date()
    const keys = []
    for (let i = 11; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1))
      keys.push(d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0'))
    }
    return keys
  }
  const zeroMonthly = () => monthKeys().map((m) => ({ month: m, seconds: 0 }))

  // Fast core: four lightweight calls (~120-140 ms each) -> ~150 ms total.
  let coreCache = { at: 0, data: null, inflight: null }
  const CORE_TTL_MS = 20000
  async function computeCore() {
    const [today, week, allTime, summary30] = await Promise.all([
      request('/compat/wakatime/v1/users/current/stats/today').catch(() => null),
      request('/compat/wakatime/v1/users/current/stats/week').catch(() => null),
      request('/compat/wakatime/v1/users/current/all_time_since_today').catch(() => null),
      request('/summary', { query: { interval: 'last_30_days' } }).catch(() => null),
    ])
    if (!today && !week && !allTime && !summary30) await getKey() // surface missing-key/network as an error
    return {
      today: { seconds: Math.round(num(today?.data?.data?.total_seconds)) },
      week: { seconds: Math.round(num(week?.data?.data?.total_seconds)) },
      allTime: { seconds: Math.round(num(allTime?.data?.data?.total_seconds)) },
      languages: topList(summary30?.data?.languages),
      projects: topList(summary30?.data?.projects),
    }
  }
  async function getCore() {
    const now = Date.now()
    if (coreCache.data && now - coreCache.at < CORE_TTL_MS) return coreCache.data
    if (coreCache.inflight) return coreCache.inflight
    const p = computeCore().then((d) => { coreCache.data = d; coreCache.at = Date.now(); return d }).finally(() => { coreCache.inflight = null })
    coreCache.inflight = p
    return p
  }

  // Monthly is heavy (~2.6 s server-side for 12 months of daily summaries).
  // Cache it for 10 minutes, compute in the background, never block the open.
  let monthlyCache = { at: 0, data: null, inflight: null }
  const MONTHLY_TTL_MS = 10 * 60 * 1000
  async function computeMonthly() {
    const r = await request('/compat/wakatime/v1/users/current/summaries', { query: { range: 'last_12_months' } })
    const map = new Map()
    const days = Array.isArray(r?.data?.data) ? r.data.data : []
    for (const day of days) {
      const dateStr = day?.range?.date || day?.range?.start || ''
      if (!dateStr) continue
      const k = String(dateStr).slice(0, 7)
      map.set(k, (map.get(k) || 0) + num(day?.grand_total?.total_seconds ?? day?.grand_total?.seconds))
    }
    return monthKeys().map((m) => ({ month: m, seconds: Math.round(map.get(m) || 0) }))
  }
  function ensureMonthly() {
    if (monthlyCache.data && Date.now() - monthlyCache.at < MONTHLY_TTL_MS) return
    if (monthlyCache.inflight) return
    monthlyCache.inflight = computeMonthly()
      .then((d) => { monthlyCache.data = d; monthlyCache.at = Date.now() })
      .catch(() => {})
      .finally(() => { monthlyCache.inflight = null })
  }
  const currentMonthly = () => monthlyCache.data || zeroMonthly()

  async function getDashboard() {
    const core = await getCore()
    ensureMonthly() // fire-and-forget; panel shows cached/zero until it is ready
    return { ok: true, serverUrl: trimSlash(config.baseUrl), generatedAt: new Date().toISOString(), ...core, monthly: currentMonthly(), tracking: trackingStatus() }
  }

  // Warm caches at startup so the first open is instant when Wakapi is reachable.
  void getCore().catch(() => {})
  ensureMonthly()

  // -------------------------------------------------------- dashboard route
  const connection = ctx.connection
  if (config.enablePanel && connection && typeof connection.fetch?.register === 'function') {
    ctx.effect(() => connection.fetch.register({
      path: '/api/wakapi/dashboard',
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: async () => {
        const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
        try {
          const data = await getDashboard()
          return new Response(JSON.stringify(data), { status: 200, headers })
        } catch (e) {
          const needKey = /未配置/.test(String(e?.message || ''))
          return new Response(JSON.stringify({ ok: false, needApiKey: needKey, error: String(e?.message || e) }), { status: 200, headers })
        }
      },
    }), 'wakapi: dashboard route')
  }

  // Restore / auto-start continuous tracking.
  const savedState = loadTrackingState()
  const initialEnabled = savedState && typeof savedState.enabled === 'boolean' ? savedState.enabled : !!config.autoStart
  const initialPaths = (savedState && Array.isArray(savedState.paths) && savedState.paths.length)
    ? savedState.paths
    : parsePathsInput(config.trackingPaths)
  tracking.paths = initialPaths.slice()
  ctx.effect(() => () => stopWatchersInternal(), 'wakapi: tracking cleanup')
  if (initialEnabled && initialPaths.length) {
    ctx.effect(() => { startWatchers(initialPaths); return () => stopWatchersInternal() }, 'wakapi: tracking watchers')
  }
}
