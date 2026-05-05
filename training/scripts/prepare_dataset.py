"""
training/scripts/prepare_dataset.py
────────────────────────────────────────────────────────────────────────────────
AeroShield — Dataset Preparation

Supports three modes:
  1. Roboflow download  (recommended — fastest)
  2. Manual folder      (you have images + labels already)
  3. MAV-VID / raw video extraction

Usage:
  python prepare_dataset.py --mode roboflow --api_key YOUR_KEY
  python prepare_dataset.py --mode manual   --src /path/to/raw
  python prepare_dataset.py --mode video    --src /path/to/videos
────────────────────────────────────────────────────────────────────────────────
"""

import argparse
import os
import shutil
import random
from pathlib import Path

import cv2
import numpy as np
from tqdm import tqdm


# ── Roboflow download ──────────────────────────────────────────────────────────
def download_roboflow(api_key: str, workspace: str, project: str, version: int):
    from roboflow import Roboflow
    rf = Roboflow(api_key=api_key)
    proj = rf.workspace(workspace).project(project)
    dataset = proj.version(version).download("yolov8", location="../dataset")
    print(f"[✓] Downloaded to {dataset.location}")


# ── Manual split helper ───────────────────────────────────────────────────────
def split_dataset(src: Path, dst: Path, ratios=(0.7, 0.2, 0.1), seed=42):
    """
    Expects src/ containing:
        images/  *.jpg / *.png
        labels/  *.txt  (YOLO format)
    Creates dst/{images,labels}/{train,val,test}/
    """
    random.seed(seed)
    imgs = sorted((src / "images").glob("*.[jp][pn]g"))
    random.shuffle(imgs)

    n = len(imgs)
    n_train = int(n * ratios[0])
    n_val   = int(n * ratios[1])

    splits = {
        "train": imgs[:n_train],
        "val":   imgs[n_train:n_train + n_val],
        "test":  imgs[n_train + n_val:],
    }

    for split, files in splits.items():
        (dst / "images" / split).mkdir(parents=True, exist_ok=True)
        (dst / "labels" / split).mkdir(parents=True, exist_ok=True)
        for img_path in tqdm(files, desc=f"Copying {split}"):
            lbl_path = src / "labels" / (img_path.stem + ".txt")
            shutil.copy(img_path, dst / "images" / split / img_path.name)
            if lbl_path.exists():
                shutil.copy(lbl_path, dst / "labels" / split / lbl_path.name)

    print(f"[✓] Split complete → {dst}")
    print(f"    Train: {len(splits['train'])} | Val: {len(splits['val'])} | Test: {len(splits['test'])}")


# ── Video frame extraction ────────────────────────────────────────────────────
def extract_frames(video_dir: Path, out_dir: Path, fps_sample: int = 5):
    """
    Extract 1 frame every `fps_sample` frames from all videos in video_dir.
    Stores frames in out_dir/images/  — you still need to label them with Roboflow/LabelImg.
    """
    (out_dir / "images").mkdir(parents=True, exist_ok=True)
    videos = list(video_dir.glob("**/*.mp4")) + list(video_dir.glob("**/*.avi"))

    total = 0
    for vid in tqdm(videos, desc="Videos"):
        cap = cv2.VideoCapture(str(vid))
        frame_idx = 0
        while True:
            ret, frame = cap.read()
            if not ret:
                break
            if frame_idx % fps_sample == 0:
                fname = f"{vid.stem}_f{frame_idx:06d}.jpg"
                cv2.imwrite(str(out_dir / "images" / fname), frame)
                total += 1
            frame_idx += 1
        cap.release()

    print(f"[✓] Extracted {total} frames → {out_dir / 'images'}")
    print("    Next step: annotate with LabelImg or upload to Roboflow for labeling.")


# ── IR channel simulation (for RGB-only datasets) ─────────────────────────────
def add_simulated_ir(img_dir: Path, out_dir: Path):
    """
    Simulate an IR channel by converting to grayscale + CLAHE enhancement.
    Saves 4-channel (RGBI) numpy arrays as .npy files alongside images.
    Useful for testing multimodal pipeline without real IR data.
    """
    (out_dir).mkdir(parents=True, exist_ok=True)
    clahe = cv2.createCLAHE(clipLimit=3.0, tileGridSize=(8, 8))

    for img_path in tqdm(list(img_dir.glob("*.[jp][pn]g")), desc="IR simulation"):
        img = cv2.imread(str(img_path))
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        ir_sim = clahe.apply(gray)                     # simulated IR channel
        rgbi = np.dstack([img[:, :, ::-1], ir_sim])   # RGB + I  →  (H,W,4)
        np.save(str(out_dir / (img_path.stem + ".npy")), rgbi)

    print(f"[✓] Simulated IR saved to {out_dir}")


# ── CLI ───────────────────────────────────────────────────────────────────────
def main():
    ap = argparse.ArgumentParser(description="AeroShield Dataset Prep")
    ap.add_argument("--mode",      choices=["roboflow", "manual", "video", "ir_sim"],
                    required=True)
    ap.add_argument("--src",       type=str, default=None,
                    help="Source directory (manual/video/ir_sim modes)")
    ap.add_argument("--dst",       type=str, default="../dataset",
                    help="Output directory (default: ../dataset)")
    ap.add_argument("--api_key",   type=str, default=None)
    ap.add_argument("--workspace", type=str, default="aeroshield")
    ap.add_argument("--project",   type=str, default="drone-vs-bird")
    ap.add_argument("--version",   type=int, default=1)
    ap.add_argument("--fps_sample",type=int, default=5)
    args = ap.parse_args()

    dst = Path(args.dst)

    if args.mode == "roboflow":
        assert args.api_key, "--api_key required for roboflow mode"
        download_roboflow(args.api_key, args.workspace, args.project, args.version)

    elif args.mode == "manual":
        assert args.src, "--src required for manual mode"
        split_dataset(Path(args.src), dst)

    elif args.mode == "video":
        assert args.src, "--src required for video mode"
        extract_frames(Path(args.src), dst / "raw_frames", fps_sample=args.fps_sample)

    elif args.mode == "ir_sim":
        assert args.src, "--src required for ir_sim mode"
        add_simulated_ir(Path(args.src), dst / "ir_sim")


if __name__ == "__main__":
    main()
