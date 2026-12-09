"""Default recommended actions shown next to prioritised fields.

This is a placeholder rule table keyed on the pipeline's primary risk driver.
Replace `recommended_action_for` with the pipeline's own recommendation output
once it is available.
"""

from typing import Optional, Tuple

from app.models.enums import RiskLevel

_ACTIONS = {
    "pest": "Schedule targeted scouting and verify pest thresholds",
    "gdd": "Review crop stage timing against GDD accumulation",
    "weather_disease": "Inspect for disease symptoms; consider preventive fungicide",
    "ndvi": "Ground-truth canopy stress; check irrigation and nutrients",
    "historical_deviation": "Compare with prior seasons and investigate deviation",
}

# Human-readable driver labels used in action_reason text.
_DRIVER_LABELS = {
    "pest": "Pest",
    "gdd": "GDD",
    "weather_disease": "Weather / Disease",
    "ndvi": "NDVI Stress",
    "historical_deviation": "Historical Deviation",
}


def recommended_action_for(driver: Optional[str], level: Optional[str], low_confidence: bool) -> Optional[str]:
    if driver is None:
        return "Restore missing data feeds before assessing" if low_confidence else None
    action = _ACTIONS.get(driver)
    if level == RiskLevel.LOW.value:
        return "Continue routine monitoring"
    if low_confidence:
        return f"Validate data quality, then: {action[0].lower()}{action[1:]}" if action else None
    return action


def recommended_action_and_reason(
    driver: Optional[str], level: Optional[str], low_confidence: bool
) -> Tuple[Optional[str], Optional[str]]:
    """Return ``(action, action_reason)`` for the Decision Engine.

    The action text is identical to what :func:`recommended_action_for` produces
    so all surfaces remain consistent.  ``action_reason`` explains which existing
    condition or driver produced the recommended action.
    """
    if driver is None:
        if low_confidence:
            return (
                "Restore missing data feeds before assessing",
                "No primary driver identified and confidence is low — data restoration required",
            )
        return (None, None)

    action = _ACTIONS.get(driver)
    driver_label = _DRIVER_LABELS.get(driver, driver)

    if level == RiskLevel.LOW.value:
        return (
            "Continue routine monitoring",
            "Risk level is LOW — routine monitoring is sufficient",
        )

    if low_confidence:
        if action:
            return (
                f"Validate data quality, then: {action[0].lower()}{action[1:]}",
                f"Low confidence score requires data validation before acting on {driver_label}",
            )
        return (None, None)

    if action:
        return (action, f"Primary driver is {driver_label}")

    return (None, None)
