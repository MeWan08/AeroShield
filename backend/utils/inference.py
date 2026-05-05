"""
backend/utils/inference.py
────────────────────────────────────────────────────────────────────────────────
AeroShield — Inference Engine
Wraps YOLO detection with pre/post-processing and threat scoring.
────────────────────────────────────────────────────────────────────────────────
"""

import time
from pathlib import Path
from typing import List, Dict, Any, Optional
import cv2
import numpy as np
import torch
from ultralytics import YOLO


CLASS_NAMES  = {0: "bird", 1: "drone"}
THREAT_LEVEL = {"bird": "LOW", "drone": "HIGH"}
THREAT_COLOR = {"bird": "#22c55e", "drone": "#ef4444"}


class AeroShieldDetector:
    """
    Real-time drone vs bird detector.
    Wraps YOLOv11n inference with confidence gating, NMS, and threat scoring.
    """

    def __init__(
        self,
        weights:    str   = "models/best.pt",
        conf_thres: float = 0.40,
        iou_thres:  float = 0.45,
        imgsz:      int   = 640,
        device:     str   = "auto",
    ):
        self.conf_thres = conf_thres
        self.iou_thres  = iou_thres
        self.imgsz      = imgsz

        if device == "auto":
            self.device = "cuda" if torch.cuda.is_available() else "cpu"
        else:
            self.device = device

        weights_path = Path(weights)
        if not weights_path.exists():
            print(f"[WARNING] Weights not found at {weights_path}.")
            print("[INFO] Loading base YOLOv11n weights (not fine-tuned).")
            self.model = YOLO("yolo11n.pt")
        else:
            print(f"[✓] Loading weights: {weights_path}")
            self.model = YOLO(str(weights_path))

        self.model.to(self.device)
        self._warmup()

    def _warmup(self, n: int = 3):
        dummy = np.zeros((self.imgsz, self.imgsz, 3), dtype=np.uint8)
        for _ in range(n):
            self.model.predict(dummy, verbose=False,
                               conf=self.conf_thres, iou=self.iou_thres,
                               imgsz=self.imgsz)
        print(f"[✓] Model warmed up on {self.device}")

    # ── Core inference ────────────────────────────────────────────────────────
    def detect(self, frame: np.ndarray) -> Dict[str, Any]:
        """
        Run detection on a single BGR frame (OpenCV format).

        Returns:
            {
              "detections": [...],   # list of detection dicts
              "threat":     str,     # "HIGH" | "LOW" | "CLEAR"
              "fps":        float,
              "frame_annotated": np.ndarray  # BGR with boxes drawn
            }
        """
        t0 = time.perf_counter()
        results = self.model.predict(
            frame,
            conf=self.conf_thres,
            iou=self.iou_thres,
            imgsz=self.imgsz,
            device=self.device,
            verbose=False,
        )
        dt = time.perf_counter() - t0
        fps = 1.0 / dt if dt > 0 else 0.0

        detections = []
        overall_threat = "CLEAR"

        for r in results:
            boxes = r.boxes
            if boxes is None:
                continue
            for box in boxes:
                cls_id  = int(box.cls[0])
                conf    = float(box.conf[0])
                xyxy    = box.xyxy[0].tolist()   # [x1, y1, x2, y2]
                cx      = (xyxy[0] + xyxy[2]) / 2
                cy      = (xyxy[1] + xyxy[3]) / 2
                w       = xyxy[2] - xyxy[0]
                h       = xyxy[3] - xyxy[1]
                label   = CLASS_NAMES.get(cls_id, "unknown")
                threat  = THREAT_LEVEL.get(label, "MEDIUM")

                if threat == "HIGH":
                    overall_threat = "HIGH"

                detections.append({
                    "class_id":    cls_id,
                    "label":       label,
                    "confidence":  round(conf, 4),
                    "bbox":        [round(v, 1) for v in xyxy],
                    "center":      [round(cx, 1), round(cy, 1)],
                    "size":        [round(w, 1), round(h, 1)],
                    "threat":      threat,
                    "color":       THREAT_COLOR.get(label, "#facc15"),
                })

        annotated = self._annotate(frame.copy(), detections)

        return {
            "detections":       detections,
            "threat":           overall_threat,
            "fps":              round(fps, 1),
            "inference_ms":     round(dt * 1000, 2),
            "frame_annotated":  annotated,
        }

    # ── Annotation ───────────────────────────────────────────────────────────
    def _annotate(self, frame: np.ndarray, detections: List[Dict]) -> np.ndarray:
        """Draw bounding boxes and labels on frame."""
        for det in detections:
            x1, y1, x2, y2 = [int(v) for v in det["bbox"]]
            label  = det["label"].upper()
            conf   = det["confidence"]
            threat = det["threat"]

            color = (0, 220, 0) if threat == "LOW" else (0, 0, 220)

            cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2)

            tag = f"{label} {conf:.2f}"
            (tw, th), _ = cv2.getTextSize(tag, cv2.FONT_HERSHEY_SIMPLEX, 0.6, 2)
            cv2.rectangle(frame, (x1, y1 - th - 8), (x1 + tw + 4, y1), color, -1)
            cv2.putText(frame, tag, (x1 + 2, y1 - 4),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2)

        return frame

    # ── Batch inference (for video files) ────────────────────────────────────
    def detect_video(self, video_path: str, output_path: str = None) -> Dict:
        cap = cv2.VideoCapture(video_path)
        if not cap.isOpened():
            raise FileNotFoundError(f"Cannot open video: {video_path}")

        fps_in = cap.get(cv2.CAP_PROP_FPS) or 30
        w  = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        h  = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))

        writer = None
        if output_path:
            fourcc = cv2.VideoWriter_fourcc(*"mp4v")
            writer = cv2.VideoWriter(output_path, fourcc, fps_in, (w, h))

        all_dets, drone_frames, frame_idx = [], 0, 0
        while True:
            ret, frame = cap.read()
            if not ret:
                break
            result = self.detect(frame)
            if writer:
                writer.write(result["frame_annotated"])
            if result["threat"] == "HIGH":
                drone_frames += 1
            all_dets.append(result["detections"])
            frame_idx += 1

        cap.release()
        if writer:
            writer.release()

        return {
            "total_frames": frame_idx,
            "drone_frames": drone_frames,
            "drone_ratio":  round(drone_frames / max(frame_idx, 1), 4),
            "output":       output_path,
        }
