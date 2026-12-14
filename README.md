# Activity Tracker — Focus, Watch & Calendar Analytics

A Chrome Manifest V3 extension for tracking active browser time and video watch activity, sending priority-based suggestions, notifications, and calendar-wise analytics via a local Java 17 + Hive DB backend (`http://127.0.0.1:48200/api`) with offline queue fallback.

## Features

- **Browser & Video Watch Tracking:** Tracks active tabs, domain usage, idle/focus state, and video playback across platforms including YouTube, Udemy, Coursera, Twitch, Netflix, Vimeo, Hotstar, and Prime Video.
- **Focus Mode, Goals & Priority Rules:** Configure domain priority rules, toggle Focus Mode or Pause Tracking from the popup, and track daily focus score and goal progress.
- **Priority Alerts & Assistant Insights:** Receives priority-tagged browser notifications (`HIGH`, `MEDIUM`, `LOW`) and interactive Q&A insights when connected to the local backend.
- **Calendar & Range Analytics:** Full-tab options dashboard (`analytics/analytics.html`) showing monthly calendar heatmaps/KPIs, watch stats, focus streaks, and CSV export.
- **Offline Fallback Queue:** Buffers heartbeat events in `chrome.storage.local` (up to 1,000 events) whenever the local backend is offline and syncs automatically once back online.
- **Built-in Debug Console:** Runtime inspection page (`debug/debug.html`) for probing backend health, viewing extension state, simulating activity, flushing queued events, and seeding/resetting test data.

## Project Structure

```text
activity-tracker-extension/
├── manifest.json                 # Chrome Extension Manifest V3 configuration
├── background/
│   └── service-worker.js         # Tab/idle tracking, heartbeat alarms, offline queue & notifications
├── content/
│   └── media-tracker.js          # Extracts active video metadata (title, platform, channel)
├── popup/
│   ├── popup.html                # Extension popup UI (Home, Alerts, Rules)
│   ├── popup.css
│   └── popup.js
├── analytics/
│   ├── analytics.html            # Calendar & monthly analytics dashboard (options UI)
│   ├── analytics.css
│   └── analytics.js
├── debug/
│   ├── debug.html                # Live state & backend debug tools
│   ├── debug.css
│   └── debug.js
├── shared/
│   ├── api.js                    # REST client for http://127.0.0.1:48200/api
│   ├── formatters.js
│   └── theme.css
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

## Loading the Extension in Chrome

1. Open `chrome://extensions` in Google Chrome.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select this repository folder (containing `manifest.json`).
4. Ensure your local Java 17 backend is running on `http://127.0.0.1:48200` for full sync, analytics, and assistant insights (the extension also tracks locally offline when the backend is stopped).
