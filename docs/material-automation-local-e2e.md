# Material Automation local real-Feishu session

The local session uses the real Production source and one exclusive Feishu callback destination. Never run a local business test until the Feishu Request URL points to the development URL and `npm run material-automation:ready` reports `READY`.

## Start

1. Confirm `worker/.dev.vars` contains the existing Feishu event Encrypt Key and Verification Token. Never regenerate or commit them.
2. Run `npm run material-automation:dev`.
3. Run `npm run material-automation:ready` in another terminal.
4. Open `http://127.0.0.1:5501/#material-production/maintenance`.

The development callback URL is:

`https://material-automation-dev.alger.page/api/material-control/production-automation/events/feishu`

Only this path is exposed by the tunnel. Other paths return HTTP 404.

## Stop

Press Control-C in the session terminal. The launcher stops the tunnel first, then the callback ingress, frontend, and Worker. Verify ports 5501, 8787, and 8788 are free.

If Feishu still points to the development URL, event delivery is offline after shutdown. It does not fall back to production.

## Return callback ownership to production

1. Stop new Production record edits.
2. Confirm the local pending wait count is zero.
3. Confirm no local processing remains.
4. Restore the Feishu Request URL to `https://api.alger.page/api/material-control/production-automation/events/feishu`.
5. Complete Feishu URL verification.
6. Establish production starting points using the separately approved activation sequence. Restoring the URL alone does not make production automation operational.
7. Verify production readiness before stopping the local session.
