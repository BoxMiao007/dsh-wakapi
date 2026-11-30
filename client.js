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
                h('div', { style: { fontSize: 9, color: COLORS.sub, marginTop: 4, whiteSpace: 'nowrap' } }, m.month.slice(2))))))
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
      inject: ['slots', 'layout'],
      apply(ctx) {
        const open = () => { try { ctx.layout.selectPanel('wakapi') } catch (_) {} }
        // Clicking the sidebar icon opens the dashboard panel.
        function SidebarButton() {
          return h('div', {
            title: 'Wakapi', role: 'button', tabIndex: 0,
            onClick: open,
            onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') open() },
            style: { display: 'flex', alignItems: 'center', justifyContent: 'center', width: 36, height: 36, cursor: 'pointer' },
          }, h('svg', { viewBox: '0 0 36 36', width: 24, height: 24, 'aria-hidden': true },
            h('rect', { x: 6, y: 20, width: 5, height: 10, rx: 1.5, fill: '#247bbf' }),
            h('rect', { x: 15.5, y: 13, width: 5, height: 17, rx: 1.5, fill: '#2f8fd6' }),
            h('rect', { x: 25, y: 7, width: 5, height: 23, rx: 1.5, fill: '#5bb0ef' })))
        }
        ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: 'wakapi' }, Panel))
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: 'wakapi', order: 40, label: () => 'Wakapi',
        }, SidebarButton))
      },
    }
  },
})
