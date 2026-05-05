// frontend/src/utils/api.js
const BASE = '/api'

export async function healthCheck() {
  const r = await fetch(`${BASE}/health`)
  return r.json()
}

export async function modelInfo() {
  const r = await fetch(`${BASE}/model/info`)
  return r.json()
}

export async function detectImage(file) {
  const fd = new FormData()
  fd.append('file', file)
  const r = await fetch(`${BASE}/detect/image`, { method: 'POST', body: fd })
  if (!r.ok) throw new Error(`Detection failed: ${r.status}`)
  return r.json()
}

export async function detectVideo(file, onProgress) {
  const fd = new FormData()
  fd.append('file', file)
  const r = await fetch(`${BASE}/detect/video`, { method: 'POST', body: fd })
  if (!r.ok) throw new Error(`Video detection failed: ${r.status}`)
  return r.json()
}

export async function getDetectionLog(limit = 50) {
  const r = await fetch(`${BASE}/detections/log?limit=${limit}`)
  return r.json()
}

export async function getDetectionStats() {
  const r = await fetch(`${BASE}/detections/stats`)
  return r.json()
}
