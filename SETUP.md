# Turning on bookings and texts

The site runs as a marked preview until every value below exists. Enter them in Vercel, never in chat or in this repository.

1. Storage: Vercel project > Storage > add an Upstash Redis database and connect it. It fills in KV_REST_API_URL and KV_REST_API_TOKEN.
2. Twilio: create the account, buy a local number that can text, and register it for US business texting (A2P 10DLC). Opt-in happens on the booking form; the policy page is /privacy.html.
3. Vercel project > Settings > Environment Variables:
   - TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN
   - TWILIO_FROM: the number as +18475551234, or the Messaging Service SID (starts with MG)
   - OWNER_PHONE: Tanya's mobile
   - CRON_SECRET: any long random text
4. In Twilio, on the number (or its Messaging Service), set incoming messages to POST https://lips-by-tanya.vercel.app/api/sms
5. When registration is approved, set BOOKING_LIVE to 1 and redeploy.
6. Tanya texts HOURS TUE-SAT 10-6 (her real hours) to the number, then makes one test booking.

Tanya's commands: YES, NO, 3:30, FRI 3:30, TODAY, WEEK, PENDING, OFF FRI, OFF FRI 1-3, OPEN SUN 10-4, HOURS, HOURS TUE-SAT 10-6, HOURS MON OFF, CANCEL 22, HELP.

Tests: `node tests/engine.test.js && node tests/api.test.js`
