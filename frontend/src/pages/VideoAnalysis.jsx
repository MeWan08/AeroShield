import { useState, useRef } from 'react'
import { detectVideo } from '../utils/api.js'

export default function VideoAnalysis() {
  const inputRef = useRef(null)
  const [file,    setFile]    = useState(null)
  const [preview, setPreview] = useState(null)
  const [result,  setResult]  = useState(null)
  const [loading, setLoading] = useState(false)
  const [error,   setError]   = useState(null)
  const [dragging,setDragging]= useState(false)
  const [progress,setProgress]= useState(0)

  const handleFile = (f) => {
    if (!f || !f.type.startsWith('video/')) return
    setFile(f); setResult(null); setError(null); setProgress(0)
    setPreview(URL.createObjectURL(f))
  }

  const runAnalysis = async () => {
    if (!file) return
    setLoading(true); setError(null)
    // simulate progress
    const iv = setInterval(() => setProgress(p => Math.min(p + 5, 90)), 500)
    try {
      const res = await detectVideo(file)
      setResult(res); setProgress(100)
    } catch (e) {
      setError(e.message)
    } finally {
      clearInterval(iv); setLoading(false)
    }
  }

  const threatRatio = result?.drone_ratio ?? 0
  const threatLevel = threatRatio > 0.3 ? 'HIGH' :
                      threatRatio > 0.05 ? 'MEDIUM' : 'CLEAR'

  const threatColor = { HIGH: 'var(--accent-red)', MEDIUM: 'var(--accent-amber)', CLEAR: 'var(--accent-green)' }[threatLevel]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHeader label="VIDEO SCAN" sub="RECORDED FOOTAGE THREAT ANALYSIS" />

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <div>
          {/* Upload */}
          <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); handleFile(e.dataTransfer.files[0]) }}
            onClick={() => inputRef.current?.click()}
            style={{
              border: `2px dashed ${dragging ? 'var(--accent-cyan)' : 'var(--border-bright)'}`,
              borderRadius: 2, padding: 28, textAlign: 'center', cursor: 'pointer',
              background: dragging ? 'rgba(0,229,255,0.05)' : 'var(--bg-1)',
              transition: 'all 0.2s', marginBottom: 12,
            }}>
            <input ref={inputRef} type="file" accept="video/*" style={{ display: 'none' }}
              onChange={e => handleFile(e.target.files[0])} />
            <div style={{ fontSize: 28, marginBottom: 6 }}>🎥</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 13, letterSpacing: 2, color: 'var(--text-secondary)' }}>
              DROP VIDEO OR CLICK TO UPLOAD
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 4 }}>MP4 · AVI · MOV</div>
          </div>

          {/* Video preview */}
          {preview && (
            <div className="panel" style={{ overflow: 'hidden', marginBottom: 12 }}>
              <div style={{ padding: '8px 12px', fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-secondary)', letterSpacing: 2 }}>
                SOURCE: {file?.name}
              </div>
              <video src={preview} controls style={{ width: '100%', display: 'block', background: '#000', maxHeight: 260 }} />
            </div>
          )}

          {file && (
            <button onClick={runAnalysis} disabled={loading}
              style={{
                width: '100%',
                background: loading ? 'var(--bg-3)' : 'transparent',
                color: loading ? 'var(--text-secondary)' : 'var(--accent-cyan)',
                border: `1px solid ${loading ? 'var(--border)' : 'var(--accent-cyan)'}`,
                padding: '10px',
                fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 13, letterSpacing: 2,
                cursor: loading ? 'not-allowed' : 'pointer', transition: 'all 0.15s',
              }}>
              {loading ? `PROCESSING... ${progress}%` : '▶ ANALYZE VIDEO'}
            </button>
          )}

          {loading && (
            <div style={{ marginTop: 8, height: 4, background: 'var(--bg-3)', borderRadius: 2 }}>
              <div style={{ height: '100%', width: `${progress}%`, background: 'var(--accent-cyan)', borderRadius: 2, transition: 'width 0.4s ease' }} />
            </div>
          )}
        </div>

        {/* Results */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {error && (
            <div className="panel" style={{ padding: 16, borderColor: 'rgba(255,45,74,0.4)' }}>
              <span style={{ color: 'var(--accent-red)', fontFamily: 'var(--font-mono)', fontSize: 12 }}>⚠ {error}</span>
            </div>
          )}

          {result && (
            <>
              <div className="panel" style={{ padding: 20, textAlign: 'center' }}>
                <div style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)', letterSpacing: 2 }}>THREAT ASSESSMENT</div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 36, fontWeight: 700, color: threatColor, marginTop: 4 }}>
                  {threatLevel}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)', marginTop: 4 }}>
                  {(threatRatio * 100).toFixed(1)}% DRONE FRAMES
                </div>
              </div>

              <div className="panel" style={{ padding: 16 }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-secondary)', letterSpacing: 2, marginBottom: 12 }}>
                  VIDEO STATISTICS
                </div>
                {[
                  ['TOTAL FRAMES',  result.total_frames],
                  ['DRONE FRAMES',  result.drone_frames],
                  ['DRONE RATIO',   `${(result.drone_ratio * 100).toFixed(2)}%`],
                  ['DOWNLOAD',      result.download_url ? '✓ AVAILABLE' : 'N/A'],
                ].map(([k, v]) => (
                  <div key={k} style={{
                    display: 'flex', justifyContent: 'space-between',
                    fontFamily: 'var(--font-mono)', fontSize: 11, padding: '5px 0',
                    borderBottom: '1px solid var(--border)', color: 'var(--text-secondary)',
                  }}>
                    <span>{k}</span>
                    <span style={{ color: k === 'DRONE FRAMES' && result.drone_frames > 0 ? 'var(--accent-red)' : 'var(--accent-cyan)' }}>{v}</span>
                  </div>
                ))}

                {result.download_url && (
                  <a href={`/api${result.download_url.replace('/download', '/download')}`}
                    style={{
                      display: 'block', textAlign: 'center', marginTop: 14,
                      padding: '8px',
                      border: '1px solid var(--accent-green)',
                      color: 'var(--accent-green)',
                      fontFamily: 'var(--font-display)', fontSize: 12, letterSpacing: 2,
                      textDecoration: 'none',
                    }}>
                    ↓ DOWNLOAD ANNOTATED VIDEO
                  </a>
                )}
              </div>
            </>
          )}

          {!result && !loading && (
            <div className="panel" style={{ padding: 32, textAlign: 'center' }}>
              <div style={{ color: 'var(--text-dim)', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                UPLOAD VIDEO TO BEGIN ANALYSIS
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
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
