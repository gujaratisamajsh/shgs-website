# SHGS website

Website for Southern Highlands Gujarati Samaj Inc.

## Current status
- Static website source is in the repository root for GitHub Pages.
- Zeffy checkout remains on Zeffy.
- Live campaign cards are designed to read from a Cloudflare Worker endpoint.
- The Worker and D1 database are separate deployment steps; no Zeffy API key is stored in this repository.

## Publish with GitHub Pages
1. In GitHub, open **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**.
3. Select branch **main** and folder **/(root)**, then Save.
4. GitHub will provide the public Pages URL.

## Zeffy integration setup
See `worker/README.md` for Cloudflare D1, Worker deployment and secret setup.
Do not commit API keys, passwords, donor exports or member personal information.

## Important
The Christmas Family Gathering 2026 Zeffy campaign was previously observed with its General Admission capacity set to zero. Verify that in Zeffy before promoting registrations.
