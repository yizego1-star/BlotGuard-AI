"""The validated four-channel ResNet-18 Western Blot detector."""

from __future__ import annotations

import hashlib
import math
from pathlib import Path

from backend.blotguard.domain import resnet18_c_profile as profile
from backend.blotguard.domain.contracts import DetectionResult, ModelMetadata
from .common import resolve_device


class ResNet18CDetector:
    def __init__(self, checkpoint: Path, device: str = "auto"):
        import torch
        from torch import nn
        from torchvision.models import resnet18
        from torchvision.transforms import functional

        self.torch = torch
        self.transforms = functional
        if (
            device == "auto"
            and not torch.cuda.is_available()
            and torch.backends.mps.is_available()
        ):
            device = "mps"
        self.device = resolve_device(torch, device)
        self.metadata = ModelMetadata(
            name="western-blot-aigc-detector",
            version=profile.MODEL_VERSION,
            weight_sha256=profile.WEIGHT_SHA256,
            threshold=profile.BINARY_THRESHOLD,
            runtime=f"pytorch:{self.device}",
        )

        with checkpoint.open("rb") as stream:
            digest = hashlib.sha256()
            for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                digest.update(chunk)
            if digest.hexdigest() != profile.WEIGHT_SHA256:
                raise ValueError(f"ResNet-18 C weight SHA-256 mismatch: {checkpoint}")
            stream.seek(0)
            state = torch.load(stream, map_location="cpu", weights_only=True)

        model = resnet18(weights=None)
        model.conv1 = nn.Conv2d(4, 64, kernel_size=7, stride=2, padding=3, bias=False)
        model.fc = nn.Linear(model.fc.in_features, 1)
        model.load_state_dict(state["model"])
        self.model = model.to(self.device).eval()

    def predict(
        self, image_path: str | Path, *, residual_preview: Path | None = None,
    ) -> DetectionResult:
        from PIL import Image

        transform = self.transforms
        with Image.open(image_path) as image:
            image = image.convert("RGB")
            if image.size != (256, 256):
                image = image.resize((256, 256), Image.Resampling.BILINEAR)
            rgb = transform.pil_to_tensor(image).float().div_(255)

        pixels = transform.normalize(rgb, [0.485, 0.456, 0.406], [0.229, 0.224, 0.225])
        gray = transform.rgb_to_grayscale(rgb)
        residual = gray - transform.gaussian_blur(gray, [5, 5], [1.0, 1.0])
        inputs = self.torch.cat((pixels, residual)).unsqueeze(0).to(self.device)
        with self.torch.inference_mode():
            logit = self.model(inputs).flatten()[0].float().cpu()
            score = logit.sigmoid().item()
        if not math.isfinite(score):
            raise ValueError("ResNet-18 C returned a non-finite risk score")
        if residual_preview is not None:
            # Only the preview maps the signed model input to display grayscale.
            pixels = (0.5 + residual.squeeze(0) / 0.08).clamp(0, 1)
            Image.fromarray((pixels * 255).round().byte().numpy()).save(residual_preview)
        threshold = self.metadata.threshold
        return DetectionResult(
            prediction="generated" if score > threshold else "original",
            score_generated=score,
            threshold=threshold,
            model=self.metadata,
            logit=logit.item(),
        )
