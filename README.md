# WHOOP Fitness Dashboard

A static, mobile-friendly WHOOP dashboard. The current starter version accepts a JSON file and processes it entirely in your browser.

## Privacy
- No WHOOP credentials are stored in this repository.
- Imported JSON is kept in browser local storage on the device you use.
- Do not put personal WHOOP exports, tokens, or health data in this public repository.
- The published site is public. Imported data is not published or transmitted by the page.

## Import format
Create a JSON file shaped like this:

```json
{
  "daily": [
    {
      "date": "2026-12-22",
      "recovery": 60,
      "hrv": 24.7,
      "rhr": 70,
      "sleepHours": 6.9,
      "sleepPerformance": 82,
      "strain": 12.8,
      "weight": 80.8
    }
  ],
  "workouts": [
    { "date": "2026-12-22", "activity": "Pickleball", "durationMinutes": 85, "strain": 12.8 }
  ]
}
```

## Deploy
The GitHub Actions workflow in `.github/workflows/deploy.yml` publishes the site to GitHub Pages after each push to `main`.

In GitHub, open **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions** if it is not already selected.

## Direct WHOOP sync
This starter intentionally does not include OAuth tokens or a backend. Direct daily WHOOP sync needs a secure server-side integration and WHOOP API credentials; never add these to frontend code or a public repository.
