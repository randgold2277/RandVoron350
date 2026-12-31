# Cloudflare Pages deployment

## 1. Create the Pages project

The folder has now been initialized as a local Git repository. Publish it to GitHub or GitLab first:

1. Create an empty repository on GitHub/GitLab.
2. Add that repository as the remote:

```text
git remote add origin https://github.com/YOUR-ACCOUNT/YOUR-REPOSITORY.git
```

3. Commit the staged files:

```text
git commit -m "Prepare Voron Cloudflare Pages site"
git branch -M main
git push -u origin main
```

Then in Cloudflare:

1. Open **Compute → Workers & Pages**.
2. Select **Create application**.
3. Select **Pages**.
4. Choose **Connect to Git**.
5. Select the repository containing this folder.

Do not use **Upload assets / Drag and drop**. That workflow supports only static files and will not deploy this project's `functions/` directory, so photo and sync endpoints will fail.

## 2. Build configuration

- Framework preset: `None`
- Build command: `npm run cloudflare:build`
- Deploy command: `npm run cloudflare:deploy`
- In the newer UI with no Output directory field, the deploy script passes `dist` directly:
  `npx wrangler pages deploy dist --project-name=randvoron350`
- Deploy the entire repository, including `functions/api` and `functions/package.json`.
- Do not use the drag-and-drop uploader shown in the Cloudflare dashboard.

The build wrapper copies the deployable site into `dist` and deliberately omits the root `package.json`, which prevents Cloudflare Pages from mistaking this project for a Workers deployment. The `functions/package.json` remains inside `dist/functions`.

If Cloudflare reports missing API-token credentials, add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as encrypted build-environment secrets. The token needs **Cloudflare Pages: Edit** permission. These are deployment credentials only and must not be added to browser code.

## 3. Add KV for shared project syncing

Open **Workers & Pages → KV → Create namespace** and name it something like `voron-project-state`.

In the Pages project, open **Settings → Bindings → Add → KV namespace** and bind it as:

```text
PROJECT_STATE_KV
```

Apply the binding to both Production and Preview.

KV stores only the small project JSON record (hierarchy, notes, tracker values, photo references, aliases, tags, and whiteboard state). It does not store photo binaries.

## 4. Connect Cloudinary

In Cloudinary, open **Settings → API Keys / Product environment credentials** and copy the Cloud Name, API Key, and API Secret.

Add these under the Pages project’s **Settings → Environment variables**:

```text
CLOUDINARY_CLOUD_NAME
CLOUDINARY_API_KEY
CLOUDINARY_API_SECRET
PHOTOS_UPLOAD_PASSWORD
```

Optional:

```text
CLOUDINARY_FOLDER=voron-website/photos
PHOTOS_TOKEN_SECRET=<independent random secret>
```

Mark `CLOUDINARY_API_SECRET`, `PHOTOS_UPLOAD_PASSWORD`, and `PHOTOS_TOKEN_SECRET` as encrypted secrets. Apply them to Production and Preview.

Do **not** create an unsigned Cloudinary upload preset. The website requests a signed direct-upload configuration from `/api/photos`, so the API secret stays server-side while the image bytes go directly to Cloudinary.

## 5. Redeploy

After adding the binding and variables, open **Deployments → Retry deployment / Create deployment**. A redeploy is required for Functions to receive the new settings.

## API compatibility

The frontend uses:

```text
/api/photos
/api/project-state
```

Cloudflare serves these with Pages Functions.

## 6. First publish

1. Deploy once to create the Pages project.
2. Add the KV binding and environment secrets.
3. Redeploy.
4. Open Photos and authorize with the shared photo/sync password.
5. Make one small protected edit to initialize the shared project record.

If an older Cloudinary project-state JSON exists, the first KV read automatically imports it before serving the project.

The shared JSON record is stored in KV. Cloudinary remains the photo-file and photo-metadata host, and no existing photo links need to move.

## Why Cloudinary owns photo binaries

The Pages deployment should not grow every time someone uploads a photo. The browser requests a short-lived signed upload configuration from `/api/photos`, uploads the image directly to Cloudinary, and stores only the resulting URL/public ID in project state.

This keeps the deployed static site small while Cloudinary handles:

- Photo binaries and optimized delivery
- Transformations and thumbnails
- Public IDs, aliases, and tags
- Permanent photo deletion

The Cloudflare Pages Function never receives the full image body.

## Why KV owns shared project JSON

A static frontend cannot persist one editor's changes for every other browser. `/api/project-state` provides the shared write/read boundary:

- Editors authorize through the shared photo/sync session.
- Pages Functions validate the signed token and revision.
- The small project JSON record is stored in the `PROJECT_STATE_KV` binding.
- Viewers poll the shared record and refresh on tab focus.

For a group of five editors and occasional viewers, Cloudflare Workers KV's free request and storage allowance is comfortably above the expected use. The current frontend uses 60-second viewer polling to avoid unnecessary request usage.
