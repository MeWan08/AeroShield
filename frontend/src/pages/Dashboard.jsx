import { useEffect, useState } from 'react'
import { healthCheck, modelInfo, getDetectionStats } from '../utils/api.js'
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell
} from 'recharts'

const PIE_COLORS = ['#00ff88', '#ff2d4a']

export default function Dashboard() {
  const [health,  setHealth]  = useState(null)
  const [model,   setModel]   = useState(null)
  const [stats,   setStats]   = useState(null)
  const [history, setHistory] = useState(genHistory())

  useEffect(() => {
    Promise.all([healthCheck(), modelInfo(), getDetectionStats()])
      .then(([h, m, s]) => { setHealth(h); setModel(m); setStats(s) })
      .catch(() => {})

    const interval = setInterval(() => {
      getDetectionStats().then(setStats).catch(() => {})
    }, 5000)
    return () => clearInterval(interval)
  }, [])

  const pieData = stats
    ? [
        { name: 'BIRD',  value: stats.bird_events  || 0 },
        { name: 'DRONE', value: stats.drone_alerts || 0 },
      ]
    : [{ name: 'BIRD', value: 1 }, { name: 'DRONE', value: 0 }]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Heading */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, letterSpacing: 3, color: 'var(--accent-cyan)' }}>
            TACTICAL OVERVIEW
          </h1>
          <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
            REAL-TIME AERIAL THREAT INTELLIGENCE
          </div>
        </div>
        <SystemClock />
      </div>

      {/* Status Cards Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
        <StatCard label="SYSTEM STATUS"  value={health?.status?.toUpperCase() || '—'}
          accent={health?.status === 'ok' ? 'green' : 'red'} />
        <StatCard label="DEVICE"         value={health?.gpu || health?.device || '—'} accent="cyan" small />
        <StatCard label="TOTAL EVENTS"   value={stats?.total_events ?? '—'} accent="cyan" />
        <StatCard label="DRONE ALERTS"   value={stats?.drone_alerts ?? '—'}
          accent={(stats?.drone_alerts ?? 0) > 0 ? 'red' : 'green'} />
      </div>

      {/* Main Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 280px', gap: 16 }}>
        {/* Activity chart */}
        <div className="panel" style={{ padding: 16 }}>
          <SectionHeader label="DETECTION ACTIVITY" />
          <ResponsiveContainer width="100%" height={180}>
            <AreaChart data={history} margin={{ top: 8, right: 0, left: -24, bottom: 0 }}>
              <defs>
                <linearGradient id="gG" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor="#00ff88" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#00ff88" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gR" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor="#ff2d4a" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#ff2d4a" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="t" stroke="#1a5060" tick={{ fill: '#5a8a99', fontSize: 10 }} />
              <YAxis stroke="#1a5060" tick={{ fill: '#5a8a99', fontSize: 10 }} />
              <Tooltip contentStyle={{ background: '#061318', border: '1px solid #0f3040', color: '#d4e8ee', fontSize: 11 }} />
              <Area type="monotone" dataKey="birds"  stroke="#00ff88" fill="url(#gG)" strokeWidth={1.5} name="Birds" />
              <Area type="monotone" dataKey="drones" stroke="#ff2d4a" fill="url(#gR)" strokeWidth={1.5} name="Drones" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Pie */}
        <div className="panel" style={{ padding: 16, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <SectionHeader label="CLASSIFICATION MIX" />
          <PieChart width={200} height={160}>
            <Pie data={pieData} cx={100} cy={75} innerRadius={45} outerRadius={70}
              dataKey="value" stroke="none">
              {pieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i]} />)}
            </Pie>
            <Tooltip contentStyle={{ background: '#061318', border: '1px solid #0f3040', fontSize: 11 }} />
          </PieChart>
          <div style={{ display: 'flex', gap: 16, fontSize: 11, fontFamily: 'var(--font-mono)' }}>
            {pieData.map((d, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <div style={{ width: 8, height: 8, background: PIE_COLORS[i], borderRadius: 1 }} />
                <span style={{ color: 'var(--text-secondary)' }}>{d.name}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Model Info + Alert Rate */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <div className="panel" style={{ padding: 16 }}>
          <SectionHeader label="MODEL CONFIGURATION" />
          {model ? (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, fontFamily: 'var(--font-mono)' }}>
              <tbody>
                {[
                  ['MODEL',      model.model],
                  ['CLASSES',    model.classes?.join(', ').toUpperCase()],
                  ['CONF THRESH',model.conf_thres],
                  ['IOU THRESH', model.iou_thres],
                  ['IMAGE SIZE', `${model.imgsz}px`],
                  ['DEVICE',     model.device?.toUpperCase()],
                ].map(([k, v]) => (
                  <tr key={k} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '5px 0', color: 'var(--text-secondary)', width: '40%' }}>{k}</td>
                    <td style={{ padding: '5px 0', color: 'var(--accent-cyan)' }}>{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div style={{ color: 'var(--text-secondary)', fontSize: 12 }}>Connecting to backend...</div>
          )}
        </div>

        <div className="panel" style={{ padding: 16 }}>
          <SectionHeader label="THREAT METRICS" />
          {stats ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 8 }}>
              <MetricBar label="ALERT RATE" value={stats.alert_rate * 100}
                color={(stats.alert_rate * 100) > 20 ? 'var(--accent-red)' : 'var(--accent-green)'} />
              <MetricBar label="BIRD EVENTS" value={stats.total_events > 0 ? (stats.bird_events / stats.total_events * 100) : 0}
                color="var(--accent-green)" />
              <MetricBar label="DRONE ALERTS" value={stats.total_events > 0 ? (stats.drone_alerts / stats.total_events * 100) : 0}
                color="var(--accent-red)" />
            </div>
          ) : (
            <div style={{ color: 'var(--text-secondary)', fontSize: 12, marginTop: 8 }}>Awaiting data...</div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Sub-components ─────────────────────────────────────────────────────────────
function StatCard({ label, value, accent = 'cyan', small = false }) {
  const accentMap = { green: 'var(--accent-green)', red: 'var(--accent-red)', cyan: 'var(--accent-cyan)' }
  return (
    <div className="panel bracket" style={{ padding: '12px 16px' }}>
      <div style={{ fontSize: 9, fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)', letterSpacing: 2, marginBottom: 4 }}>
        {label}
      </div>
      <div style={{
        fontFamily: 'var(--font-display)',
        fontSize: small ? 14 : 22,
        fontWeight: 700,
        color: accentMap[accent] || 'var(--accent-cyan)',
      }}>
        {value}
      </div>
    </div>
  )
}

function SectionHeader({ label }) {
  return (
    <div style={{
      fontFamily: 'var(--font-display)',
      fontSize: 11, fontWeight: 700, letterSpacing: 2,
      color: 'var(--text-secondary)',
      marginBottom: 12,
      paddingBottom: 6,
      borderBottom: '1px solid var(--border)',
    }}>{label}</div>
  )
}

function MetricBar({ label, value, color }) {
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontFamily: 'var(--font-mono)', marginBottom: 4 }}>
        <span style={{ color: 'var(--text-secondary)' }}>{label}</span>
        <span style={{ color }}>{value.toFixed(1)}%</span>
      </div>
      <div style={{ height: 4, background: 'var(--bg-3)', borderRadius: 2 }}>
        <div style={{ height: '100%', width: `${Math.min(value, 100)}%`, background: color, borderRadius: 2, transition: 'width 0.5s ease' }} />
      </div>
    </div>
  )
}

function SystemClock() {
  const [t, setT] = useState(new Date())
  useEffect(() => { const i = setInterval(() => setT(new Date()), 1000); return () => clearInterval(i) }, [])
  return (
    <div style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: 11 }}>
      <div style={{ color: 'var(--accent-cyan)', fontSize: 16, fontWeight: 'bold' }}>
        {t.toLocaleTimeString('en-US', { hour12: false })}
      </div>
      <div style={{ color: 'var(--text-secondary)' }}>
        {t.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: '2-digit' }).toUpperCase()}
      </div>
    </div>
  )
}

function genHistory() {
  return Array.from({ length: 12 }, (_, i) => ({
    t:      `${String(i * 2).padStart(2, '0')}:00`,
    birds:  Math.floor(Math.random() * 8),
    drones: Math.floor(Math.random() * 3),
  }))
}
