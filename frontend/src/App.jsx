import { BrowserRouter, Routes, Route, NavLink } from 'react-router-dom'
import Dashboard from './pages/Dashboard.jsx'
import LiveStream from './pages/LiveStream.jsx'
import ImageAnalysis from './pages/ImageAnalysis.jsx'
import VideoAnalysis from './pages/VideoAnalysis.jsx'
import ThreatLog from './pages/ThreatLog.jsx'

const NAV = [
  { to: '/',        label: 'DASHBOARD',    short: 'DASH' },
  { to: '/live',    label: 'LIVE STREAM',  short: 'LIVE' },
  { to: '/image',   label: 'IMAGE SCAN',   short: 'IMG'  },
  { to: '/video',   label: 'VIDEO SCAN',   short: 'VID'  },
  { to: '/log',     label: 'THREAT LOG',   short: 'LOG'  },
]

export default function App() {
  return (
    <BrowserRouter>
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
        <Header />
        <main style={{ flex: 1, padding: '16px', maxWidth: 1400, margin: '0 auto', width: '100%' }}>
          <Routes>
            <Route path="/"       element={<Dashboard />} />
            <Route path="/live"   element={<LiveStream />} />
            <Route path="/image"  element={<ImageAnalysis />} />
            <Route path="/video"  element={<VideoAnalysis />} />
            <Route path="/log"    element={<ThreatLog />} />
          </Routes>
        </main>
        <Footer />
      </div>
    </BrowserRouter>
  )
}

function Header() {
  return (
    <header style={{
      background: 'var(--bg-1)',
      borderBottom: '1px solid var(--border)',
      padding: '0 20px',
      display: 'flex',
      alignItems: 'center',
      gap: 24,
      height: 52,
      position: 'sticky', top: 0, zIndex: 100,
    }}>
      {/* Logo */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 'max-content' }}>
        <RadarIcon />
        <div>
          <div style={{
            fontFamily: 'var(--font-display)',
            fontSize: 18, fontWeight: 700,
            color: 'var(--accent-cyan)',
            letterSpacing: 3,
            lineHeight: 1,
          }}>AEROSHIELD</div>
          <div style={{ fontSize: 9, color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)', letterSpacing: 2 }}>
            AERIAL THREAT DETECTION
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav style={{ display: 'flex', gap: 4, flex: 1 }}>
        {NAV.map(({ to, label }) => (
          <NavLink key={to} to={to} end={to === '/'} style={({ isActive }) => ({
            padding: '6px 14px',
            fontFamily: 'var(--font-display)',
            fontWeight: 600,
            fontSize: 12,
            letterSpacing: 1.5,
            color: isActive ? 'var(--accent-cyan)' : 'var(--text-secondary)',
            textDecoration: 'none',
            borderBottom: isActive ? '2px solid var(--accent-cyan)' : '2px solid transparent',
            transition: 'all 0.15s',
          })}>
            {label}
          </NavLink>
        ))}
      </nav>

      {/* Status */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, fontFamily: 'var(--font-mono)' }}>
        <span className="blink" style={{ color: 'var(--accent-green)', fontSize: 8 }}>●</span>
        <span style={{ color: 'var(--text-secondary)' }}>SYSTEM NOMINAL</span>
      </div>
    </header>
  )
}

function Footer() {
  return (
    <footer style={{
      background: 'var(--bg-1)',
      borderTop: '1px solid var(--border)',
      padding: '8px 20px',
      display: 'flex',
      justifyContent: 'space-between',
      fontSize: 10,
      fontFamily: 'var(--font-mono)',
      color: 'var(--text-dim)',
    }}>
      <span>AEROSHIELD v1.0 — CLASSIFIED SYSTEM</span>
      <span>© 2025 — AUTHORIZED USE ONLY</span>
    </footer>
  )
}

function RadarIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
      <circle cx="14" cy="14" r="13" stroke="#00e5ff" strokeWidth="0.5" opacity="0.4" />
      <circle cx="14" cy="14" r="9"  stroke="#00e5ff" strokeWidth="0.5" opacity="0.3" />
      <circle cx="14" cy="14" r="5"  stroke="#00e5ff" strokeWidth="0.5" opacity="0.2" />
      <line x1="14" y1="1" x2="14" y2="27" stroke="#00e5ff" strokeWidth="0.5" opacity="0.3" />
      <line x1="1" y1="14" x2="27" y2="14" stroke="#00e5ff" strokeWidth="0.5" opacity="0.3" />
      <circle cx="14" cy="14" r="2" fill="#00e5ff" opacity="0.8" />
      <line x1="14" y1="14" x2="23" y2="5" stroke="#00ff88" strokeWidth="1.5" opacity="0.7"
            style={{ transformOrigin: '14px 14px', animation: 'sweep 3s linear infinite' }} />
    </svg>
  )
}
