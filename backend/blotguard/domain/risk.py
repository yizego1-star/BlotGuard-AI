"""Experimental five-level risk mapping for detector scores."""

from __future__ import annotations

from typing import Literal

from . import resnet18_c_profile


RiskLevel = Literal["very_low", "low", "medium", "high", "very_high"]

RISK_LEVEL_BOUNDARIES = (
    0.11865540902281878,
    0.237057370700807,
    0.47028575870349404,
    0.6720226014610423,
)
RISK_LEVEL_SEMANTICS = "experimental_class_balanced_calibrated_risk"
RISK_LEVEL_VERSION = "experimental-platt-balanced-v1"
RISK_LEVEL_LABELS: dict[RiskLevel, str] = {
    "very_low": "极低风险",
    "low": "低风险",
    "medium": "中风险",
    "high": "高风险",
    "very_high": "极高风险",
}


def risk_level_for_score(
    score: float | None, boundaries: tuple[float, ...] = RISK_LEVEL_BOUNDARIES
) -> RiskLevel | None:
    if score is None:
        return None
    if score < boundaries[0]:
        return "very_low"
    if score < boundaries[1]:
        return "low"
    if score < boundaries[2]:
        return "medium"
    if score < boundaries[3]:
        return "high"
    return "very_high"


def risk_fields(score: float | None, weight_sha256: str | None) -> dict:
    uses_detail_model = weight_sha256 == resnet18_c_profile.WEIGHT_SHA256
    boundaries = (
        resnet18_c_profile.RISK_LEVEL_BOUNDARIES
        if uses_detail_model
        else RISK_LEVEL_BOUNDARIES
    )
    return {
        "risk_level": risk_level_for_score(score, boundaries),
        "risk_level_semantics": RISK_LEVEL_SEMANTICS,
        "risk_level_version": (
            resnet18_c_profile.RISK_LEVEL_VERSION
            if uses_detail_model
            else RISK_LEVEL_VERSION
        ),
        "risk_level_is_experimental": True,
    }
