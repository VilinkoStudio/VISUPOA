# VISUPOA

[简体中文](README.md)

VISUPOA is a browser-side behavior assessment library. It uses clicks, control click frequency, interaction pauses, and pointer trajectories to assess whether a user is confused, frustrated, lost, or blocked, then returns the results to application code.

The library does not render UI, make network requests, or ship notification copy. Deciding whether and when to notify the user is the integrator's responsibility.

## What It Measures

VISUPOA observes the following behavior:

- Click position, target type, and repeated clicks near the same location
- Control click frequency and rapid switching between controls
- Visible responses after a click: DOM changes, URL changes, focus changes, form state changes, and scrolling
- Clicks on disabled controls, clicks intercepted by overlays, and near misses around controls
- Interaction pauses and timeouts
- Pointer speed, path tortuosity, direction changes, jitter, and hover duration
- Input deletion/re-entry, form submissions, and native validation
- Visible error messages, script errors, resource failures, long tasks, and offline state
- Scroll depth, scroll reversals, and bottom-of-page hits

Results contain four problem dimensions and one engagement reference score:

| State | Description |
| --- | --- |
| `confusion` | Unclear target, hesitation, misclicks, or repeated input corrections |
| `frustration` | Rapid repeated clicks, rage clicking, or clicks without feedback |
| `lost` | Repeated scrolling, long pauses, or no apparent next step |
| `blocked` | Disabled controls, overlays, validation failures, network or script errors |
| `engaged` | Engagement reference score; not a problem state |

## Requirements

- A modern browser with `class`, `const`, `let`, `WeakMap`, and `MutationObserver`
- `PointerEvent` is preferred; the library falls back to `mousemove` and `touchmove`
- No third-party dependencies
- Works as a standard `<script>` or through CommonJS `require`; auto-initialization is skipped in Node

File layout:

```text
v2.js
demo.html       # optional demo
README.md
README.en.md
```

## Integration

### Add the Script

```html
<script src="https://vilinkostudio.github.io/VISUPOA/api/v2.js"></script>
```

The script initializes after the DOM is ready and produces a result every 1,500 ms by default.

### Subscribe to Results

```html
<script>
  VISUPOA.on('update', function (result) {
    if (result.warmingUp) return;

    if (result.scores.blocked >= 0.65) {
      // Handle the case in application code
    }
  });
</script>
```

`update` fires after every sample and is suitable for application-defined thresholds. To react only to stable state changes, listen for `statechange` or `trigger`.

`scores` are continuous values between 0 and 1. Thresholds should be based on the page type, product goals, and production samples.

## Initialization

### Automatic Initialization

By default, the script calls `VISUPOA.init()` after the DOM is ready. If the script is inserted after the page has loaded, initialization happens immediately.

To disable auto-initialization:

```html
<script>
  window.__USER_SENSE_AUTO__ = false;
</script>
<script src="v2.js"></script>
```

Alternatively, set the configuration to `false`:

```html
<script>
  window.VISUPOAConfig = false;
</script>
```

Then initialize manually:

```js
VISUPOA.init({
  interval: 1500,
  windowMs: 12000
});
```

### Configuration Before Initialization

```html
<script>
  window.VISUPOAConfig = {
    interval: 2000,
    windowMs: 15000,
    onUpdate: function (result) {
      // Optional: use this callback in addition to, or instead of, the update event
    }
  };
</script>
<script src="v2.js"></script>
```

`VISUPOA.init(config)` can also be called at runtime. Calling it again destroys the current instance and clears registered event listeners.

## Demo

[`demo.html`](demo.html) is a no-backend government-service demo used to observe VISUPOA output in a complex interaction flow.

Place `demo.html` and `v2.js` in the same directory and open the page directly in a browser. The page does not connect to a backend or generate real business data.

The demo simulates a public rental housing eligibility application and contains deliberately awkward interaction paths:

- The "Apply online" button at the top is unavailable; the actual entry point is in the sidebar
- The "Next" button at the bottom of the instructions is permanently unavailable
- The sidebar entry is covered by a system maintenance notice
- The form requires clicking a small "Save draft" control before the bottom "Next" button becomes available
- Validation failures are not displayed as text; only `aria-invalid` is set
- The first two clicks on "Refresh material list" have no effect
- The "Confirm submit" button at the top of the review step is unavailable; the bottom action requires a commitment checkbox
- The first application submission produces no feedback; the second submission succeeds

The demo does not display any VISUPOA notifications. Clicking the "Debug" button in the lower-right corner opens a floating panel with internal state, scores, key features, reasons, and business event logs.

The debug button and panel both use the `.VISUPOA-debug` class, so VISUPOA ignores clicks and DOM changes in those areas.

## Configuration

Configuration can be supplied through `window.VISUPOAConfig` or `VISUPOA.init(config)`.

| Option | Default | Description |
| --- | ---: | --- |
| `interval` | `1500` | Sampling interval in milliseconds; range 500–10000 |
| `windowMs` | `12000` | Observation window in milliseconds; range 3000–60000 |
| `warmupMs` | `2500` | Session warm-up period; no internal state is triggered |
| `routeWarmupMs` | `1500` | Warm-up period after an SPA route change |
| `interactionTimeoutMs` | `9000` | Interaction pause threshold |
| `responseTimeoutMs` | `2200` | Time to wait for a visible response after a click |
| `hoverHesitationMs` | `1300` | Hover duration after which leaving a control counts as hesitation |
| `rageWindowMs` | `1000` | Rage-click detection window |
| `rageDistance` | `36` | Spatial distance for rage clicks, in pixels |
| `triggerScore` | `0.56` | Internal state trigger threshold |
| `exitScore` | `0.36` | Internal state exit threshold |
| `triggerAfter` | `2` | Consecutive samples above the threshold before triggering |
| `resolveAfter` | `2` | Consecutive samples below the exit threshold before ending |
| `cooldownMs` | `20000` | Cooldown before the same state can trigger again |
| `maxPathPoints` | `600` | Maximum cached trajectory points |
| `maxClicks` | `160` | Maximum cached click records |
| `maxEvents` | `200` | Maximum cached input events |
| `sections` | `[]` | Section dwell-time configuration |
| `trackRoute` | `true` | Whether to observe SPA route changes |
| `collect` | See below | Collection toggles |
| `onUpdate` | `null` | Callback after each sample |
| `onStateChange` | `null` | Callback when the internal stable state changes |
| `onTrigger` | `null` | Callback when a new internal problem episode begins |

### collect

```js
VISUPOA.init({
  collect: {
    pointer: true,
    clicks: true,
    scroll: true,
    input: true,
    errors: true,
    performance: true,
    resourceErrors: true
  }
});
```

| Field | Description |
| --- | --- |
| `pointer` | Pointer trajectories and hover hesitation |
| `clicks` | Clicks, response detection, and rage clicks |
| `scroll` | Scroll depth, reversals, and bottom hits |
| `input` | Input, form validation, and submit events |
| `errors` | Visible errors and script errors |
| `performance` | `longtask` entries |
| `resourceErrors` | Same-origin script and stylesheet load failures |

### sections

`sections` tracks the cumulative visible time of specified regions.

```js
VISUPOA.init({
  sections: [
    '#step-1',
    { selector: '#step-2', label: 'Step 2' }
  ]
});
```

Results are available in `features.sectionDwell`, in seconds. The configuration can be updated at runtime:

```js
VISUPOA.setSections([
  { selector: '.checkout-form', label: 'Checkout form' }
]);
```

## API

| Method / Property | Description |
| --- | --- |
| `VISUPOA.init(config?)` | Initialize and start. A second call destroys the previous instance |
| `VISUPOA.destroy()` | Stop collection, remove listeners, timers, observers, and restore history methods |
| `VISUPOA.getState()` | Return the latest result; `null` before the first sample |
| `VISUPOA.getDiagnostics(result?)` | Return a readable multi-line diagnostic report |
| `VISUPOA.getConfig()` | Return a copy of the current configuration |
| `VISUPOA.isRunning()` | Return whether the instance is running |
| `VISUPOA.on(event, handler)` | Subscribe to an event and return the current instance |
| `VISUPOA.off(event, handler)` | Remove an event subscription |
| `VISUPOA.setThresholds(partial)` | Update internal state thresholds |
| `VISUPOA.setSections(list)` | Update section tracking |
| `VISUPOA.STATES` | Array of problem states |
| `VISUPOA.VERSION` | Current version |

### getConfig

Returns a shallow configuration copy. `collect` and `sections` are copied one level deep, but objects inside `sections` still reference the internal configuration.

### setThresholds

Updates the internal state parameters at runtime. It does not change how `scores` are calculated.

```js
VISUPOA.setThresholds({
  triggerScore: 0.62,
  exitScore: 0.38,
  triggerAfter: 3,
  resolveAfter: 2,
  cooldownMs: 30000,
  interactionTimeoutMs: 10000,
  responseTimeoutMs: 2500,
  rageWindowMs: 1200,
  rageDistance: 40,
  hoverHesitationMs: 1500
});
```

If the application applies its own thresholds to `scores`, this method can be omitted.

## Events

| Event | When It Fires | Description |
| --- | --- | --- |
| `update` | After every sample | Returns the full result; suitable for application thresholds |
| `statechange` | When the internal stable state changes | Values: `neutral`, `confusion`, `frustration`, `lost`, `blocked` |
| `trigger` | When a new internal problem episode begins | Fires once per episode; does not mean a notification was shown |

## Result

`update`, `getState()`, and `onUpdate` return the same structure:

```js
{
  version: '2.0.0',
  features: { ... },
  scores: {
    confusion: 0,
    frustration: 0,
    lost: 0,
    blocked: 0,
    engaged: 0
  },
  rawScores: { ... },
  dominant: 'neutral',
  activeState: null,
  candidateState: null,
  confidence: 0,
  triggered: false,
  newEpisode: false,
  justEnded: false,
  episodeId: 0,
  activeSinceSec: 0,
  warmingUp: true,
  reasons: [],
  activeReasons: [],
  timestamp: 1730000000000
}
```

### Top-Level Fields

| Field | Description |
| --- | --- |
| `scores` | Smoothed scores from 0 to 1 |
| `rawScores` | Unsmoothed scores for debugging |
| `dominant` | Current internal state; `neutral` when nothing is active |
| `activeState` | Currently active problem state, or `null` |
| `candidateState` | Highest-scoring state that meets the internal threshold |
| `confidence` | Score for the active or candidate state; not a probability |
| `triggered` | Whether an internal problem episode is active |
| `newEpisode` | Whether this sample started a new episode |
| `justEnded` | Whether this sample ended an episode |
| `episodeId` | Internal problem episode number |
| `activeSinceSec` | Duration of the current episode in seconds |
| `warmingUp` | Whether the library is in its warm-up period |
| `reasons` | All evidence matched in this sample |
| `activeReasons` | Evidence for the active state |
| `timestamp` | Sample timestamp |

### features

#### Trajectory

| Field | Description |
| --- | --- |
| `speed` | Average pointer speed, px/s |
| `pathLength` | Total trajectory length, px |
| `tortuosity` | Path tortuosity |
| `directionChanges` | Number of direction changes |
| `reversals` | Number of reversals |
| `jitter` | Speed jitter coefficient |
| `curvature` | Mean turn angle |
| `chaosScore` | Trajectory chaos score, 0–1 |
| `pathEfficiency` | Path efficiency; closer to 1 is more direct |
| `stillRatio` | Share of time spent moving slowly |
| `mouseSamples` | Mouse sample count |
| `touchSamples` | Touch sample count |
| `pointerSamples` | Total pointer sample count |

#### Clicks and Controls

| Field | Description |
| --- | --- |
| `clickCount` | Clicks within the window |
| `clickRate` | Overall click rate, clicks/second |
| `controlClicks` | Clicks on interactive controls |
| `controlClickRate` | Control click rate, clicks/second |
| `distinctControlTargets` | Number of distinct controls clicked |
| `clickDispersion` | Click-position dispersion, px |
| `repeatClickRatio` | Share of repeated clicks near the same location |
| `rapidTargetSwitches` | Rapid switches between controls |
| `misclickRate` | Share of clicks outside interactive areas |
| `misclicks` | Clicks outside interactive areas |
| `coveredClicks` | Clicks intercepted by an overlay |
| `nearMissClicks` | Clicks near, but not on, a control |
| `rageClicks` | Number of rage-click episodes |
| `deadClicks` | Clicks with no perceivable response |
| `deadClickRate` | Share of dead clicks among trackable clicks |
| `disabledAttempts` | Attempts to use disabled controls |
| `hoverHesitations` | Hovers followed by leaving without clicking |
| `waitingSec` | Longest wait for an unresolved click |
| `unresolvedClicks` | Clicks still waiting for a response |

#### Input and Forms

| Field | Description |
| --- | --- |
| `inputActivity` | Number of input events |
| `editChurn` | Share of deletions and clearing |
| `submitCount` | Form submission count |
| `invalidEvents` | Native validation failure events |
| `validationSignals` | Total form-validation signals |

#### Scrolling

| Field | Description |
| --- | --- |
| `scrollDepth` | Current scroll depth, 0–1 |
| `maxScrollDepth` | Maximum scroll depth in the window |
| `scrollBackForth` | Whether scrolling repeatedly reversed |
| `scrollReversals` | Number of scroll direction reversals |
| `bottomHits` | Number of bottom-of-page hits |
| `scrollEventCount` | Number of scroll samples |

#### Time and Page State

| Field | Description |
| --- | --- |
| `idleSec` | Seconds since the last meaningful interaction |
| `pointerIdleSec` | Seconds since the last pointer movement |
| `interactionTimedOut` | Whether `interactionTimeoutMs` was exceeded |
| `sessionSec` | Current session duration |
| `routeAgeSec` | Current route duration |
| `routeChanges` | Number of route changes |
| `hiddenSec` | Total time the page was hidden |
| `offline` | Whether the browser is offline |
| `modalOpen` | Whether a visible modal is present |

#### Errors and Performance

| Field | Description |
| --- | --- |
| `errorSignals` | Number of visible error messages |
| `validationErrors` | Number of visible validation errors |
| `technicalErrors` | Technical, network, or loading error messages |
| `notFoundErrors` | No-results messages |
| `alertErrors` | Generic alert messages |
| `runtimeErrors` | Runtime script errors |
| `resourceErrors` | Same-origin resource load failures |
| `errorAgeSec` | Seconds since the latest error |
| `lastErrorKind` | Latest error type |
| `longTaskCount` | Number of long tasks |
| `maxLongTask` | Longest task duration, ms |

#### Other

| Field | Description |
| --- | --- |
| `inputMode` | Most recent input method |
| `sectionDwell` | Cumulative visible time per section, in seconds |

## Thresholds

`scores` are weighted, smoothed behavioral evidence. They are not probabilities and do not represent user satisfaction. Thresholds should be adjusted for the page type and business samples.

A typical integration:

1. Check `warmingUp` and avoid notifications during warm-up.
2. Read the relevant values from `scores`.
3. Apply application-specific thresholds.
4. Add a cooldown so the same issue is not handled on every sample.
5. Record when a user dismisses a notification and suppress it for a reasonable period.

The following thresholds are examples only:

```js
const thresholds = {
  blocked: 0.65,
  frustration: 0.68,
  confusion: 0.65,
  lost: 0.62
};
```

## Examples

### Custom Notification with Cooldown

```html
<script src="v2.js"></script>
<script>
  (function () {
    let lastShownAt = 0;
    const cooldown = 30000;

    const thresholds = {
      blocked: 0.68,
      frustration: 0.70,
      confusion: 0.66,
      lost: 0.62
    };

    function showHelp(type, result) {
      // Implement application UI here
    }

    VISUPOA.on('update', function (result) {
      if (result.warmingUp) return;

      const now = Date.now();
      if (now - lastShownAt < cooldown) return;

      let type = null;
      if (result.scores.blocked >= thresholds.blocked) {
        type = 'blocked';
      } else if (result.scores.frustration >= thresholds.frustration) {
        type = 'frustration';
      } else if (result.scores.confusion >= thresholds.confusion) {
        type = 'confusion';
      } else if (result.scores.lost >= thresholds.lost) {
        type = 'lost';
      }

      if (!type) return;

      lastShownAt = now;
      showHelp(type, result);
    });
  })();
</script>
```

### Initialize Only on Specific Pages

```html
<script>
  window.__USER_SENSE_AUTO__ = false;
</script>
<script src="v2.js"></script>
<script>
  if (location.pathname.startsWith('/checkout')) {
    VISUPOA.on('update', function (result) {
      // Process checkout-page data only
    });
    VISUPOA.init({ interval: 1500 });
  }
</script>
```

### Debugging

```js
const debug = new URLSearchParams(location.search).has('VISUPOA_debug');

if (debug) {
  VISUPOA.on('update', function (result) {
    console.log(VISUPOA.getDiagnostics(result));
    console.table(result.scores);
  });
}
```

`getDiagnostics()` prints internal state, scores, key features, and reasons. For structured data, use `getState()`.

### Component Lifecycle

```js
function onVISUPOAUpdate(result) {
  // Application logic
}

VISUPOA.on('update', onVISUPOAUpdate);

// On component unmount
VISUPOA.off('update', onVISUPOAUpdate);
```

If one assessment covers the entire page, subscribe once at the application entry point rather than in every component.

## Privacy and Performance

### Data Handling

- No network requests
- No `localStorage`, `sessionStorage`, or cookies
- Input values are not read; only input length is recorded
- Error message text is used locally and is not included in public result fields
- Behavioral data is held in memory and subject to cache limits
- Data is lost on page reload or after `destroy()`

### Performance

- Trajectory, click, input, scroll, and error records are capped
- Pointer movement is sampled at a minimum interval
- Assessment pauses while the page is hidden
- `MutationObserver` watches only required attributes instead of polling the full page
- Unused collection categories can be disabled through `collect`

On complex pages, start with the default configuration, measure performance, and disable collection categories as needed.

### SPA Routing

The library listens for `pushState`, `replaceState`, `popstate`, and `hashchange`. After a route change, data from the previous route is cleared and the assessment state is reset.

`pushState` and `replaceState` are wrapped temporarily and restored by `destroy()`.

## Known Limitations

- Assessment is heuristic, not a definitive diagnosis.
- Cross-origin iframe content cannot be observed.
- Content inside a closed shadow root cannot be observed. Clicks in open shadow roots can usually be captured through the event path, but internal error messages may not be discovered.
- Canvas, WebGL, off-page navigation, and native browser dialogs may not provide DOM response evidence.
- Dead-click detection relies on perceivable responses. Background requests or purely local state changes may produce false positives.
- Warm-up periods apply after initial load and SPA route changes.
- Notification frequency, dismissal state, user opt-out, and cross-page deduplication are the application's responsibility.
