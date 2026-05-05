"""
backend/main.py
────────────────────────────────────────────────────────────────────────────────
AeroShield — FastAPI Backend

Endpoints:
  POST /detect/image       — single image upload
  POST /detect/video       — video file upload
  WS   /ws/stream          — real-time WebSocket stream (base64 frames)
  GET  /health             — health check
  GET  /model/info         — loaded model metadata
────────────────────────────────────────────────────────────────────────────────
"""

import asyncio
import base64
import io
import json
import os
import tempfile
import time
from pathlib import Path
from typing import Optional

import cv2
import numpy as np
import torch
from fastapi import FastAPI, File, UploadFile, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, FileResponse
from PIL import Image

from utils.inference import AeroShieldDetector


# ── App Setup ─────────────────────────────────────────────────────────────────
app = FastAPI(
    title="AeroShield API",
    description="Real-time Drone vs Bird Detection — Defense Intelligence System",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000", "*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Global detector (loaded once at startup) ──────────────────────────────────
detector: Optional[AeroShieldDetector] = None
STARTUP_TIME = time.time()
DETECTION_LOG = []   # in-memory log (last 1000 events)


@app.on_event("startup")
async def load_model():
    global detector
    print("\n[AeroShield] Loading detection model...")
    detector = AeroShieldDetector(
        weights    = "models/best.pt",
        conf_thres = float(os.getenv("CONF_THRES", "0.40")),
        iou_thres  = float(os.getenv("IOU_THRES",  "0.45")),
        imgsz      = int(os.getenv("IMGSZ",        "640")),
    )
    print("[AeroShield] Ready.\n")


# ══════════════════════════════════════════════════════════════════════════════
# HELPERS
# ══════════════════════════════════════════════════════════════════════════════
def frame_to_b64(frame: np.ndarray) -> str:
    _, buf = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 85])
    return base64.b64encode(buf.tobytes()).decode("utf-8")


def b64_to_frame(b64: str) -> np.ndarray:
    raw = base64.b64decode(b64)
    arr = np.frombuffer(raw, np.uint8)
    return cv2.imdecode(arr, cv2.IMREAD_COLOR)


def log_event(result: dict, source: str = "api"):
    entry = {
        "ts":         time.time(),
        "source":     source,
        "threat":     result["threat"],
        "count":      len(result["detections"]),
        "detections": [
            {"label": d["label"], "conf": d["confidence"], "threat": d["threat"]}
            for d in result["detections"]
        ],
    }
    DETECTION_LOG.append(entry)
    if len(DETECTION_LOG) > 1000:
        DETECTION_LOG.pop(0)


# ══════════════════════════════════════════════════════════════════════════════
# ROUTES
# ══════════════════════════════════════════════════════════════════════════════

@app.get("/health")
async def health():
    return {
        "status":   "ok",
        "uptime_s": round(time.time() - STARTUP_TIME, 1),
        "device":   detector.device if detector else "not loaded",
        "gpu":      torch.cuda.get_device_name(0) if torch.cuda.is_available() else "cpu",
    }


@app.get("/model/info")
async def model_info():
    if not detector:
        raise HTTPException(503, "Model not loaded")
    weights = Path("models/best.pt")
    return {
        "model":       "YOLOv11n (AeroShield fine-tuned)" if weights.exists() else "YOLOv11n (base)",
        "classes":     ["bird", "drone"],
        "conf_thres":  detector.conf_thres,
        "iou_thres":   detector.iou_thres,
        "imgsz":       detector.imgsz,
        "device":      detector.device,
    }


@app.post("/detect/image")
async def detect_image(file: UploadFile = File(...)):
    """
    Upload a JPG/PNG image, get back detection results + annotated image (base64).
    """
    if not detector:
        raise HTTPException(503, "Model not loaded")

    contents = await file.read()
    arr  = np.frombuffer(contents, np.uint8)
    frame = cv2.imdecode(arr, cv2.IMREAD_COLOR)

    if frame is None:
        raise HTTPException(400, "Could not decode image")

    result = detector.detect(frame)
    log_event(result, source="image_upload")

    return {
        "threat":        result["threat"],
        "fps":           result["fps"],
        "inference_ms":  result["inference_ms"],
        "detections":    result["detections"],
        "annotated_b64": frame_to_b64(result["frame_annotated"]),
    }


@app.post("/detect/video")
async def detect_video(file: UploadFile = File(...)):
    """
    Upload a video file, get back per-frame results + threat summary.
    Returns annotated video download link.
    """
    if not detector:
        raise HTTPException(503, "Model not loaded")

    suffix = Path(file.filename).suffix or ".mp4"
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp_in:
        tmp_in.write(await file.read())
        in_path = tmp_in.name

    out_path = in_path.replace(suffix, "_annotated.mp4")

    try:
        summary = detector.detect_video(in_path, output_path=out_path)
        log_event({"threat": "HIGH" if summary["drone_ratio"] > 0.1 else "CLEAR",
                   "detections": []}, source="video_upload")
        return {
            "total_frames": summary["total_frames"],
            "drone_frames": summary["drone_frames"],
            "drone_ratio":  summary["drone_ratio"],
            "download_url": f"/download/video?path={out_path}",
        }
    finally:
        os.unlink(in_path)


@app.get("/download/video")
async def download_video(path: str):
    if not Path(path).exists():
        raise HTTPException(404, "Video not found")
    return FileResponse(path, media_type="video/mp4",
                        filename="aeroshield_annotated.mp4")


@app.get("/detections/log")
async def detection_log(limit: int = 50):
    """Return last N detection events."""
    return {"events": DETECTION_LOG[-limit:]}


@app.get("/detections/stats")
async def detection_stats():
    """Aggregated stats from the in-memory detection log."""
    total   = len(DETECTION_LOG)
    drones  = sum(1 for e in DETECTION_LOG if e["threat"] == "HIGH")
    birds   = total - drones
    return {
        "total_events":  total,
        "drone_alerts":  drones,
        "bird_events":   birds,
        "alert_rate":    round(drones / max(total, 1), 4),
    }


# ══════════════════════════════════════════════════════════════════════════════
# WEBSOCKET — Real-time Stream
# ══════════════════════════════════════════════════════════════════════════════
@app.websocket("/ws/stream")
async def ws_stream(websocket: WebSocket):
    """
    Client sends base64-encoded JPEG frames.
    Server responds with detection results + annotated frame.

    Message format (client → server):
      { "frame": "<base64 JPEG>" }

    Message format (server → client):
      {
        "threat":        "HIGH" | "LOW" | "CLEAR",
        "fps":           float,
        "inference_ms":  float,
        "detections":    [...],
        "annotated_b64": "<base64 JPEG>"
      }
    """
    await websocket.accept()
    print("[WS] Client connected")

    try:
        while True:
            raw = await websocket.receive_text()
            msg = json.loads(raw)

            b64 = msg.get("frame")
            if not b64:
                await websocket.send_json({"error": "no frame provided"})
                continue

            frame = b64_to_frame(b64)
            if frame is None:
                await websocket.send_json({"error": "invalid frame data"})
                continue

            result = detector.detect(frame)
            log_event(result, source="websocket")

            await websocket.send_json({
                "threat":        result["threat"],
                "fps":           result["fps"],
                "inference_ms":  result["inference_ms"],
                "detections":    result["detections"],
                "annotated_b64": frame_to_b64(result["frame_annotated"]),
            })

    except WebSocketDisconnect:
        print("[WS] Client disconnected")
    except Exception as e:
        print(f"[WS] Error: {e}")
        await websocket.close()


# ── Run ───────────────────────────────────────────────────────────────────────
if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=False,
        workers=1,   # keep 1 worker — model is not picklable across processes
    )
