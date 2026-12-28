# GCP deployment (Compute Engine, single VM)

## 1. Choose infrastructure
Use a single VM with Linux (for example Ubuntu LTS), sufficient RAM/CPU for Node and media requests, an attached persistent disk for SQLite, reserved external IP and Artifact Registry. Region should be selected based on your user location and cost (for India, evaluate Mumbai/Delhi). Review GCP pricing and budget alerts before creating anything; this guide does not authorize spend. A single VM is intentionally simple, not high availability. For scaling/multiple replicas, move to a supported managed DB and object storage first.

## 2. Google Cloud configuration
Create/select a project and enable Compute Engine, Artifact Registry, IAM Credentials, Security Token Service, Cloud Resource Manager and IAP APIs. Use a private Docker repository in Artifact Registry. Give the VM service account only Artifact Registry Reader and necessary logging permissions. Use an access scope that permits the Artifact Registry API. Restrict inbound firewall to HTTP/HTTPS and IAP SSH (Google IAP TCP forwarding range), not a public SSH port. Enable OS Login; configure IAP access for the deployment principal. Follow the official documentation:
- https://docs.cloud.google.com/compute/docs/containers/deploying-containers
- https://docs.cloud.google.com/artifact-registry/docs/integrate-compute
- https://docs.cloud.google.com/iap/docs/using-tcp-forwarding
- https://docs.cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines

Install Docker and curl on the VM using supported vendor packages. Configure root Docker authentication to the regional Artifact Registry using the VM's service account, e.g. `sudo gcloud auth configure-docker REGION-docker.pkg.dev` after installing the Cloud SDK. Do not put registry passwords in the repository.

Mount a **new dedicated** persistent disk at `/opt/sql-academy/persist`, configure fstab using its UUID, and verify the mount survives a reboot. Never format any disk with existing data. Create `/opt/sql-academy`, install `deploy/deploy.sh` there as root-owned executable and create a root-owned text file `allowed-image-prefix` containing exactly your approved image prefix:
```
REGION-docker.pkg.dev/PROJECT_ID/REPOSITORY/sql-academy
```
Use a read-only protected runtime environment file, permission 0600, at `/opt/sql-academy/.env`; start from .env.example. In this configuration the deploy script checks the disk mount and image allowlist, saves a database snapshot before update, and restarts the previous container if the new one fails health checks. For database corruption or incompatible schema, review the snapshot before manual restore; do not overwrite new customer/payment records automatically.

## 3. GitHub variables and OIDC
Make the GitHub repo private. Create a GitHub environment called `production`, restrict deployments to main, require reviewer approval if available. Set repository/environment variables:
- GCP_PROJECT_ID
- GCP_REGION
- GCP_ZONE
- GCP_INSTANCE
- GCP_ARTIFACT_REPOSITORY
- GCP_WORKLOAD_IDENTITY_PROVIDER (full projects/.../providers/... identifier)
- GCP_DEPLOY_SERVICE_ACCOUNT (service account email)

Set up a Google Workload Identity Pool & GitHub OIDC provider with a condition restricted to your **specific repository and main branch**. Use a dedicated deployment service account with Artifact Registry Writer on the specific repo, necessary OS Login/IAP/Compute access to the specific VM, and Workload Identity User binding for the trusted repository principal. Review least-privilege IAM against your actual project. Do not use broad project Owner or JSON access keys. See:
- https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-google-cloud-platform
- https://github.com/google-github-actions/auth
- https://github.com/google-github-actions/setup-gcloud

Run CI from GitHub Actions. When it passes and the VM is ready, manually run Deploy SQL Academy to GCP VM on main. The action builds/validates, pushes the image tagged with commit SHA, resolves its immutable digest and invokes the VM script over IAP. Never copy credentials into workflow YAML.

## 4. Pre-domain preview
Set `PUBLIC_ORIGIN=http://YOUR_VM_IP` and `ALLOW_HTTP_PREVIEW=yes`, leave Google and Razorpay credentials blank. Caddy can use `deploy/Caddyfile.preview` to reverse proxy port 80 to localhost:8080. In this mode only free course content/public pages should be tested; never enter account or payment secrets over HTTP.

## 5. GoDaddy DNS and HTTPS
Purchase the domain and point its A record to the VM's reserved external IPv4. Add www CNAME to the apex if you intend to use www; ensure both hostnames are covered if both are served. Remove conflicting old records only after checking they are not used for email or another service. Install Caddy using its official instructions (https://caddyserver.com/docs/install), set the purchased hostname in the Caddyfile, allow TCP 80 and 443, and test its automatic HTTPS. Set `PUBLIC_ORIGIN=https://YOUR_DOMAIN` and remove `ALLOW_HTTP_PREVIEW=yes`. Restart using the same immutable image (after changing the root-only env file). Only after HTTPS is working configure provider credentials.

## 6. Google authentication
In Google Cloud Console configure OAuth consent, create a Web application OAuth client, add the exact callback URI:
```
https://YOUR_DOMAIN/auth/google/callback
```
Use the client ID and secret only in your VM's root-only .env. Set SESSION_SECRET to a newly generated cryptographic value (e.g. openssl rand -hex 32) and ADMIN_EMAIL to your verified owner Google email. Do not send keys in chat or store them in Git. Sign in as actual owner and another consenting test learner; confirm private progress and sessions remain isolated. The portable OAuth flow is different from original ChatGPT site identity and has not been tested with real OAuth client credentials.

## 7. Razorpay approval and tests
Before approval, confirm public pricing, support information and accurate merchant/legal contact, privacy, terms, digital service delivery, cancellation/refund policies. The existing draft policy pages have not received legal/merchant approval. See https://razorpay.com/docs/payments/dashboard/account-settings.
- In Razorpay TEST mode, create monthly plans ₹99 (9900 paise) and ₹299 (29900 paise), separate plan IDs.
- Set TEST provider key ID, secret, plan IDs and webhook signing secret in root-only VM env. Set RAZORPAY_SUBSCRIPTIONS_MODE=test and RAZORPAY_LIVE_APPROVED=no. Test checkout as owner only.
- Set webhook URL `https://YOUR_DOMAIN/api/subscriptions/webhook`, subscription and refund lifecycle events, and matching unique webhook secret. Confirm raw HMAC, failed payments, renewal, cancellation and expiry with test invoices.
- Submit your new domain and required business/policy URLs for Razorpay approval; do not run real payments until authorization and full test evidence are confirmed.
- Only after approval: configure LIVE-specific keys and plan IDs, update webhook secret/live events, set mode=live and RAZORPAY_LIVE_APPROVED=yes. A separate test-mode or legacy sandbox checkout cannot grant real access.

## 8. Operations
Check /healthz, free content, signed-in progress, paid content by actual entitlement, API 401 and direct premium asset 402. Monitor CPU, RAM, storage, bandwidth, errors, cost and backups. Take encrypted persistent-disk snapshots; restore into a separate test VM and verify data before production recovery. Keep secrets in a secure secret manager or root-readable runtime configuration. Keep Artifact Registry and GitHub private.
