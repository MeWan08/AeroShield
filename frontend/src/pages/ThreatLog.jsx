import { useEffect, useState } from 'react'
import { getDetectionLog, getDetectionStats } from '../utils/api.js'

export default function ThreatLog() {
  const [events, setEvents] = useState([])
  const [stats,  setStats]  = useState(null)
  const [filter, setFilter] = useState('ALL')

  const load = () => {
    getDetectionLog(100).then(d => setEvents(d.events || [])).catch(() => {})
    getDetectionStats().then(setStats).catch(() => {})
  }

  useEffect(() => { load(); const i = setInterval(load, 5000); return () => clearInterval(i) }, [])

  const filtered = events.filter(e =>
    filter === 'ALL' ? true :
    filter === 'HIGH' ? e.threat === 'HIGH' :
    filter === 'CLEAR' ? e.threat !== 'HIGH' : true
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, letterSpacing: 3, color: 'var(--accent-cyan)' }}>
            THREAT LOG
          </h1>
          <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>DETECTION HISTORY &amp; AUDIT TRAIL</div>
        </div>
        <button onClick={load} style={{
          background: 'transparent', color: 'var(--accent-cyan)',
          border: '1px solid var(--accent-cyan)', padding: '6px 14px',
          fontFamily: 'var(--font-display)', fontSize: 11, letterSpacing: 2, cursor: 'pointer',
        }}>↺ REFRESH</button>
      </div>

      {/* Stats bar */}
      {stats && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
          {[
            ['TOTAL EVENTS',  stats.total_events,  'cyan'],
            ['DRONE ALERTS',  stats.drone_alerts,  'red'],
            ['BIRD EVENTS',   stats.bird_events,   'green'],
            ['ALERT RATE',    `${(stats.alert_rate * 100).toFixed(1)}%`, stats.alert_rate > 0.2 ? 'red' : 'green'],
          ].map(([l, v, a]) => (
            <div key={l} className="panel" style={{ padding: '10px 14px' }}>
              <div style={{ fontSize: 9, fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)', letterSpacing: 2, marginBottom: 4 }}>{l}</div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 700,
                color: { cyan: 'var(--accent-cyan)', red: 'var(--accent-red)', green: 'var(--accent-green)' }[a] }}>
                {v}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Filters */}
      <div style={{ display: 'flex', gap: 8 }}>
        {['ALL', 'HIGH', 'CLEAR'].map(f => (
          <button key={f} onClick={() => setFilter(f)}
            style={{
              background: filter === f ? (f === 'HIGH' ? 'rgba(255,45,74,0.2)' : f === 'CLEAR' ? 'rgba(0,255,136,0.15)' : 'rgba(0,229,255,0.15)') : 'transparent',
              color: filter === f ? (f === 'HIGH' ? 'var(--accent-red)' : f === 'CLEAR' ? 'var(--accent-green)' : 'var(--accent-cyan)') : 'var(--text-secondary)',
              border: `1px solid ${filter === f ? (f === 'HIGH' ? 'rgba(255,45,74,0.5)' : f === 'CLEAR' ? 'rgba(0,255,136,0.4)' : 'var(--accent-cyan)') : 'var(--border)'}`,
              padding: '5px 14px',
              fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 11, letterSpacing: 1.5,
              cursor: 'pointer', transition: 'all 0.15s',
            }}>{f}</button>
        ))}
        <span style={{ marginLeft: 'auto', fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)', alignSelf: 'center' }}>
          {filtered.length} RECORDS
        </span>
      </div>

      {/* Log table */}
      <div className="panel" style={{ overflow: 'auto', maxHeight: 500 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, fontFamily: 'var(--font-mono)' }}>
          <thead style={{ position: 'sticky', top: 0, background: 'var(--bg-2)' }}>
            <tr>
              {['TIMESTAMP', 'SOURCE', 'THREAT', 'OBJECTS', 'DETECTIONS'].map(h => (
                <th key={h} style={{ textAlign: 'left', padding: '8px 12px', color: 'var(--text-secondary)', fontSize: 10, letterSpacing: 1, borderBottom: '1px solid var(--border)' }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ padding: 32, textAlign: 'center', color: 'var(--text-dim)' }}>
                  NO DETECTION EVENTS RECORDED
                </td>
              </tr>
            ) : (
              [...filtered].reverse().map((e, i) => (
                <LogRow key={i} event={e} />
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function LogRow({ event: e }) {
  const ts = new Date(e.ts * 1000)
  const timeStr = ts.toLocaleTimeString('en-US', { hour12: false })
  const dateStr = ts.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit' })

  return (
    <tr style={{
      borderBottom: '1px solid var(--border)',
      background: e.threat === 'HIGH' ? 'rgba(255,45,74,0.04)' : 'transparent',
    }}>
      <td style={{ padding: '8px 12px', color: 'var(--text-secondary)' }}>
        {dateStr} {timeStr}
      </td>
      <td style={{ padding: '8px 12px', color: 'var(--accent-cyan)', textTransform: 'uppercase', fontSize: 10 }}>
        {e.source?.replace('_', ' ')}
      </td>
      <td style={{ padding: '8px 12px', fontWeight: 'bold',
        color: e.threat === 'HIGH' ? 'var(--accent-red)' : e.threat === 'CLEAR' ? 'var(--accent-green)' : 'var(--accent-amber)' }}>
        {e.threat}
      </td>
      <td style={{ padding: '8px 12px', color: 'var(--text-secondary)' }}>{e.count}</td>
      <td style={{ padding: '8px 12px' }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {(e.detections || []).map((d, i) => (
            <span key={i} style={{
              padding: '2px 7px', borderRadius: 1, fontSize: 10, fontWeight: 'bold',
              background: d.threat === 'HIGH' ? 'rgba(255,45,74,0.15)' : 'rgba(0,255,136,0.1)',
              color: d.threat === 'HIGH' ? 'var(--accent-red)' : 'var(--accent-green)',
              border: `1px solid ${d.threat === 'HIGH' ? 'rgba(255,45,74,0.3)' : 'rgba(0,255,136,0.2)'}`,
            }}>
              {d.label.toUpperCase()} {(d.conf * 100).toFixed(0)}%
            </span>
          ))}
        </div>
      </td>
    </tr>
  )
}
