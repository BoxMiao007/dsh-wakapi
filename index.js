/**
 * dsh-wakapi — Host half.
 *
 * Exposes the (self-hosted) Wakapi HTTP API as a set of `wakapi_*` tools, and
 * registers one owner-authenticated `/api` route that feeds the Web dashboard
 * panel. The API key lives only in the DSH credential store and is resolved on
 * every request; it is never written to configuration, logs, or tool output.
 */
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { credentialRef } from '@deepseek-ai/dsh-credentials'
import Schema from '@deepseek-ai/schemastery'

const PLUGIN_VERSION = '1.0.0'
const HOSTNAME = (() => { try { return os.hostname() } catch { return '' } })()
// WakaTime-style UA so Wakapi's ParseUserAgent can derive OS + editor; machine via X-Machine-Name.
function defaultUserAgent() {
  const plat = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'macos' : 'linux'
  let rel = ''
  try { rel = os.release() } catch {}
  return 'wakatime/v2.28.4 (' + plat + (rel ? '-' + rel : '') + '-' + process.arch + ') dsh-wakapi/' + PLUGIN_VERSION
}

export const name = 'dsh-wakapi'
export const inject = ['tools', 'credentials', 'connection']

export const Config = Schema.object({
  baseUrl: Schema.string().default('http://localhost:3000').description('Wakapi 服务器根地址(不含 /api),例如 http://192.168.1.4:3000'),
  apiKeyRef: Schema.string().default('WAKAPI_API_KEY').description('存放 Wakapi API Key 的 credential 引用名'),
  timeoutMs: Schema.number().default(15000).description('单次 HTTP 请求超时(毫秒)'),
  enablePanel: Schema.boolean().default(true).description('是否注册 Web 仪表盘面板与其数据路由'),
  autoStart: Schema.boolean().default(true).description('DSH 启动时若已持久化监听目录则自动恢复持续统计'),
  trackingPaths: Schema.string().default('').description('持续统计默认监听目录:多个绝对路径用分号或换行分隔'),
  wakatimeCliPath: Schema.string().default('').description('wakatime-cli 可执行文件路径;留空则自动探测 ~/.wakatime 或 PATH'),
  heartbeatRateLimitSeconds: Schema.number().default(120).description('心跳同步到 API 的最小间隔(秒),其余缓存到 CLI 离线库'),
  aiReportEnabled: Schema.boolean().default(true).description('是否上报 DSH 会话的「AI 编码」活动(文件改动/行数/token/模型)到 Wakapi'),
})

// ---------------------------------------------------------------- utilities

const trimSlash = (s) => String(s || '').replace(/\/+$/, '')
const asJson = (v) => JSON.stringify(v, null, 2)
const enc = (s) => encodeURIComponent(String(s))

// Full interval/range alias set understood by Wakapi (models/interval.go).
const INTERVALS = [
  'today', 'yesterday', 'day', '24_hours', 'last_24_hours', 'last_day',
  'week', 'last_week', 'month', 'last_month', 'year',
  '7_days', 'last_7_days', '14_days', 'last_14_days',
  '30_days', 'last_30_days', '6_months', 'last_6_months',
  '12_months', 'last_12_months', 'last_year', 'any', 'all_time',
]

export function apply(ctx, config) {
  const apiRoot = () => trimSlash(config.baseUrl) + '/api'
  const ref = () => credentialRef(config.apiKeyRef)

  async function getKey() {
    const hit = await ctx.credentials.resolve(ref())
    if (!hit || !hit.value) {
      throw new Error(
        'Wakapi API Key 未配置:请先调用 wakapi_set_api_key 写入 API Key(或配置 credential「' +
          config.apiKeyRef + '」)',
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

  const textResult = (r) => (typeof r.data === 'string' ? r.data : asJson(r.data))
  const userOrCurrent = (u) => (u && String(u).length ? String(u) : 'current')

  // Native badge/avatar/chart routes need a real user id, not "current".
  async function resolveUserId(u) {
    if (u && u !== 'current') return String(u)
    const r = await request('/compat/wakatime/v1/users/current')
    const id = r.data && r.data.data && r.data.data.id
    if (!id) throw new Error('无法解析当前用户 id')
    return String(id)
  }

  const summaryFilters = (a) => ({
    project: a.project, language: a.language, editor: a.editor,
    operating_system: a.operating_system, machine: a.machine, label: a.label,
    branch: a.branch, category: a.category,
  })

  const badgeSegments = (interval, filter) => {
    const segs = ['interval:' + (interval || 'last_30_days')]
    if (filter) segs.push(filter)
    return segs.join('/')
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
      '--plugin', 'dsh-wakapi/' + PLUGIN_VERSION,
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

  function startTracking(pathsInput) {
    let paths = parsePathsInput(pathsInput)
    if (!paths.length) paths = tracking.paths.slice()
    if (!paths.length) paths = parsePathsInput(config.trackingPaths)
    if (!paths.length) throw new Error('未指定监听目录:请传入 paths(绝对路径数组)或在配置 trackingPaths 中填写')
    const started = startWatchers(paths)
    if (!started.length) throw new Error('没有成功监听任何目录,请检查路径: ' + (tracking.lastError || ''))
    saveTrackingState(true, started)
    return trackingStatus()
  }

  function stopTracking() {
    stopWatchersInternal()
    saveTrackingState(false, tracking.paths)
    return trackingStatus()
  }

  // ------------------------------------------------ AI coding reporter (DSH sessions)
  // Modeled on WakaTime's claude-code/opencode integrations: fold each DSH turn's
  // file edits, added/deleted lines, tokens, prompt length and model, then POST
  // them as `ai coding` heartbeats directly to Wakapi (its heartbeat API accepts
  // the ai_* fields; wakatime-cli --extra-heartbeats does not carry them).
  const ai = {
    enabled: config.aiReportEnabled !== false,
    sessions: 0, turns: 0, lastReportAt: null, lastError: null,
    pending: [], flushing: false, states: new Map(), gitCache: new Map(),
  }
  const lastFileBySession = new Map() // session.id -> abs path of the most recent changed file
  const AI_STATE_FILE = path.join(os.homedir(), '.dsh', 'dsh-wakapi', 'ai-state.json')

  // Persist per-session turn buffers so reinstalling/reloading the Host plugin mid-turn
  // does not discard the turn (otherwise that turn would never report).
  function saveAiState() {
    try {
      fs.mkdirSync(path.dirname(AI_STATE_FILE), { recursive: true })
      const states = {}
      for (const [id, s] of ai.states) states[id] = s
      const lastFiles = {}
      for (const [id, v] of lastFileBySession) lastFiles[id] = v
      fs.writeFileSync(AI_STATE_FILE, JSON.stringify({ v: 1, states, lastFiles }))
    } catch {}
  }
  function loadAiState() {
    try {
      const obj = JSON.parse(fs.readFileSync(AI_STATE_FILE, 'utf8'))
      if (obj && obj.states) for (const [id, s] of Object.entries(obj.states)) ai.states.set(id, s)
      if (obj && obj.lastFiles) for (const [id, v] of Object.entries(obj.lastFiles)) lastFileBySession.set(id, v)
    } catch {}
  }
  loadAiState()
  const LANG_BY_EXT = { js: 'JavaScript', jsx: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript', ts: 'TypeScript', tsx: 'TypeScript', py: 'Python', go: 'Go', rs: 'Rust', java: 'Java', kt: 'Kotlin', kts: 'Kotlin', cs: 'C#', c: 'C', h: 'C', cpp: 'C++', cc: 'C++', hpp: 'C++', rb: 'Ruby', php: 'PHP', swift: 'Swift', dart: 'Dart', lua: 'Lua', sh: 'Bash', bash: 'Bash', zsh: 'Bash', ps1: 'PowerShell', sql: 'SQL', html: 'HTML', htm: 'HTML', css: 'CSS', scss: 'SCSS', sass: 'SCSS', less: 'Less', vue: 'Vue', svelte: 'Svelte', astro: 'Astro', json: 'JSON', jsonc: 'JSON', yaml: 'YAML', yml: 'YAML', toml: 'TOML', ini: 'INI', xml: 'XML', md: 'Markdown', mdx: 'Markdown', tex: 'TeX', proto: 'Protocol Buffer', graphql: 'GraphQL', gql: 'GraphQL' }
  const langOf = (p) => LANG_BY_EXT[path.extname(p || '').slice(1).toLowerCase()] || ''

  function gitInfo(cwd) {
    const now = Date.now()
    const hit = ai.gitCache.get(cwd)
    if (hit && now - hit.at < 60000) return hit
    let project = path.basename(path.resolve(cwd || '.'))
    let branch = ''
    try {
      const env = { ...process.env, GIT_CONFIG_COUNT: '0', GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0', LC_ALL: 'C' }
      const opts = { encoding: 'utf8', timeout: 3000, env, windowsHide: true }
      const top = spawnSync('git', ['-C', cwd, 'rev-parse', '--show-toplevel'], opts)
      if (top.status === 0 && top.stdout && top.stdout.trim()) project = path.basename(top.stdout.trim())
      const br = spawnSync('git', ['-C', cwd, 'symbolic-ref', '--short', '-q', 'HEAD'], opts)
      if (br.status === 0 && br.stdout && br.stdout.trim()) branch = br.stdout.trim()
    } catch {}
    const info = { at: now, project, branch }
    ai.gitCache.set(cwd, info)
    return info
  }

  async function deliverAi(heartbeats) {
    try {
      await request('/compat/wakatime/v1/users/current/heartbeats.bulk', { method: 'POST', body: heartbeats })
    } catch (e) {
      ai.pending.push(...heartbeats)
      throw e
    }
  }

  async function flushTurn(session, st, endTime) {
    if (!st || st.flushed) { if (st) { ai.states.delete(session.id); saveAiState() } return }
    st.flushed = true
    if (!ai.enabled) { ai.states.delete(session.id); saveAiState(); return }
    const wd = ctx.get('workingDirectory')
    const cwd = (session.header && session.header.cwd) || (wd && wd.get ? wd.get(session) : '') || process.cwd()
    let files = []
    const wc = ctx.get('workspaceChanges')
    if (wc && st.changesSeq !== undefined) {
      try {
        const s = wc.summary(session.id, st.changesSeq)
        if (s && Array.isArray(s.files)) files = s.files.map((f) => ({ path: String(f.path || ''), added: Number(f.added) || 0, deleted: Number(f.deleted) || 0 }))
      } catch {}
    }
    const timeSec = Math.round((endTime || Date.now()) / 1000)
    const startSec = Math.round((st.startTime || endTime || Date.now()) / 1000)
    const tokens = { ai_model: st.model || '', ai_session: String(session.id), ai_input_tokens: st.inputTokens | 0, ai_output_tokens: st.outputTokens | 0, ai_cached_input_tokens: (st.cacheRead | 0) + (st.cacheWrite | 0), ai_prompt_length: st.promptChars | 0 }
    const hbFor = (abs, time, lineChanges, isWrite) => {
      const fi = gitInfo(path.dirname(abs))
      return { type: 'file', category: 'ai coding', time, project: fi.project, branch: fi.branch, is_write: !!isWrite, entity: abs, language: langOf(abs) || 'Text', ai_line_changes: lineChanges }
    }
    const heartbeats = []
    if (files.length) {
      const list = []
      for (const f of files) { if (f.path) list.push({ abs: path.isAbsolute(f.path) ? f.path : path.join(cwd, f.path), added: f.added, deleted: f.deleted }) }
      if (list.length) {
        // Start anchor on the primary file so Wakapi credits the turn's wall-clock duration.
        if (timeSec > startSec) heartbeats.push(hbFor(list[0].abs, startSec, 0, false))
        let first = true
        for (const it of list) {
          const hb = hbFor(it.abs, timeSec, it.added - it.deleted, true)
          if (first) { Object.assign(hb, tokens); first = false }
          heartbeats.push(hb)
        }
        lastFileBySession.set(session.id, list[0].abs)
      }
    }
    if (!heartbeats.length) {
      // Pure chat turn (no file edits): attribute this turn's tokens to the most recent
      // real file the session touched. If the session has never changed a file, skip
      // entirely — do not invent a synthetic entity.
      const prev = lastFileBySession.get(session.id)
      if (prev) {
        if (timeSec > startSec) heartbeats.push(hbFor(prev, startSec, 0, false))
        const hb = hbFor(prev, timeSec, 0, true)
        Object.assign(hb, tokens)
        heartbeats.push(hb)
      }
    }
    try {
      if (heartbeats.length) {
        await deliverAi(heartbeats)
        ai.turns++
        ai.lastReportAt = new Date().toISOString()
        ai.lastError = null
      }
    } catch (e) { ai.lastError = maskSecrets(e && e.message ? e.message : e) }
    finally {
      ai.states.delete(session.id)
      saveAiState()
    }
  }

  function aiStatus() {
    return { enabled: ai.enabled, sessionsSeen: ai.sessions, turnsReported: ai.turns, lastReportAt: ai.lastReportAt, lastError: ai.lastError, pending: ai.pending.length }
  }

  // Feed: every live top-level session's committed events.
  ctx.effect(() => ctx.on('session/event', (session, event) => {
    try {
      if (!ai.enabled) return
      const h = session.header || {}
      if (h.origin === 'subagent' || (h.delegationDepth || 0) > 0) return
      if (event.type === 'turn/start') {
        ai.states.set(session.id, { turn: event.data.turn, promptChars: 0, inputTokens: 0, outputTokens: 0, cacheRead: 0, cacheWrite: 0, model: '', changesSeq: undefined, startTime: event.time, flushed: false })
        ai.sessions++
        saveAiState()
        return
      }
      const st = ai.states.get(session.id)
      if (!st) return
      if (event.type === 'user/message') {
        if (event.data && event.data.source && event.data.source.kind === 'user' && Array.isArray(event.data.content)) {
          for (const b of event.data.content) if (b && b.type === 'text' && typeof b.text === 'string') st.promptChars += [...b.text].length
        }
        saveAiState()
      } else if (event.type === 'assistant/message') {
        const u = event.data && event.data.usage
        if (u) { st.inputTokens += u.inputTokens || 0; st.outputTokens += u.outputTokens || 0; st.cacheRead += u.cacheReadTokens || 0; st.cacheWrite += u.cacheWriteTokens || 0 }
        const src = event.data && event.data.message && event.data.message.source
        if (src && src.provider) st.model = src.model ? (src.provider + '/' + src.model) : String(src.provider)
        saveAiState()
      } else if (event.type === 'workspace/changes') {
        st.changesSeq = event.seq
        saveAiState()
      } else if (event.type === 'turn/end') {
        void flushTurn(session, st, event.time)
      }
    } catch (e) { ai.lastError = maskSecrets(e && e.message ? e.message : e) }
  }), 'wakapi: ai session events')

  // Retry queued AI heartbeats when Wakapi was temporarily unreachable.
  ctx.effect(() => {
    const timer = setInterval(() => {
      if (!ai.pending.length || ai.flushing) return
      ai.flushing = true
      const batch = ai.pending.splice(0, ai.pending.length)
      request('/compat/wakatime/v1/users/current/heartbeats.bulk', { method: 'POST', body: batch })
        .catch((e) => { ai.pending.unshift(...batch); ai.lastError = maskSecrets(e && e.message ? e.message : e) })
        .finally(() => { ai.flushing = false })
    }, 60000)
    return () => clearInterval(timer)
  }, 'wakapi: ai retry')

  // ---------------------------------------------------------------- tool defs

  const defs = []

  defs.push({
    name: 'wakapi_health',
    description: 'Wakapi 健康检查(GET /api/health)。返回 app/db 状态;无需 API Key。',
    parameters: {},
    run: async () => textResult(await request('/health')),
  })

  defs.push({
    name: 'wakapi_summary',
    description:
      '获取当前鉴权用户的编码汇总(GET /api/summary),按 interval 或 from/to 统计,可按 project/language/editor/operating_system/machine/label/branch/category 过滤。返回 projects、languages、editors 等各分类的 {key,total(秒)}。',
    parameters: {
      interval: { type: 'string', enum: INTERVALS, description: '时间区间(与 from/to 二选一)' },
      from: { type: 'string', description: '起始日期,如 2024-01-01 或 RFC3339' },
      to: { type: 'string', description: '结束日期;与 from 搭配' },
      recompute: { type: 'boolean', description: '是否重算汇总' },
      project: { type: 'string' }, language: { type: 'string' }, editor: { type: 'string' },
      operating_system: { type: 'string' }, machine: { type: 'string' }, label: { type: 'string' },
      branch: { type: 'string' }, category: { type: 'string' },
    },
    run: async (a, exec) => {
      const query = { interval: a.interval, from: a.from, to: a.to, recompute: a.recompute, ...summaryFilters(a) }
      return textResult(await request('/summary', { query, signal: exec?.signal }))
    },
  })

  defs.push({
    name: 'wakapi_badge',
    description:
      '生成原生 SVG 徽章(GET /api/badge/{user}/...)。user 缺省为当前用户;interval 缺省 last_30_days;filter 形如 "language:go"、"project:foo"、"operating_system:windows"。返回 SVG 文本。',
    parameters: {
      user: { type: 'string', description: '用户 id,缺省当前用户' },
      interval: { type: 'string', enum: INTERVALS, description: '时间区间,缺省 last_30_days' },
      filter: { type: 'string', description: '实体过滤,如 language:go' },
      label: { type: 'string', description: '自定义徽章标签' },
      color: { type: 'string', description: '自定义颜色(十六进制或命名色)' },
    },
    run: async (a, exec) => {
      const id = await resolveUserId(a.user)
      const r = await request('/badge/' + enc(id) + '/' + badgeSegments(a.interval, a.filter), {
        query: { label: a.label, color: a.color }, signal: exec?.signal,
      })
      return textResult(r)
    },
  })

  defs.push({
    name: 'wakapi_shields_badge',
    description:
      'Shields.io 兼容徽章 JSON(GET /api/compat/shields/v1/{user}/...)。参数同 wakapi_badge;返回 {schemaVersion,label,message,color}。',
    parameters: {
      user: { type: 'string', description: '用户 id,缺省当前用户' },
      interval: { type: 'string', enum: INTERVALS, description: '时间区间,缺省 last_30_days' },
      filter: { type: 'string', description: '实体过滤,如 language:go' },
      label: { type: 'string' }, color: { type: 'string' },
    },
    run: async (a, exec) => {
      const id = await resolveUserId(a.user)
      const r = await request('/compat/shields/v1/' + enc(id) + '/' + badgeSegments(a.interval, a.filter), {
        query: { label: a.label, color: a.color }, signal: exec?.signal,
      })
      return textResult(r)
    },
  })

  defs.push({
    name: 'wakapi_activity_chart',
    description:
      '近 12 个月编码活动 SVG 图(GET /api/activity/chart/{user}.svg)。dark=true 深色、noattr=true 去除水印;返回 SVG 文本。',
    parameters: {
      user: { type: 'string', description: '用户 id,缺省当前用户' },
      dark: { type: 'boolean', description: '深色主题' },
      noattr: { type: 'boolean', description: '不显示来源水印' },
    },
    run: async (a, exec) => {
      const id = await resolveUserId(a.user)
      const r = await request('/activity/chart/' + enc(id) + '.svg', { query: { dark: a.dark, noattr: a.noattr }, signal: exec?.signal })
      return textResult(r)
    },
  })

  defs.push({
    name: 'wakapi_avatar',
    description: '生成头像 SVG(GET /api/avatar/{hash}.svg)。hash 为任意字符串种子;返回 SVG 文本。',
    parameters: { hash: { type: 'string', required: true, description: '头像种子字符串' } },
    run: async (a, exec) => textResult(await request('/avatar/' + enc(a.hash) + '.svg', { signal: exec?.signal })),
  })

  defs.push({
    name: 'wakapi_metrics',
    description: 'Prometheus 指标文本(GET /api/metrics)。需实例开启 security.expose_metrics;否则返回 404。',
    parameters: {},
    run: async (a, exec) => textResult(await request('/metrics', { signal: exec?.signal })),
  })

  defs.push({
    name: 'wakapi_user',
    description: 'WakaTime 兼容用户信息(GET /api/compat/wakatime/v1/users/{user})。user 缺省 current。',
    parameters: { user: { type: 'string', description: '用户 id 或 current,缺省 current' } },
    run: async (a, exec) => textResult(await request('/compat/wakatime/v1/users/' + enc(userOrCurrent(a.user)), { signal: exec?.signal })),
  })

  defs.push({
    name: 'wakapi_summaries',
    description:
      'WakaTime 兼容逐日汇总(GET /api/compat/wakatime/v1/users/{user}/summaries):range 或 start/end,可指定 timezone,可按实体过滤。返回每日明细、cumulative_total、daily_average。',
    parameters: {
      user: { type: 'string', description: '用户 id 或 current' },
      range: { type: 'string', enum: INTERVALS, description: '区间标识;与 start/end 二选一' },
      start: { type: 'string', description: '起始日期' },
      end: { type: 'string', description: '结束日期(含当日)' },
      timezone: { type: 'string', description: 'IANA 时区名,如 Asia/Shanghai' },
      project: { type: 'string' }, language: { type: 'string' }, editor: { type: 'string' },
      operating_system: { type: 'string' }, machine: { type: 'string' }, label: { type: 'string' },
      branch: { type: 'string' }, category: { type: 'string' },
    },
    run: async (a, exec) => {
      const query = { range: a.range, start: a.start, end: a.end, timezone: a.timezone, ...summaryFilters(a) }
      return textResult(await request('/compat/wakatime/v1/users/' + enc(userOrCurrent(a.user)) + '/summaries', { query, signal: exec?.signal }))
    },
  })

  defs.push({
    name: 'wakapi_stats',
    description:
      'WakaTime 兼容统计(GET /api/compat/wakatime/v1/users/{user}/stats/{range});range 缺省走 .../stats。返回 data.total_seconds、daily_average、各分类列表等。',
    parameters: {
      user: { type: 'string', description: '用户 id 或 current' },
      range: { type: 'string', enum: INTERVALS, description: '区间标识,缺省取服务端最大可见区间' },
      project: { type: 'string' }, language: { type: 'string' }, editor: { type: 'string' },
      operating_system: { type: 'string' }, machine: { type: 'string' }, label: { type: 'string' },
      branch: { type: 'string' }, category: { type: 'string' },
    },
    run: async (a, exec) => {
      const suffix = a.range ? '/' + enc(a.range) : ''
      return textResult(await request('/compat/wakatime/v1/users/' + enc(userOrCurrent(a.user)) + '/stats' + suffix, { query: summaryFilters(a), signal: exec?.signal }))
    },
  })

  defs.push({
    name: 'wakapi_projects',
    description: '项目列表(GET /api/compat/wakatime/v1/users/{user}/projects),q 可选前缀过滤。',
    parameters: {
      user: { type: 'string', description: '用户 id 或 current' },
      q: { type: 'string', description: '项目名前缀过滤' },
    },
    run: async (a, exec) => textResult(await request('/compat/wakatime/v1/users/' + enc(userOrCurrent(a.user)) + '/projects', { query: { q: a.q }, signal: exec?.signal })),
  })

  defs.push({
    name: 'wakapi_project',
    description: '单个项目详情(GET /api/compat/wakatime/v1/users/{user}/projects/{id});id 为项目名。',
    parameters: {
      user: { type: 'string', description: '用户 id 或 current' },
      id: { type: 'string', required: true, description: '项目名(精确)' },
    },
    run: async (a, exec) => textResult(await request('/compat/wakatime/v1/users/' + enc(userOrCurrent(a.user)) + '/projects/' + enc(a.id), { signal: exec?.signal })),
  })

  defs.push({
    name: 'wakapi_all_time',
    description: '全部时间累计(GET /api/compat/wakatime/v1/users/{user}/all_time_since_today),可实体过滤。',
    parameters: {
      user: { type: 'string', description: '用户 id 或 current' },
      project: { type: 'string' }, language: { type: 'string' }, editor: { type: 'string' },
      operating_system: { type: 'string' }, machine: { type: 'string' }, label: { type: 'string' },
      branch: { type: 'string' }, category: { type: 'string' },
    },
    run: async (a, exec) => textResult(await request('/compat/wakatime/v1/users/' + enc(userOrCurrent(a.user)) + '/all_time_since_today', { query: summaryFilters(a), signal: exec?.signal })),
  })

  defs.push({
    name: 'wakapi_heartbeats',
    description: '读取某日心跳(GET /api/compat/wakatime/v1/users/{user}/heartbeats);date 必填(如 2024-01-01)。',
    parameters: {
      user: { type: 'string', description: '用户 id 或 current' },
      date: { type: 'string', required: true, description: '日期,如 2024-01-01' },
    },
    run: async (a, exec) => textResult(await request('/compat/wakatime/v1/users/' + enc(userOrCurrent(a.user)) + '/heartbeats', { query: { date: a.date }, signal: exec?.signal })),
  })

  defs.push({
    name: 'wakapi_user_agents',
    description: '用户 User-Agent(编辑器/系统)列表(GET /api/compat/wakatime/v1/users/{user}/user_agents)。',
    parameters: { user: { type: 'string', description: '用户 id 或 current' } },
    run: async (a, exec) => textResult(await request('/compat/wakatime/v1/users/' + enc(userOrCurrent(a.user)) + '/user_agents', { signal: exec?.signal })),
  })

  defs.push({
    name: 'wakapi_statusbar',
    description: '状态栏摘要(GET /api/compat/wakatime/v1/users/{user}/statusbar/{range});range 缺省 today。',
    parameters: {
      user: { type: 'string', description: '用户 id 或 current' },
      range: { type: 'string', enum: INTERVALS, description: '区间标识,缺省 today' },
    },
    run: async (a, exec) => textResult(await request('/compat/wakatime/v1/users/' + enc(userOrCurrent(a.user)) + '/statusbar/' + enc(a.range || 'today'), { signal: exec?.signal })),
  })

  defs.push({
    name: 'wakapi_leaders',
    description: '排行榜(GET /api/compat/wakatime/v1/leaders),可选 language、page、page_size(默认 1/100)。',
    parameters: {
      language: { type: 'string', description: '按语言过滤(小写)' },
      page: { type: 'number', description: '页码,默认 1' },
      page_size: { type: 'number', description: '每页数量,默认 100' },
    },
    run: async (a, exec) => textResult(await request('/compat/wakatime/v1/leaders', { query: { language: a.language, page: a.page, page_size: a.page_size }, signal: exec?.signal })),
  })

  defs.push({
    name: 'wakapi_send_heartbeats',
    description:
      '写入心跳(POST /api/compat/wakatime/v1/users/{user}/heartbeats.bulk)。heartbeats 为单个对象或数组;每条至少含 entity 与 time(epoch 秒),可含 project/branch/language/is_write/type/category 等。user 缺省当前用户。返回 responses 数组。',
    parameters: {
      user: { type: 'string', description: '用户 id 或 current' },
      heartbeats: { type: 'json', required: true, description: '单个心跳对象或心跳数组' },
    },
    run: async (a, exec) => {
      const list = Array.isArray(a.heartbeats) ? a.heartbeats : [a.heartbeats]
      const enriched = list.map((hb) => {
        if (!hb || typeof hb !== 'object') return hb
        const language = hb.language || (hb.entity ? (langOf(hb.entity) || 'Text') : 'Text')
        return { ...hb, language }
      })
      const r = await request('/compat/wakatime/v1/users/' + enc(userOrCurrent(a.user)) + '/heartbeats.bulk', {
        method: 'POST', body: enriched, signal: exec?.signal,
      })
      return textResult(r)
    },
  })

  defs.push({
    name: 'wakapi_set_api_key',
    description: '将 Wakapi API Key 写入 DSH credential store(引用名见配置 apiKeyRef,默认 WAKAPI_API_KEY)。参数值不回显、不记录。',
    parameters: { apiKey: { type: 'string', required: true, description: 'Wakapi API Key(敏感,写入后不显示)' } },
    run: async (a) => {
      await ctx.credentials.set(ref(), a.apiKey)
      return '已保存 API Key(已脱敏)'
    },
  })

  defs.push({
    name: 'wakapi_credential_status',
    description: '查看当前 Wakapi API Key 的配置状态(configured/source/writable/masked),不返回密钥。',
    parameters: {},
    run: async () => asJson(await ctx.credentials.describe(ref())),
  })

  defs.push({
    name: 'wakapi_api_request',
    description:
      '兜底:对任意 Wakapi API 发起带鉴权请求。path 相对于 /api(如 "/summary"、"/compat/wakatime/v1/leaders"、"/captcha/ID.png")。用于本插件未单列封装的端点。',
    parameters: {
      method: { type: 'string', enum: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'], description: 'HTTP 方法,默认 GET' },
      path: { type: 'string', required: true, description: '相对 /api 的路径' },
      query: { type: 'object', additionalProperties: true, description: '查询参数对象' },
      body: { type: 'json', description: '请求体(GET/HEAD 忽略)' },
    },
    run: async (a, exec) => {
      const method = (a.method || 'GET').toUpperCase()
      const sendBody = method === 'GET' || method === 'HEAD' ? undefined : a.body
      return textResult(await request(a.path, { method, query: a.query, body: sendBody, signal: exec?.signal }))
    },
  })

  defs.push({
    name: 'wakapi_tracking_start',
    description:
      '开启持续统计:监听指定目录(绝对路径数组),文件改动时调用本机 wakatime-cli 发心跳(语言/项目识别、离线缓冲、限速同步由 CLI 负责)。paths 缺省用上次/配置目录;目录与开关状态会持久化,autoStart 时会话重启自动恢复。',
    parameters: { paths: { type: 'array', items: { type: 'string' }, description: '要监听的目录绝对路径数组(可选)' } },
    run: async (a) => asJson(startTracking(a.paths)),
  })

  defs.push({
    name: 'wakapi_tracking_stop',
    description: '停止持续统计(关闭文件监听;持久化为关闭,下次启动不再自动恢复)。',
    parameters: {},
    run: async () => asJson(stopTracking()),
  })

  defs.push({
    name: 'wakapi_tracking_status',
    description: '查看持续统计状态:是否运行、监听目录、wakatime-cli 路径、发送计数、最近事件/错误等。',
    parameters: {},
    run: async () => asJson(trackingStatus()),
  })

  defs.push({
    name: 'wakapi_tracking_send',
    description: '立即用 wakatime-cli 发送一条测试心跳(用于验证/手动上报);entity 为文件绝对路径。',
    parameters: {
      entity: { type: 'string', required: true, description: '文件绝对路径' },
      write: { type: 'boolean', description: '是否标记为写入' },
    },
    run: async (a) => asJson({ ok: true, ...(await sendViaCli(a.entity, !!a.write, 0)) }),
  })

  defs.push({
    name: 'wakapi_ai_status',
    description: '查看 DSH「AI 编码」上报状态:是否启用、已见会话数、已上报 turn 数、最近上报时间、最近错误、待重试条数。',
    parameters: {},
    run: async () => asJson(aiStatus()),
  })

  defs.push({
    name: 'wakapi_ai_probe',
    description: '发送一条样例 ai coding 心跳(验证 Wakapi 接受 ai_* 字段与投递链路);entity 可指定文件绝对路径。',
    parameters: { entity: { type: 'string', description: '文件绝对路径(可选)' } },
    run: async (a) => {
      const cwd = a.entity ? path.dirname(a.entity) : process.cwd()
      const gi = gitInfo(cwd)
      const entity = a.entity || path.join(cwd, '.dsh-ai-probe')
      const hb = {
        entity, type: 'file', category: 'ai coding', time: Math.round(Date.now() / 1000),
        project: gi.project, branch: gi.branch, language: langOf(entity) || 'Text', is_write: true,
        ai_line_changes: 3, ai_model: 'dsh-wakapi/probe', ai_session: 'probe-' + Date.now(),
        ai_input_tokens: 12, ai_output_tokens: 34, ai_cached_input_tokens: 0, ai_prompt_length: 56,
      }
      await deliverAi([hb])
      return asJson({ ok: true, heartbeat: hb })
    },
  })

  const makeTool = (d) => defineTool({
    name: d.name,
    description: d.description,
    parameters: d.parameters || {},
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: String(value) }] },
    async execute(args, exec) { return String(await d.run(args || {}, exec)) },
  })

  for (const d of defs) {
    ctx.effect(() => ctx.tools.register(makeTool(d)), 'wakapi: tool ' + d.name)
  }

  // -------------------------------------------------------- dashboard route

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

  // Extra tool exposing the same aggregation the Web panel renders (also usable by the agent).
  ctx.effect(() => ctx.tools.register(makeTool({
    name: 'wakapi_dashboard',
    description: '仪表盘数据聚合:今日/本周/累计时长、Top 语言/项目(近 30 天)、近 12 个月活动。面板使用同一数据源。',
    parameters: {},
    run: async () => asJson(await getDashboard()),
  })), 'wakapi: tool wakapi_dashboard')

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
