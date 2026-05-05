import { useState, useRef } from 'react'
import { detectImage } from '../utils/api.js'

export default function ImageAnalysis() {
  const inputRef = useRef(null)
  const [preview,    setPreview]    = useState(null)
  const [annotated,  setAnnotated]  = useState(null)
  const [result,     setResult]     = useState(null)
  const [loading,    setLoading]    = useState(false)
  const [error,      setError]      = useState(null)
  const [dragging,   setDragging]   = useState(false)

  const handleFile = async (file) => {
    if (!file || !file.type.startsWith('image/')) return
    setError(null); setResult(null); setAnnotated(null)
    setPreview(URL.createObjectURL(file))
    setLoading(true)
    try {
      const res = await detectImage(file)
      setResult(res)
      if (res.annotated_b64) setAnnotated(`data:image/jpeg;base64,${res.annotated_b64}`)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  const onDrop = (e) => {
    e.preventDefault(); setDragging(false)
    handleFile(e.dataTransfer.files[0])
  }

  const threatColor = {
    HIGH:  'var(--accent-red)',
    LOW:   'var(--accent-amber)',
    CLEAR: 'var(--accent-green)',
  }[result?.threat] || 'var(--text-secondary)'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHeader label="IMAGE SCAN" sub="STATIC IMAGE THREAT ANALYSIS" />

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        {/* Upload zone */}
        <div>
          <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            onClick={() => inputRef.current?.click()}
            style={{
              border: `2px dashed ${dragging ? 'var(--accent-cyan)' : 'var(--border-bright)'}`,
              borderRadius: 2, padding: 32, textAlign: 'center', cursor: 'pointer',
              background: dragging ? 'rgba(0,229,255,0.05)' : 'var(--bg-1)',
              transition: 'all 0.2s',
              marginBottom: 12,
            }}>
            <input ref={inputRef} type="file" accept="image/*" style={{ display: 'none' }}
              onChange={e => handleFile(e.target.files[0])} />
            <div style={{ fontSize: 32, marginBottom: 8 }}>📡</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 13, letterSpacing: 2, color: 'var(--text-secondary)' }}>
              DROP IMAGE OR CLICK TO UPLOAD
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 4 }}>
              JPG · PNG · WEBP · BMP
            </div>
          </div>

          {/* Original preview */}
          {preview && (
            <div className="panel" style={{ overflow: 'hidden' }}>
              <div style={{ padding: '8px 12px', fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-secondary)', letterSpacing: 2 }}>
                SOURCE IMAGE
              </div>
              <img src={preview} alt="source" style={{ width: '100%', display: 'block', maxHeight: 300, objectFit: 'contain', background: '#000' }} />
            </div>
          )}
        </div>

        {/* Results panel */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {loading && (
            <div className="panel" style={{ padding: 32, textAlign: 'center' }}>
              <div style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-cyan)' }}>
                <span className="blink">▮</span> ANALYZING...
              </div>
            </div>
          )}

          {error && (
            <div className="panel" style={{ padding: 16, borderColor: 'rgba(255,45,74,0.4)' }}>
              <div style={{ color: 'var(--accent-red)', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                ⚠ {error}
              </div>
            </div>
          )}

          {result && (
            <>
              {/* Threat verdict */}
              <div className="panel" style={{ padding: 20, textAlign: 'center', borderColor: result.threat === 'HIGH' ? 'rgba(255,45,74,0.4)' : 'var(--border)' }}>
                <div style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)', letterSpacing: 2 }}>VERDICT</div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 36, fontWeight: 700, color: threatColor, marginTop: 4 }}>
                  {result.threat}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)', marginTop: 4 }}>
                  {result.detections.length} OBJECT{result.detections.length !== 1 ? 'S' : ''} DETECTED
                  · {result.inference_ms}ms
                </div>
              </div>

              {/* Annotated image */}
              {annotated && (
                <div className="panel" style={{ overflow: 'hidden' }}>
                  <div style={{ padding: '8px 12px', fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--accent-green)', letterSpacing: 2 }}>
                    ✓ ANNOTATED OUTPUT
                  </div>
                  <img src={annotated} alt="annotated" style={{ width: '100%', display: 'block', maxHeight: 300, objectFit: 'contain', background: '#000' }} />
                </div>
              )}

              {/* Detection table */}
              {result.detections.length > 0 && (
                <div className="panel" style={{ padding: 16 }}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-secondary)', letterSpacing: 2, marginBottom: 10 }}>
                    DETECTION DETAILS
                  </div>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11, fontFamily: 'var(--font-mono)' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--border)' }}>
                        {['CLASS', 'CONF', 'THREAT', 'POSITION'].map(h => (
                          <th key={h} style={{ textAlign: 'left', padding: '4px 6px', color: 'var(--text-secondary)', fontSize: 10, letterSpacing: 1 }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {result.detections.map((d, i) => (
                        <tr key={i} style={{ borderBottom: '1px solid var(--border)' }}>
                          <td style={{ padding: '6px', color: d.threat === 'HIGH' ? 'var(--accent-red)' : 'var(--accent-green)', fontWeight: 'bold' }}>
                            {d.label.toUpperCase()}
                          </td>
                          <td style={{ padding: '6px', color: 'var(--accent-amber)' }}>{(d.confidence * 100).toFixed(1)}%</td>
                          <td style={{ padding: '6px', color: d.threat === 'HIGH' ? 'var(--accent-red)' : 'var(--accent-green)' }}>{d.threat}</td>
                          <td style={{ padding: '6px', color: 'var(--text-secondary)' }}>
                            {d.center ? `[${d.center[0].toFixed(0)}, ${d.center[1].toFixed(0)}]` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {!result && !loading && !error && (
            <div className="panel" style={{ padding: 32, textAlign: 'center' }}>
              <div style={{ color: 'var(--text-dim)', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                AWAITING TARGET IMAGE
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
