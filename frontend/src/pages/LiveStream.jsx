import { useEffect, useRef, useState, useCallback } from 'react'

const WS_URL = 'ws://localhost:8000/ws/stream'

export default function LiveStream() {
  const videoRef      = useRef(null)
  const canvasRef     = useRef(null)
  const wsRef         = useRef(null)
  const streamRef     = useRef(null)
  const frameLoopRef  = useRef(null)

  const [status,     setStatus]     = useState('idle')    // idle | connecting | streaming | error
  const [threat,     setThreat]     = useState('CLEAR')
  const [fps,        setFps]        = useState(0)
  const [latencyMs,  setLatencyMs]  = useState(0)
  const [detections, setDetections] = useState([])
  const [annotated,  setAnnotated]  = useState(null)
  const [frameCount, setFrameCount] = useState(0)

  // ── Connect WebSocket ─────────────────────────────────────────────────────
  const connectWS = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return
    setStatus('connecting')
    const ws = new WebSocket(WS_URL)

    ws.onopen  = () => { console.log('[WS] Connected'); setStatus('streaming') }
    ws.onclose = () => { console.log('[WS] Closed'); setStatus('idle') }
    ws.onerror = (e) => { console.error('[WS] Error', e); setStatus('error') }

    ws.onmessage = (evt) => {
      const data = JSON.parse(evt.data)
      if (data.error) return
      setThreat(data.threat)
      setFps(data.fps)
      setLatencyMs(data.inference_ms)
      setDetections(data.detections || [])
      if (data.annotated_b64) {
        setAnnotated(`data:image/jpeg;base64,${data.annotated_b64}`)
      }
      setFrameCount(c => c + 1)
    }

    wsRef.current = ws
  }, [])

  // ── Start camera ──────────────────────────────────────────────────────────
  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, frameRate: { ideal: 15, max: 20 } }
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }
      connectWS()
      startFrameLoop()
    } catch (e) {
      console.error('Camera error:', e)
      setStatus('error')
    }
  }, [connectWS])

  // ── Frame loop — capture → base64 → send ─────────────────────────────────
  const startFrameLoop = useCallback(() => {
    const canvas = canvasRef.current
    const video  = videoRef.current
    if (!canvas || !video) return

    const ctx = canvas.getContext('2d')
    const send = () => {
      if (wsRef.current?.readyState !== WebSocket.OPEN) {
        frameLoopRef.current = setTimeout(send, 100)
        return
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      const b64 = canvas.toDataURL('image/jpeg', 0.7).split(',')[1]
      wsRef.current.send(JSON.stringify({ frame: b64 }))
      frameLoopRef.current = setTimeout(send, 67)   // ~15 FPS
    }
    send()
  }, [])

  // ── Stop everything ───────────────────────────────────────────────────────
  const stop = useCallback(() => {
    clearTimeout(frameLoopRef.current)
    wsRef.current?.close()
    streamRef.current?.getTracks().forEach(t => t.stop())
    wsRef.current = null
    streamRef.current = null
    setStatus('idle')
    setAnnotated(null)
    setDetections([])
    setThreat('CLEAR')
  }, [])

  useEffect(() => () => stop(), [stop])

  const threatStyle = {
    HIGH:  { color: 'var(--accent-red)',   label: '⚠ DRONE DETECTED',  anim: 'pulse-red 1s infinite' },
    LOW:   { color: 'var(--accent-amber)', label: '● BIRD DETECTED',    anim: 'none' },
    CLEAR: { color: 'var(--accent-green)', label: '✓ AIRSPACE CLEAR',   anim: 'none' },
  }[threat] || { color: 'var(--accent-green)', label: '✓ CLEAR', anim: 'none' }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHeader label="LIVE STREAM ANALYSIS" sub="REAL-TIME WEBCAM DETECTION" />

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 16, alignItems: 'start' }}>
        {/* Video feed */}
        <div className="panel" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{
            background: '#000',
            aspectRatio: '4/3',
            position: 'relative',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            {/* Hidden capture canvas */}
            <canvas ref={canvasRef} width={640} height={480} style={{ display: 'none' }} />
            {/* Hidden raw video */}
            <video ref={videoRef} style={{ display: 'none' }} muted playsInline />

            {annotated ? (
              <img src={annotated} alt="annotated" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
            ) : (
              <div style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>
                <RadarAnim active={status === 'connecting'} />
                <div style={{ marginTop: 12, fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                  {status === 'idle' ? 'CAMERA OFFLINE' :
                   status === 'connecting' ? 'INITIALIZING...' :
                   status === 'error' ? 'CAMERA ERROR' : 'ACQUIRING FEED...'}
                </div>
              </div>
            )}

            {/* Threat overlay banner */}
            {status === 'streaming' && (
              <div style={{
                position: 'absolute', top: 0, left: 0, right: 0,
                padding: '4px 12px',
                background: threat === 'HIGH' ? 'rgba(255,45,74,0.25)' : 'rgba(0,0,0,0.5)',
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                fontFamily: 'var(--font-mono)', fontSize: 11,
                animation: threatStyle.anim,
              }}>
                <span style={{ color: threatStyle.color, fontWeight: 'bold' }}>{threatStyle.label}</span>
                <span style={{ color: 'var(--text-secondary)' }}>{fps} FPS · {latencyMs}ms</span>
              </div>
            )}

            {/* Frame counter */}
            {status === 'streaming' && (
              <div style={{
                position: 'absolute', bottom: 8, right: 8,
                fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-secondary)',
              }}>FRAME {frameCount}</div>
            )}
          </div>

          {/* Controls */}
          <div style={{
            padding: '12px 16px',
            borderTop: '1px solid var(--border)',
            display: 'flex', gap: 12,
          }}>
            {status === 'idle' || status === 'error' ? (
              <Btn onClick={startCamera} color="green">▶ START STREAM</Btn>
            ) : (
              <Btn onClick={stop} color="red">■ STOP STREAM</Btn>
            )}
            <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)', alignSelf: 'center' }}>
              STATUS: <span style={{ color: status === 'streaming' ? 'var(--accent-green)' : 'var(--text-secondary)' }}>
                {status.toUpperCase()}
              </span>
            </div>
          </div>
        </div>

        {/* Detections panel */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Threat level */}
          <div className="panel" style={{ padding: 16, textAlign: 'center' }}>
            <div style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)', marginBottom: 8, letterSpacing: 2 }}>
              THREAT LEVEL
            </div>
            <div style={{
              fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 700,
              color: threatStyle.color,
              textShadow: threat === 'HIGH' ? 'var(--glow-red)' : 'none',
            }}>
              {threat}
            </div>
          </div>

          {/* Detection list */}
          <div className="panel" style={{ padding: 16, minHeight: 200 }}>
            <div style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)', marginBottom: 12, letterSpacing: 2 }}>
              CURRENT DETECTIONS
            </div>
            {detections.length === 0 ? (
              <div style={{ color: 'var(--text-dim)', fontSize: 12, fontFamily: 'var(--font-mono)' }}>
                NO OBJECTS DETECTED
              </div>
            ) : (
              detections.map((d, i) => (
                <DetectionRow key={i} detection={d} />
              ))
            )}
          </div>

          {/* Stats */}
          <div className="panel" style={{ padding: 16 }}>
            <div style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)', marginBottom: 12, letterSpacing: 2 }}>
              STREAM STATS
            </div>
            {[
              ['FRAMES',  frameCount],
              ['CURRENT FPS', fps],
              ['LATENCY', `${latencyMs}ms`],
            ].map(([k, v]) => (
              <div key={k} style={{
                display: 'flex', justifyContent: 'space-between',
                fontFamily: 'var(--font-mono)', fontSize: 11,
                padding: '4px 0',
                borderBottom: '1px solid var(--border)',
                color: 'var(--text-secondary)',
              }}>
                <span>{k}</span>
                <span style={{ color: 'var(--accent-cyan)' }}>{v}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function DetectionRow({ detection: d }) {
  return (
    <div className="fade-in" style={{
      background: 'var(--bg-2)',
      border: `1px solid ${d.threat === 'HIGH' ? 'rgba(255,45,74,0.3)' : 'rgba(0,255,136,0.2)'}`,
      borderRadius: 2,
      padding: '8px 10px',
      marginBottom: 8,
      fontFamily: 'var(--font-mono)', fontSize: 11,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
        <span style={{ color: d.threat === 'HIGH' ? 'var(--accent-red)' : 'var(--accent-green)', fontWeight: 'bold', fontSize: 13 }}>
          {d.label.toUpperCase()}
        </span>
        <span style={{ color: 'var(--accent-amber)' }}>{(d.confidence * 100).toFixed(1)}%</span>
      </div>
      <div style={{ color: 'var(--text-secondary)', fontSize: 10 }}>
        THREAT: <span style={{ color: d.threat === 'HIGH' ? 'var(--accent-red)' : 'var(--accent-green)' }}>{d.threat}</span>
        &nbsp;·&nbsp;
        {d.center ? `[${d.center[0].toFixed(0)}, ${d.center[1].toFixed(0)}]` : ''}
      </div>
    </div>
  )
}

function Btn({ onClick, color = 'cyan', children }) {
  const colors = { green: '#00ff88', red: '#ff2d4a', cyan: '#00e5ff' }
  const [hov, setHov] = useState(false)
  return (
    <button onClick={onClick}
      onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      style={{
        background: hov ? colors[color] : 'transparent',
        color: hov ? '#000' : colors[color],
        border: `1px solid ${colors[color]}`,
        padding: '7px 18px',
        fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 12, letterSpacing: 1.5,
        cursor: 'pointer', transition: 'all 0.15s', borderRadius: 1,
      }}>
      {children}
    </button>
  )
}

function PageHeader({ label, sub }) {
  return (
    <div>
      <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, letterSpacing: 3, color: 'var(--accent-cyan)' }}>
        {label}
      </h1>
      <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>{sub}</div>
    </div>
  )
}

function RadarAnim({ active }) {
  return (
    <svg width="80" height="80" viewBox="0 0 80 80" fill="none" style={{ opacity: active ? 1 : 0.3 }}>
      <circle cx="40" cy="40" r="38" stroke="#1a5060" strokeWidth="0.5" />
      <circle cx="40" cy="40" r="25" stroke="#1a5060" strokeWidth="0.5" />
      <circle cx="40" cy="40" r="12" stroke="#1a5060" strokeWidth="0.5" />
      <line x1="40" y1="2" x2="40" y2="78" stroke="#1a5060" strokeWidth="0.5" />
      <line x1="2"  y1="40" x2="78" y2="40" stroke="#1a5060" strokeWidth="0.5" />
      {active && (
        <line x1="40" y1="40" x2="70" y2="10" stroke="#00ff88" strokeWidth="2" opacity="0.7"
          style={{ transformOrigin: '40px 40px', animation: 'sweep 2s linear infinite' }} />
      )}
    </svg>
  )
}
