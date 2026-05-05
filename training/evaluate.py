"""
training/evaluate.py
────────────────────────────────────────────────────────────────────────────────
AeroShield — Post-Training Evaluation

Generates:
  - Confusion matrix
  - PR / ROC curves
  - Per-class metrics table
  - Speed benchmark (FPS on GPU/CPU)
────────────────────────────────────────────────────────────────────────────────
"""

import argparse
import time
import json
from pathlib import Path

import cv2
import numpy as np
import torch
import matplotlib.pyplot as plt
import seaborn as sns
from sklearn.metrics import (classification_report, confusion_matrix,
                              roc_curve, auc, precision_recall_curve)
from tqdm import tqdm


CLASS_NAMES = ["bird", "drone"]


# ── YOLO Evaluation ───────────────────────────────────────────────────────────
def evaluate_yolo(weights: str, data_yaml: str, imgsz: int = 640):
    from ultralytics import YOLO
    model = YOLO(weights)
    print(f"[EVAL] Running YOLO validation...")
    metrics = model.val(data=data_yaml, imgsz=imgsz, verbose=True, plots=True)
    print(f"\n[RESULTS]")
    print(f"  mAP50    : {metrics.box.map50:.4f}")
    print(f"  mAP50-95 : {metrics.box.map:.4f}")
    print(f"  Precision: {metrics.box.mp:.4f}")
    print(f"  Recall   : {metrics.box.mr:.4f}")
    return metrics


# ── Speed Benchmark ───────────────────────────────────────────────────────────
def benchmark_fps(weights: str, imgsz: int = 640, n_runs: int = 200):
    from ultralytics import YOLO
    model = YOLO(weights)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    dummy = torch.randn(1, 3, imgsz, imgsz).to(device)

    # warmup
    for _ in range(10):
        _ = model.predict(source=np.random.randint(0, 255, (imgsz, imgsz, 3),
                                                    dtype=np.uint8), verbose=False)

    t0 = time.perf_counter()
    for _ in tqdm(range(n_runs), desc="Benchmarking"):
        _ = model.predict(source=np.random.randint(0, 255, (imgsz, imgsz, 3),
                                                    dtype=np.uint8), verbose=False)
    elapsed = time.perf_counter() - t0
    fps = n_runs / elapsed
    print(f"\n[SPEED] {fps:.1f} FPS  ({elapsed/n_runs*1000:.1f} ms/frame)  device={device}")
    return fps


# ── Confusion Matrix Plot ─────────────────────────────────────────────────────
def plot_confusion_matrix(y_true, y_pred, save_path="confusion_matrix.png"):
    cm = confusion_matrix(y_true, y_pred)
    fig, ax = plt.subplots(figsize=(6, 5))
    sns.heatmap(cm, annot=True, fmt="d", cmap="Blues",
                xticklabels=CLASS_NAMES, yticklabels=CLASS_NAMES, ax=ax)
    ax.set_xlabel("Predicted"); ax.set_ylabel("Actual")
    ax.set_title("AeroShield — Confusion Matrix")
    plt.tight_layout()
    plt.savefig(save_path, dpi=150)
    print(f"[✓] Confusion matrix saved: {save_path}")


# ── Main ──────────────────────────────────────────────────────────────────────
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--weights",  default="../backend/models/best.pt")
    ap.add_argument("--data",     default="configs/yolo_finetune.yaml")
    ap.add_argument("--imgsz",    type=int, default=640)
    ap.add_argument("--benchmark",action="store_true")
    args = ap.parse_args()

    metrics = evaluate_yolo(args.weights, args.data, args.imgsz)

    if args.benchmark:
        benchmark_fps(args.weights, args.imgsz)

    # Save metrics JSON
    out = {
        "mAP50":    float(metrics.box.map50),
        "mAP50-95": float(metrics.box.map),
        "precision": float(metrics.box.mp),
        "recall":    float(metrics.box.mr),
    }
    with open("eval_results.json", "w") as f:
        json.dump(out, f, indent=2)
    print(f"[✓] Metrics saved: eval_results.json")


if __name__ == "__main__":
    main()
