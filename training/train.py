"""
training/train.py
────────────────────────────────────────────────────────────────────────────────
AeroShield — Main Training Entrypoint

Supports two training modes:
  1. YOLO (detection)       python train.py --mode yolo
  2. Classifier (EfficientNet)  python train.py --mode clf

RTX 5070 Ti — CUDA 12.x
────────────────────────────────────────────────────────────────────────────────
"""

import argparse
import os
import sys
import yaml
import torch
import time
from pathlib import Path


# ══════════════════════════════════════════════════════════════════════════════
# GPU CHECK
# ══════════════════════════════════════════════════════════════════════════════
def check_gpu():
    print("\n" + "═" * 60)
    print("  AeroShield — Training System Check")
    print("═" * 60)
    if torch.cuda.is_available():
        gpu = torch.cuda.get_device_name(0)
        vram = torch.cuda.get_device_properties(0).total_memory / 1e9
        print(f"  ✓ GPU   : {gpu}")
        print(f"  ✓ VRAM  : {vram:.1f} GB")
        print(f"  ✓ CUDA  : {torch.version.cuda}")
        print(f"  ✓ PyTorch: {torch.__version__}")
    else:
        print("  ⚠ No GPU detected — training on CPU (slow!)")
        print("  Install CUDA-enabled PyTorch: https://pytorch.org/get-started")
    print("═" * 60 + "\n")


# ══════════════════════════════════════════════════════════════════════════════
# MODE 1 — YOLO DETECTION TRAINING
# ══════════════════════════════════════════════════════════════════════════════
def train_yolo(config_path: str, resume: str = None, extra_args: dict = None):
    """Fine-tune YOLOv11n / YOLOv8n for drone vs bird detection."""
    from ultralytics import YOLO

    with open(config_path) as f:
        cfg = yaml.safe_load(f)

    print(f"[YOLO] Loading model: {cfg['model']}")
    model = YOLO(cfg["model"])  # downloads pretrained weights if not present

    train_args = {
        "data":           config_path,          # pass full config as data yaml
        "epochs":         cfg.get("epochs", 100),
        "patience":       cfg.get("patience", 20),
        "batch":          cfg.get("batch", 32),
        "imgsz":          cfg.get("imgsz", 640),
        "device":         cfg.get("device", 0),
        "optimizer":      cfg.get("optimizer", "AdamW"),
        "lr0":            cfg.get("lr0", 0.001),
        "lrf":            cfg.get("lrf", 0.01),
        "momentum":       cfg.get("momentum", 0.937),
        "weight_decay":   cfg.get("weight_decay", 0.0005),
        "warmup_epochs":  cfg.get("warmup_epochs", 3),
        "mosaic":         cfg.get("mosaic", 1.0),
        "mixup":          cfg.get("mixup", 0.1),
        "copy_paste":     cfg.get("copy_paste", 0.1),
        "project":        cfg.get("project", "runs/train"),
        "name":           cfg.get("name", "aeroshield_v1"),
        "save":           True,
        "save_period":    cfg.get("save_period", 10),  # save checkpoint every N epochs
        "plots":          True,
        "amp":            True,     # Automatic Mixed Precision — RTX 5070 Ti friendly
        "cache":          "disk",   # Disk cache — avoids RAM OOM with multiprocessing on Windows
        "workers":        2,        # Keep low on Windows to prevent MemoryError during fork
        "exist_ok":       True,
    }

    if resume:
        train_args["resume"] = resume

    if extra_args:
        train_args.update(extra_args)

    print(f"\n[YOLO] Starting training — {train_args['epochs']} epochs")
    print(f"       Save path: {train_args['project']}/{train_args['name']}\n")

    results = model.train(**train_args)

    # ── Post-training: export best checkpoint ────────────────────────────────
    # Ultralytics may nest under runs/detect/ — use trainer's actual save_dir
    save_dir = Path(str(results.save_dir)) if hasattr(results, "save_dir") else None
    if save_dir is None:
        # Fallback: search for best.pt
        candidates = list(Path("runs").rglob("best.pt"))
        save_dir = candidates[0].parent.parent if candidates else Path(train_args["project"]) / train_args["name"]

    best_pt = save_dir / "weights" / "best.pt"
    if best_pt.exists():
        print(f"\n[✓] Training complete. Best weights: {best_pt}")

        # Export to ONNX for backend inference
        print("[→] Exporting to ONNX...")
        export_model = YOLO(str(best_pt))
        export_model.export(format="onnx", imgsz=640, dynamic=True, simplify=True)
        print(f"[✓] ONNX exported to: {best_pt.with_suffix('.onnx')}")

        # Copy best.pt to backend/models/
        backend_model_dir = Path("../backend/models")
        backend_model_dir.mkdir(parents=True, exist_ok=True)
        import shutil
        shutil.copy(best_pt, backend_model_dir / "best.pt")
        print(f"[✓] Copied to backend/models/best.pt")
    else:
        print(f"[!] best.pt not found at {best_pt} — check training logs.")

    return results


# ══════════════════════════════════════════════════════════════════════════════
# MODE 2 — EFFICIENTNET CLASSIFIER
# ══════════════════════════════════════════════════════════════════════════════
def train_classifier(config_path: str):
    """Train EfficientNet-B2 classifier on cropped ROI patches."""
    import timm
    import torch.nn as nn
    from torch.utils.data import DataLoader, random_split
    from torchvision import datasets, transforms
    from torch.optim import AdamW
    from torch.optim.lr_scheduler import CosineAnnealingLR

    with open(config_path) as f:
        cfg = yaml.safe_load(f)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"[CLF] Device: {device}")

    # ── Transforms ──────────────────────────────────────────────────────────
    sz = cfg.get("input_size", 260)
    norm = cfg.get("normalize", {"mean": [0.485, 0.456, 0.406],
                                  "std":  [0.229, 0.224, 0.225]})
    train_tf = transforms.Compose([
        transforms.Resize((sz, sz)),
        transforms.RandomHorizontalFlip(),
        transforms.RandomRotation(cfg.get("random_rotation", 15)),
        transforms.ColorJitter(brightness=cfg.get("color_jitter", 0.3),
                               contrast=0.3, saturation=0.3, hue=0.05),
        transforms.ToTensor(),
        transforms.Normalize(norm["mean"], norm["std"]),
    ])
    val_tf = transforms.Compose([
        transforms.Resize((sz, sz)),
        transforms.ToTensor(),
        transforms.Normalize(norm["mean"], norm["std"]),
    ])

    # ── Dataset ──────────────────────────────────────────────────────────────
    data_dir = cfg.get("data_dir", "../dataset/crops")
    full_ds = datasets.ImageFolder(data_dir)
    print(f"[CLF] Classes: {full_ds.classes}")
    print(f"[CLF] Total samples: {len(full_ds)}")

    val_s  = int(len(full_ds) * cfg.get("val_split",  0.2))
    test_s = int(len(full_ds) * cfg.get("test_split", 0.1))
    train_s = len(full_ds) - val_s - test_s

    train_ds, val_ds, test_ds = random_split(full_ds, [train_s, val_s, test_s],
                                              generator=torch.Generator().manual_seed(42))
    train_ds.dataset.transform = train_tf
    val_ds.dataset.transform   = val_tf

    bs = cfg.get("batch_size", 64)
    train_loader = DataLoader(train_ds, batch_size=bs, shuffle=True,  num_workers=4, pin_memory=True)
    val_loader   = DataLoader(val_ds,   batch_size=bs, shuffle=False, num_workers=4, pin_memory=True)

    # ── Model ─────────────────────────────────────────────────────────────────
    model_name = cfg.get("model", "efficientnet_b2")
    model = timm.create_model(model_name,
                               pretrained=cfg.get("pretrained", True),
                               num_classes=cfg.get("num_classes", 2))
    model = model.to(device)
    print(f"[CLF] Model: {model_name} | Params: {sum(p.numel() for p in model.parameters()):,}")

    # ── Optimizer + Scheduler ────────────────────────────────────────────────
    optimizer = AdamW(model.parameters(),
                      lr=cfg.get("lr", 3e-4),
                      weight_decay=cfg.get("weight_decay", 0.01))
    scheduler = CosineAnnealingLR(optimizer,
                                   T_max=cfg.get("epochs", 60),
                                   eta_min=cfg.get("eta_min", 1e-6))
    criterion = nn.CrossEntropyLoss(label_smoothing=0.1)
    scaler    = torch.amp.GradScaler("cuda")

    # ── Training Loop ─────────────────────────────────────────────────────────
    save_dir = Path(cfg.get("save_dir", "runs/clf")) / cfg.get("name", "aeroshield_clf_v1")
    save_dir.mkdir(parents=True, exist_ok=True)

    best_val_acc = 0.0
    patience_counter = 0
    patience = cfg.get("patience", 12)

    for epoch in range(1, cfg.get("epochs", 60) + 1):
        # ── Train ──
        model.train()
        total_loss, correct, total = 0.0, 0, 0
        for imgs, labels in train_loader:
            imgs, labels = imgs.to(device), labels.to(device)
            optimizer.zero_grad()
            with torch.amp.autocast("cuda"):
                logits = model(imgs)
                loss   = criterion(logits, labels)
            scaler.scale(loss).backward()
            scaler.step(optimizer)
            scaler.update()
            total_loss += loss.item() * imgs.size(0)
            correct    += (logits.argmax(1) == labels).sum().item()
            total      += imgs.size(0)

        train_loss = total_loss / total
        train_acc  = correct / total

        # ── Val ──
        model.eval()
        val_correct, val_total = 0, 0
        with torch.no_grad():
            for imgs, labels in val_loader:
                imgs, labels = imgs.to(device), labels.to(device)
                with torch.amp.autocast("cuda"):
                    logits = model(imgs)
                val_correct += (logits.argmax(1) == labels).sum().item()
                val_total   += imgs.size(0)
        val_acc = val_correct / val_total

        scheduler.step()
        print(f"Epoch [{epoch:3d}/{cfg.get('epochs',60)}] "
              f"Loss: {train_loss:.4f} | Train Acc: {train_acc:.4f} | Val Acc: {val_acc:.4f}")

        if val_acc > best_val_acc:
            best_val_acc = val_acc
            torch.save(model.state_dict(), save_dir / "best_clf.pth")
            print(f"  [✓] New best saved — val_acc: {best_val_acc:.4f}")
            patience_counter = 0
        else:
            patience_counter += 1
            if patience_counter >= patience:
                print(f"[!] Early stopping at epoch {epoch}")
                break

    print(f"\n[✓] Training complete. Best Val Acc: {best_val_acc:.4f}")
    print(f"    Weights: {save_dir / 'best_clf.pth'}")

    # Copy to backend
    import shutil
    backend_dir = Path("../backend/models")
    backend_dir.mkdir(parents=True, exist_ok=True)
    shutil.copy(save_dir / "best_clf.pth", backend_dir / "best_clf.pth")
    print(f"[✓] Copied to backend/models/best_clf.pth")


# ══════════════════════════════════════════════════════════════════════════════
# MAIN
# ══════════════════════════════════════════════════════════════════════════════
def main():
    ap = argparse.ArgumentParser(description="AeroShield Training")
    ap.add_argument("--mode",   choices=["yolo", "clf"], default="yolo")
    ap.add_argument("--config", type=str, default=None,
                    help="Path to config YAML (auto-selected if not given)")
    ap.add_argument("--resume", type=str, default=None,
                    help="(YOLO) Resume from checkpoint .pt path")
    args = ap.parse_args()

    check_gpu()

    if args.mode == "yolo":
        cfg = args.config or "configs/yolo_finetune.yaml"
        train_yolo(cfg, resume=args.resume)
    elif args.mode == "clf":
        cfg = args.config or "configs/efficientdet_clf.yaml"
        train_classifier(cfg)


if __name__ == "__main__":
    main()
