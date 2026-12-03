"""Render source pages and match image placements by PDF object ID."""

from __future__ import annotations

from collections import defaultdict
from dataclasses import replace
from itertools import groupby
import logging
from pathlib import Path
from threading import Lock

import pdfplumber

from backend.blotguard.domain.contracts import ExtractedImage
from .storage import LocalStorage


LOGGER = logging.getLogger(__name__)
MAX_PREVIEW_EDGE = 1440
# PDFium permits only one thread in its API at a time.
PDFIUM_LOCK = Lock()


def attach_pdf_previews(
    source: Path,
    images: list[tuple[ExtractedImage, int | None]],
    storage: LocalStorage,
) -> list[ExtractedImage]:
    try:
        document = pdfplumber.open(source)
    except Exception:
        LOGGER.warning("Could not open PDF for page previews", exc_info=True)
        return [image for image, _ in images]

    results = []
    with document:
        directory = source.parent.parent / "pages"
        for page_number, group in groupby(images, key=lambda entry: entry[0].page_number):
            items = list(group)
            try:
                preview_path, boxes = _render_page(document, page_number, directory, storage)
            except Exception:
                LOGGER.warning("Could not produce preview for PDF page %s", page_number, exc_info=True)
                results.extend(image for image, _ in items)
            else:
                results.extend(
                    replace(image, page_preview_path=preview_path,
                            page_boxes=tuple(boxes.get(reference, ())))
                    for image, reference in items
                )
    return results


def _render_page(document, page_number: int, directory: Path, storage: LocalStorage):
    page = document.pages[page_number - 1]
    resolution = min(144, 72 * MAX_PREVIEW_EDGE / max(page.width, page.height))
    with PDFIUM_LOCK:
        rendered = page.to_image(resolution=resolution, antialias=True)
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / f"page-{page_number:04d}.png"
    rendered.original.save(path, "PNG")

    # PageImage.bbox uses the same visible crop and orientation as the preview.
    left, top, right, bottom = rendered.bbox
    width, height = right - left, bottom - top
    boxes = defaultdict(list)
    for image in page.images:
        reference = image["stream"].objid
        if reference is None:
            continue
        x0, y0 = max(left, image["x0"]), max(top, image["top"])
        x1, y1 = min(right, image["x1"]), min(bottom, image["bottom"])
        if x0 < x1 and y0 < y1:
            boxes[reference].append((
                (x0 - left) / width, (y0 - top) / height,
                (x1 - x0) / width, (y1 - y0) / height,
            ))
    return storage.relative(path), boxes
