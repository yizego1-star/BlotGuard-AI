from backend.blotguard.domain import resnet18_c_profile
from backend.blotguard.domain.risk import (
    RISK_LEVEL_BOUNDARIES,
    RISK_LEVEL_VERSION,
    risk_fields,
    risk_level_for_score,
)


def test_experimental_five_level_boundaries():
    b0, b1, b2, b3 = RISK_LEVEL_BOUNDARIES

    assert risk_level_for_score(None) is None
    assert risk_level_for_score(0.0) == "very_low"
    assert risk_level_for_score(b0) == "low"
    assert risk_level_for_score(b1) == "medium"
    assert risk_level_for_score(b2) == "high"
    assert risk_level_for_score(b3) == "very_high"
    assert risk_level_for_score(1.0) == "very_high"


def test_risk_level_uses_the_persisted_model_weight():
    for score, level in zip(
        resnet18_c_profile.RISK_LEVEL_BOUNDARIES,
        ("low", "medium", "high", "very_high"),
        strict=True,
    ):
        result = risk_fields(score, resnet18_c_profile.WEIGHT_SHA256)
        assert result["risk_level"] == level
        assert result["risk_level_version"] == resnet18_c_profile.RISK_LEVEL_VERSION
    assert risk_fields(0.03, None)["risk_level"] == "very_low"
    assert risk_fields(0.03, None)["risk_level_version"] == RISK_LEVEL_VERSION


def test_frontend_boundaries_stay_identical_to_backend():
    source = (
        Path(__file__).parents[2]
        / "frontend/src/app/core/risk-level.ts"
    ).read_text(encoding="utf-8")
    frontend = {
        name: float(value)
        for name, value in re.findall(
            r"(low|medium|high|veryHigh):\s*([0-9.]+)", source
        )
    }
    assert (
        frontend["low"],
        frontend["medium"],
        frontend["high"],
        frontend["veryHigh"],
    ) == RISK_LEVEL_BOUNDARIES
from pathlib import Path
import re
