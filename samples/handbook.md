# The Observatory Handbook

This handbook describes how the observatory plans, conducts and records an evening of observation. It is intended for new members and for visiting observers.

## 1. Planning an Evening

Every session begins with the forecast. A clear sky is of little use when the air is unsteady, so the duty observer reviews both *transparency* and *seeing* before the dome is opened.

```mermaid
flowchart LR
  A[Review forecast] --> B{Sky clear?}
  B -->|Yes| C[Open dome]
  B -->|No| D[Reschedule]
  C --> E[Calibrate] --> F[Observe]
```

## 2. Instruments

| Instrument | Aperture | Best suited to |
|---|---|---|
| Refractor | 120 mm | The Moon, planets and double stars |
| Reflector | 300 mm | Galaxies and faint nebulae |
| Solar telescope | 60 mm | Sunspots and prominences |

The reflector requires forty minutes to reach the temperature of the night air. See the [calibration guide](guide/calibration.md) for the complete procedure.

## 3. Before Leaving

- [x] Record the observing conditions
- [x] Park the telescope
- [ ] Close the dome and isolate the power supply

> The most valuable observation is the one that another person can repeat.

## 4. Exposure Calculation

```python
def total_exposure(frames, seconds):
    """Return the total exposure in minutes."""
    return frames * seconds / 60
```
