/* dsh-wakapi — Web client half: a full-page dashboard in `main` + a sidebar entry. */
window.__ModuleLoader__.load({
  id: 'dsh-wakapi',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    function fmt(sec) {
      const s = Math.max(0, Math.round(Number(sec) || 0))
      const hh = Math.floor(s / 3600)
      const mm = Math.floor((s % 3600) / 60)
      if (hh > 0) return hh + 'h ' + mm + 'm'
      if (mm > 0) return mm + 'm'
      return s + 's'
    }

    const COLORS = {
      text: 'var(--dsw-alias-label-primary)',
      sub: 'var(--dsw-alias-label-secondary)',
      card: 'var(--dsw-alias-bg-layer-1)',
      track: 'var(--dsw-alias-bg-layer-2)',
      border: 'var(--dsw-alias-border-l1)',
      accent: 'var(--dsw-alias-brand-primary)',
      error: 'var(--dsw-alias-state-error-primary)',
    }

    const cardStyle = {
      background: COLORS.card, border: '1px solid ' + COLORS.border,
      borderRadius: 10, padding: '14px 16px', minWidth: 0,
    }

    function StatCard(props) {
      return h('div', { style: cardStyle },
        h('div', { style: { color: COLORS.sub, fontSize: 12 } }, props.label),
        h('div', { style: { color: COLORS.text, fontSize: 22, fontWeight: 600, marginTop: 4 } }, props.value))
    }

    function Ranking(props) {
      const items = props.items || []
      const max = Math.max(1, ...items.map((i) => i.seconds))
      return h('div', { style: cardStyle },
        h('div', { style: { color: COLORS.sub, fontSize: 12, marginBottom: 10 } }, props.title),
        items.length === 0
          ? h('div', { style: { color: COLORS.sub, fontSize: 12 } }, '暂无数据')
          : items.map((it, i) => h('div', { key: i, style: { marginBottom: 8 } },
              h('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: 12, color: COLORS.text, marginBottom: 3 } },
                h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '70%' } }, it.name),
                h('span', { style: { color: COLORS.sub } }, fmt(it.seconds))),
              h('div', { style: { height: 6, borderRadius: 3, background: COLORS.track } },
                h('div', { style: { height: 6, borderRadius: 3, width: Math.max(2, (it.seconds / max) * 100) + '%', background: COLORS.accent } })))))
    }

    function MonthlyChart(props) {
      const months = props.months || []
      const max = Math.max(1, ...months.map((m) => m.seconds))
      return h('div', { style: cardStyle },
        h('div', { style: { color: COLORS.sub, fontSize: 12, marginBottom: 10 } }, '近 12 个月编码活动'),
        months.length === 0
          ? h('div', { style: { color: COLORS.sub, fontSize: 12 } }, '暂无数据')
          : h('div', { style: { display: 'flex', alignItems: 'flex-end', gap: 6, height: 120 } },
              months.map((m, i) => h('div', { key: i, style: { flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center', height: '100%' } },
                h('div', {
                  title: m.month + ': ' + fmt(m.seconds),
                  style: { width: '100%', height: Math.max(2, (m.seconds / max) * 100) + 'px', background: COLORS.accent, borderRadius: 3 },
                }),
                h('div', { style: { fontSize: 9, color: COLORS.sub, marginTop: 4, whiteSpace: 'nowrap' } }, m.month.slice(5))))))
    }

    const inputStyle = { background: COLORS.track, color: COLORS.text, border: '1px solid ' + COLORS.border, borderRadius: 8, padding: '7px 9px', fontSize: 12, width: '100%', boxSizing: 'border-box', fontVariantNumeric: 'tabular-nums' }
    const labelStyle = { display: 'block', color: COLORS.sub, fontSize: 12, marginBottom: 4 }
    const fieldStyle = { marginBottom: 12 }
    const resetBtnStyle = { background: 'transparent', color: COLORS.sub, border: 'none', padding: 0, fontSize: 11, cursor: 'pointer', opacity: 0.8 }
    const sectionStyle = { background: COLORS.card, borderRadius: 12, padding: '14px 16px', border: '1px solid ' + COLORS.border, boxShadow: '0 1px 2px rgba(0,0,0,.04), 0 8px 24px rgba(0,0,0,.06)' }
    const sectionTitleStyle = { color: COLORS.sub, fontSize: 12, fontWeight: 600, letterSpacing: '.02em', marginBottom: 10 }
    const primaryBtnStyle = { background: 'transparent', color: COLORS.accent, border: '1px solid ' + COLORS.accent, borderRadius: 8, padding: '7px 16px', fontSize: 13, fontWeight: 600, cursor: 'pointer' }
    const DEFAULTS = {
      baseUrl: 'http://localhost:3000', apiKeyRef: 'WAKAPI_API_KEY', timeoutMs: 15000,
      heartbeatRateLimitSeconds: 120, trackingPaths: '', wakatimeCliPath: '',
      aiReportEnabled: true, autoStart: true, enablePanel: true,
    }

    function InfoBadge(props) {
      const [open, setOpen] = React.useState(false)
      return h('span', {
        style: { position: 'relative', display: 'inline-flex', marginLeft: 6, verticalAlign: 'middle' },
        onMouseEnter: () => setOpen(true), onMouseLeave: () => setOpen(false),
      },
        h('span', { style: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 14, height: 14, borderRadius: '50%', border: '1px solid ' + COLORS.border, color: COLORS.sub, fontSize: 10, cursor: 'help' } }, '?'),
        open ? h('span', { style: { position: 'absolute', left: 0, top: '130%', zIndex: 20, width: 236, background: COLORS.card, border: '1px solid ' + COLORS.border, borderRadius: 8, padding: '7px 9px', color: COLORS.text, fontSize: 11, lineHeight: 1.5, boxShadow: '0 8px 22px rgba(0,0,0,.18)', whiteSpace: 'normal', fontWeight: 400 } }, props.text) : null)
    }

    function Field(props) {
      return h('div', { style: fieldStyle },
        h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 } },
          h('label', { style: { ...labelStyle, marginBottom: 0 } }, props.label, props.info ? h(InfoBadge, { text: props.info }) : null),
          props.onReset ? h('button', { type: 'button', onClick: props.onReset, style: resetBtnStyle }, '恢复默认') : null),
        props.children)
    }

    function Switch(props) {
      return h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0', borderTop: '1px solid ' + COLORS.border } },
        h('div', { style: { flex: 1, color: COLORS.text, fontSize: 13 } }, props.label, props.info ? h(InfoBadge, { text: props.info }) : null),
        props.onReset ? h('button', { type: 'button', onClick: props.onReset, style: resetBtnStyle }, '恢复默认') : null,
        h('button', {
          type: 'button', role: 'switch', 'aria-checked': !!props.checked, 'aria-label': props.label,
          onClick: () => props.onChange(!props.checked),
          style: {
            boxSizing: 'border-box', position: 'relative', flex: '0 0 auto', width: 36, height: 20, padding: 2,
            border: 0, borderRadius: 999, cursor: 'pointer',
            background: props.checked ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-border-l3)',
          },
        },
          h('span', {
            style: {
              display: 'block', width: 16, height: 16, borderRadius: '50%',
              background: props.checked ? 'var(--dsw-alias-label-primary-foreground)' : 'var(--dsw-alias-switch-thumb)',
              transition: 'transform .12s ease', transform: props.checked ? 'translateX(16px)' : 'none',
            },
          })))
    }

    function Section(props) {
      return h('section', { style: sectionStyle },
        h('div', { style: sectionTitleStyle }, props.title),
        props.children)
    }

    function SettingsForm(props) {
      const [form, setForm] = React.useState(null)
      const [cred, setCred] = React.useState(null)
      const [apiKey, setApiKey] = React.useState('')
      const [msg, setMsg] = React.useState('')
      React.useEffect(() => {
        (async () => {
          try {
            const r = await fetch('api/wakapi/settings', { headers: { accept: 'application/json' } })
            const d = await r.json()
            if (d.ok) { setForm(d.settings); setCred(d.credential) } else setMsg(d.error || '读取失败')
          } catch (e) { setMsg(String((e && e.message) || e)) }
        })()
      }, [])
      const set = (k) => (e) => { const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value; setForm((f) => ({ ...f, [k]: v })) }
      const setVal = (k, v) => setForm((f) => ({ ...f, [k]: v }))
      const resetTo = (k) => setForm((f) => ({ ...f, [k]: DEFAULTS[k] }))
      const resetAll = () => setForm((f) => ({ ...f, ...DEFAULTS }))
      const save = async () => {
        setMsg('保存中…')
        try {
          const payload = { settings: form, apiKey }
          const r = await fetch('api/wakapi/settings', {
            method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(payload),
          })
          let d = {}
          try { d = await r.json() } catch {}
          if (d.ok) {
            setMsg('已保存。插件可能正在重启,稍后自动刷新…')
            setApiKey('')
            if (props.onSaved) setTimeout(() => props.onSaved(), 1800)
          } else setMsg(d.error || ('保存失败 HTTP ' + r.status))
        } catch (e) {
          // Plugin restarts to apply config; the connection may drop after a successful save.
          setMsg('已提交保存,插件可能正在重启,稍后自动刷新…')
          if (props.onSaved) setTimeout(() => props.onSaved(), 1800)
        }
      }
      if (!form) return h('div', { style: { color: COLORS.sub, fontSize: 13 } }, msg || '加载设置中…')
      const configured = !!(cred && cred.configured)
      return h('div', { style: { maxWidth: 780, width: '100%', margin: '0 auto', paddingBottom: 4 } },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 } },
          h('div', { style: { fontSize: 18, fontWeight: 700, flex: 1 } }, 'Wakapi 设置'),
          h('button', { onClick: props.onBack, style: btnStyle }, '返回仪表盘')),

        h('div', { style: { display: 'flex', flexDirection: 'column', gap: 14 } },
          h(Section, { title: '连接' },
            h(Field, { label: 'Wakapi 地址', info: '你的 Wakapi 服务器地址,不含 /api。例如 http://192.168.1.4:3000', onReset: () => resetTo('baseUrl') },
              h('input', { style: inputStyle, value: form.baseUrl || '', onChange: set('baseUrl'), placeholder: 'http://192.168.1.4:3000' })),
            h(Field, {
              label: h('span', null, 'API Key', h('span', { style: { marginLeft: 8, fontSize: 11, fontWeight: 400, color: configured ? COLORS.sub : COLORS.error } }, configured ? '已配置 ' + (cred.masked || '') : '未配置')),
              info: 'Wakapi 的 API Key,写入 DSH 凭据库(不回显)。留空表示不修改;「恢复默认」只清空输入,不改动已保存的 Key。',
              onReset: () => setApiKey(''),
            }, h('input', { style: inputStyle, type: 'password', value: apiKey, onChange: (e) => setApiKey(e.target.value), placeholder: configured ? '已配置,留空不改' : '粘贴 Wakapi API Key' }))),

          h(Section, { title: '上报' },
            h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 } },
              h(Field, { label: '请求超时(毫秒)', info: '单次 HTTP 请求的超时时间;网络慢可调大。', onReset: () => resetTo('timeoutMs') },
                h('input', { style: inputStyle, type: 'number', value: form.timeoutMs ?? '', onChange: set('timeoutMs') })),
              h(Field, { label: '心跳限速(秒)', info: '文件监听时 wakatime-cli 每隔多少秒向 Wakapi 同步一次;期间心跳进本地离线库、不丢。0 表示每次立即发送。仅影响文件监听,不影响 AI 上报。', onReset: () => resetTo('heartbeatRateLimitSeconds') },
                h('input', { style: inputStyle, type: 'number', value: form.heartbeatRateLimitSeconds ?? '', onChange: set('heartbeatRateLimitSeconds') }))),
            h(Field, { label: '文件监听目录', info: '要监听的文件目录(可选)。多个用分号/换行;留空不启用文件监听。AI 上报无需此项。', onReset: () => resetTo('trackingPaths') },
              h('textarea', { style: { ...inputStyle, minHeight: 64, resize: 'vertical' }, value: form.trackingPaths || '', onChange: set('trackingPaths'), placeholder: 'D:\\dev\\github' })),
            h(Field, { label: 'wakatime-cli 路径', info: 'wakatime-cli 可执行文件路径;留空自动探测 ~/.wakatime 或 PATH。', onReset: () => resetTo('wakatimeCliPath') },
              h('input', { style: inputStyle, value: form.wakatimeCliPath || '', onChange: set('wakatimeCliPath') })),
            h(Switch, { label: 'AI 编码上报(自动)', info: '是否按对话 turn 自动上报 DSH 的 AI 编码活动(改动/行数/token/模型),无需目录。', checked: !!form.aiReportEnabled, onChange: (v) => setVal('aiReportEnabled', v), onReset: () => resetTo('aiReportEnabled') })),

          h(Section, { title: '面板与启动' },
            h(Switch, { label: '启动时自动恢复文件监听', info: 'DSH 启动时若已持久化监听目录,是否自动恢复文件监听。', checked: !!form.autoStart, onChange: (v) => setVal('autoStart', v), onReset: () => resetTo('autoStart') }),
            h(Switch, { label: '显示 Wakapi 面板', info: '是否显示本 Wakapi 面板与数据路由;关闭后需到插件管理器重新开启。', checked: !!form.enablePanel, onChange: (v) => setVal('enablePanel', v), onReset: () => resetTo('enablePanel') }))),

        h('div', { style: { display: 'flex', alignItems: 'center', gap: 12, marginTop: 16 } },
          msg ? h('span', { style: { color: /失败/.test(msg) ? COLORS.error : COLORS.sub, fontSize: 12, flex: 1 } }, msg) : h('span', { style: { flex: 1 } }),
          h('button', { onClick: resetAll, style: btnStyle }, '全部恢复默认'),
          h('button', { onClick: save, style: primaryBtnStyle }, '保存')))
    }

    function fmtCompact(n) {
      const v = Math.abs(Number(n) || 0)
      if (v >= 1e9) return (v / 1e9).toFixed(1).replace(/\.0$/, '') + 'B'
      if (v >= 1e6) return (v / 1e6).toFixed(1).replace(/\.0$/, '') + 'M'
      if (v >= 1e3) return (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'k'
      return String(Math.round(v))
    }

    function AiUsageCard(props) {
      const u = props.usage
      const totals = (u && u.totals) || { input: 0, output: 0, cached: 0, lines: 0, sessions: 0 }
      const models = (u && u.models) || []
      const metric = (label, value) => h('div', { style: { minWidth: 0 } },
        h('div', { style: { color: COLORS.sub, fontSize: 11 } }, label),
        h('div', { style: { color: COLORS.text, fontSize: 16, fontWeight: 600, marginTop: 2, fontVariantNumeric: 'tabular-nums' } }, value))
      return h('div', { style: cardStyle },
        h('div', { style: { display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 10 } },
          h('div', { style: { color: COLORS.sub, fontSize: 12, flex: 1 } }, 'AI 用量(今日)'),
          u ? h('div', { style: { color: COLORS.sub, fontSize: 11 } }, u.date + ' · ' + u.timezone) : null),
        h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(72px, 1fr))', gap: 10 } },
          metric('输入 token', fmtCompact(totals.input)),
          metric('输出 token', fmtCompact(totals.output)),
          metric('缓存 token', fmtCompact(totals.cached)),
          metric('改动行数', fmtCompact(totals.lines)),
          metric('会话', fmtCompact(totals.sessions))),
        models.length
          ? h('div', { style: { marginTop: 12 } },
              h('div', { style: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) repeat(4, minmax(48px, auto))', gap: 8, color: COLORS.sub, fontSize: 10, paddingBottom: 4, borderBottom: '1px solid ' + COLORS.border } },
                h('span', null, '模型'), h('span', { style: { textAlign: 'right' } }, '输入'), h('span', { style: { textAlign: 'right' } }, '输出'), h('span', { style: { textAlign: 'right' } }, '缓存'), h('span', { style: { textAlign: 'right' } }, '行')),
              models.map((m, i) => h('div', { key: i, style: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) repeat(4, minmax(48px, auto))', gap: 8, fontSize: 11, color: COLORS.sub, padding: '4px 0' } },
                h('span', { style: { color: COLORS.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, m.model),
                h('span', { style: { textAlign: 'right', fontVariantNumeric: 'tabular-nums' } }, fmtCompact(m.input)),
                h('span', { style: { textAlign: 'right', fontVariantNumeric: 'tabular-nums' } }, fmtCompact(m.output)),
                h('span', { style: { textAlign: 'right', fontVariantNumeric: 'tabular-nums' } }, fmtCompact(m.cached)),
                h('span', { style: { textAlign: 'right', fontVariantNumeric: 'tabular-nums' } }, fmtCompact(m.lines)))))
          : h('div', { style: { color: COLORS.sub, fontSize: 11, marginTop: 10 } }, u ? '今日暂无 AI 心跳' : '暂无数据'))
    }

    function Panel() {
      const [state, setState] = React.useState({ status: 'loading' })
      const [showSettings, setShowSettings] = React.useState(false)
      const load = React.useCallback(async () => {
        try {
          const r = await fetch('api/wakapi/dashboard', { headers: { accept: 'application/json' } })
          if (!r.ok) throw new Error('HTTP ' + r.status)
          const data = await r.json()
          if (!data.ok) { setState({ status: 'error', needApiKey: !!data.needApiKey, message: data.error || '加载失败' }); return }
          setState({ status: 'ready', data, at: new Date() })
        } catch (e) {
          setState({ status: 'error', message: String((e && e.message) || e) })
        }
      }, [])
      React.useEffect(() => {
        void load()
        const id = setInterval(() => { void load() }, 30000)
        return () => clearInterval(id)
      }, [load])

      const pageWrap = { padding: 20, color: COLORS.text, overflow: 'auto', height: '100%', boxSizing: 'border-box' }
      if (showSettings) {
        return h('div', { style: pageWrap },
          h(SettingsForm, { onBack: () => setShowSettings(false), onSaved: () => { setShowSettings(false); void load() } }))
      }

      const wrap = { padding: 20, color: COLORS.text, overflow: 'auto', height: '100%', boxSizing: 'border-box' }
      if (state.status === 'loading') return h('div', { style: { ...wrap, color: COLORS.sub } }, '加载中…')
      if (state.status === 'error') {
        return h('div', { style: wrap },
          h('div', { style: { fontSize: 15, fontWeight: 600, marginBottom: 8 } }, 'Wakapi 仪表盘'),
          h('div', { style: { color: COLORS.error, fontSize: 13, marginBottom: 8 } }, state.message),
          state.needApiKey ? h('div', { style: { color: COLORS.sub, fontSize: 12, marginBottom: 8 } }, '请点“设置”填写 API Key。') : null,
          h('div', { style: { display: 'flex', gap: 10 } },
            h('button', { onClick: load, style: btnStyle }, '刷新'),
            h('button', { onClick: () => setShowSettings(true), style: btnStyle }, '设置')))
      }

      const d = state.data
      return h('div', { style: wrap },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 16 } },
          h('div', { style: { fontSize: 17, fontWeight: 700 } }, 'Wakapi 编码统计'),
          h('div', { style: { color: COLORS.sub, fontSize: 12, flex: 1, minWidth: 120 } }, d.serverUrl),
          h('a', {
            href: d.serverUrl, target: '_blank', rel: 'noopener noreferrer',
            style: { ...btnStyle, textDecoration: 'none', display: 'inline-block' },
          }, '打开官方完整界面'),
          h('button', { onClick: () => setShowSettings(true), style: btnStyle }, '设置'),
          h('button', { onClick: load, style: btnStyle }, '刷新')),
        state.at ? h('div', { style: { color: COLORS.sub, fontSize: 11, marginBottom: 12 } }, '更新于 ' + state.at.toLocaleTimeString()) : null,
        h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12, marginBottom: 12 } },
          h(StatCard, { label: '今日', value: fmt(d.today.seconds) }),
          h(StatCard, { label: '本周', value: fmt(d.week.seconds) }),
          h(StatCard, { label: '累计', value: fmt(d.allTime.seconds) })),
        h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12, marginBottom: 12 } },
          h(Ranking, { title: 'Top 语言(近 30 天)', items: d.languages }),
          h(Ranking, { title: 'Top 项目(近 30 天)', items: d.projects })),
        h(MonthlyChart, { months: d.monthly }),
        h('div', { style: { marginTop: 12 } }, h(AiUsageCard, { usage: d.aiUsage })))
    }

    const btnStyle = {
      background: COLORS.track, color: COLORS.text, border: '1px solid ' + COLORS.border,
      borderRadius: 8, padding: '6px 12px', fontSize: 12, cursor: 'pointer',
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        // The sidebar owns the button, label and selected state; this is only its icon.
        // Wakapi logo (from wakapi-cn static/assets/images/icon.svg), recolored white.
        const WAKAPI_LOGO = [
          { t: 'translate(503.8398,367.5195)', d: 'm 8.7266003,-16.286056 c 0,-3.170064 -0.10674,-6.340128 -0.32021,-9.492657 -0.85541,-13.857403 -3.56194,-27.197135 -7.89009005,-39.789715 C -18.95161,-122.31318 -71.13644,-163.86557 -133.5283,-167.69511 c -3.13424,-0.23101 -6.30506,-0.32097 -9.49342,-0.32097 -3.1876,0 -6.33937,0.09 -9.4919,0.32097 -76.24773,4.68419 -137.23296,65.6679 -141.91639,141.916397 -0.23101,3.152529 -0.32098,6.322593 -0.32098,9.492657 0,3.188361 0.09,6.358425 0.32098,9.493419 4.68343,76.22944 65.66866,137.249737 141.91639,141.933927 3.15253,0.21348 6.3043,0.32098 9.4919,0.32098 3.18836,0 6.35918,-0.1075 9.49342,-0.32098 V 94.354359 h -18.98532 V 110.75818 C -215.22645,106.14489 -265.43361,55.901133 -270.06444,-6.792637 h 14.65793 v -18.986076 h -14.65793 c 4.63083,-62.712067 54.83799,-112.920757 117.55082,-117.551577 v 16.72479 h 18.98532 v -16.72479 c 46.32654,3.42013 85.86619,31.73876 105.20907,71.59937 6.83873,14.070117 11.14859,29.584217 12.34251,45.952207 h -0.0358 l 8.8697703,18.986076 h 15.54917 c 0.21347,-3.134994 0.32021,-6.305058 0.32021,-9.493419' },
          { t: 'translate(504.2754,431.2373)', d: 'm 11.6231,-31.425333 -17.1029497,8.252992 -4.6666503,-9.703842 -9.61922,-20.006168 -37.98968,-78.855149 -0.0572,-0.0854 h -37.47886 l -0.0282,0.0572 0.0282,0.0854 14.77,30.64853 3.78456,7.85425 0.19898,0.42618 19.2087,39.869009 7.37013,15.25336 2.27653,4.752808 11.72497,24.386926 -5.77672,2.761416 -9.59024,4.638449 49.9708203,23.249422 z' },
          { t: 'translate(258.5654,361.2139)', d: 'm 65.50352,-19.287853 v -0.0183 L 46.73396,-58.308305 12.56848,12.654468 2.9523203,32.646912 H 40.49066 l 9.63446,-19.992444 z' },
          { t: 'translate(320.9248,367.3867)', d: 'M 52.18699,-16.254503 27.28545,-67.966647 v -0.01906 h -37.57494 v 0.01906 l 18.7870903,39.002155 19.2506297,39.94677 5.65168,11.764611 5.66921,-11.764611 9.2647,-19.232331 z' },
          { t: 'translate(383.7656,359.833)', d: 'm 38.75609,-18.959752 -3.78456,-7.854257 -14.7982,-30.591345 -0.0282,-0.08539 -25.2979997,52.560696 -9.1358503,18.95253 -9.61769,20.005406 h 37.10759 z' },
        ]
        function WakapiIcon({ size }) {
          const s = typeof size === 'number' ? size : 20
          return h('svg', { viewBox: '0 0 108.23564 107.06042', width: s, height: s, 'aria-hidden': true, focusable: 'false', style: { display: 'block' } },
            h('g', { transform: 'translate(26.845906,80.744493)' },
              h('g', { transform: 'matrix(0.35277777,0,0,-0.35277777,-100.60779,96.696294)' },
                WAKAPI_LOGO.map((p, i) => h('g', { key: i, transform: p.t }, h('path', { d: p.d, fill: '#ffffff' }))))))
        }
        ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: 'wakapi' }, Panel))
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: 'wakapi', order: 40, label: () => 'Wakapi',
        }, WakapiIcon))
      },
    }
  },
})
