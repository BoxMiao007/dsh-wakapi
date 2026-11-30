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

    function Panel() {
      const [state, setState] = React.useState({ status: 'loading' })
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

      const wrap = { padding: 20, color: COLORS.text, overflow: 'auto', height: '100%', boxSizing: 'border-box' }
      if (state.status === 'loading') return h('div', { style: { ...wrap, color: COLORS.sub } }, '加载中…')
      if (state.status === 'error') {
        return h('div', { style: wrap },
          h('div', { style: { fontSize: 15, fontWeight: 600, marginBottom: 8 } }, 'Wakapi 仪表盘'),
          h('div', { style: { color: COLORS.error, fontSize: 13, marginBottom: 8 } }, state.message),
          state.needApiKey ? h('div', { style: { color: COLORS.sub, fontSize: 12 } }, '请先在对话中调用 wakapi_set_api_key 配置 API Key,然后点“刷新”。') : null,
          h('button', { onClick: load, style: btnStyle }, '刷新'))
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
          h('button', { onClick: load, style: btnStyle }, '刷新')),
        state.at ? h('div', { style: { color: COLORS.sub, fontSize: 11, marginBottom: 12 } }, '更新于 ' + state.at.toLocaleTimeString()) : null,
        h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12, marginBottom: 12 } },
          h(StatCard, { label: '今日', value: fmt(d.today.seconds) }),
          h(StatCard, { label: '本周', value: fmt(d.week.seconds) }),
          h(StatCard, { label: '累计', value: fmt(d.allTime.seconds) })),
        h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12, marginBottom: 12 } },
          h(Ranking, { title: 'Top 语言(近 30 天)', items: d.languages }),
          h(Ranking, { title: 'Top 项目(近 30 天)', items: d.projects })),
        h(MonthlyChart, { months: d.monthly }))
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
