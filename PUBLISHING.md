# Publishing

Each store needs its first version by hand. After that, a version tag sends updates.

Text for the forms is in [store/listing.md](store/listing.md), and the pictures are in [`store/`](store).

## Before the first submission

1. Check the name and the ids. After the first submission you cannot change the Firefox id in `scripts/targets.mjs` or the Safari bundle id in `scripts/safari.sh`.
2. Use the extension on the real claude.ai for a day, in each browser that you publish for.
3. Set the version, for example with `npm version 1.0.0`.
4. Run `npm run package`. The files for the stores are in `artifacts/`.

## Firefox

Cost: none.

There are two ways to publish:

- **Unlisted:** Mozilla signs the file and you share it yourself. There is no public page.
- **Listed:** The extension has a public page on addons.mozilla.org, and updates by itself.

First version:

1. Sign in at https://addons.mozilla.org/developers/ with a Mozilla account.
2. Select **Submit a New Add-on**.
3. Select **On this site** for listed, or **On your own** for unlisted.
4. Upload `busy-critters-firefox-<version>.zip`. For compatibility, select **Firefox** only. Nobody has tested the extension on Android.
5. When you are asked about source code, select **Yes** and upload `busy-critters-source-<version>.zip`. It is necessary because esbuild bundles the code.
6. For listed, complete the description from `store/listing.md`.
7. Submit the version.
8. For unlisted, wait for the email, then download the signed file from the version page.

Automatic updates:

1. Make API credentials at https://addons.mozilla.org/developers/addon/api/key/.
2. In the GitHub repository, open **Settings > Secrets and variables > Actions**.
3. Add the secrets `AMO_API_KEY` (JWT issuer) and `AMO_API_SECRET` (JWT secret).
4. Add the variable `PUBLISH_FIREFOX` with the value `listed` or `unlisted`.

With `unlisted`, the signed `.xpi` file is added to the GitHub release.

## Chrome Web Store

Cost: a registration fee of US$5, one time. The Google account must have 2-step verification.

First version:

1. Register at https://chrome.google.com/webstore/devconsole. You cannot change the email address of the account later.
2. Select **Add new item** and upload `busy-critters-chromium-<version>.zip`.
3. On **Store listing**, add the text and at least one screenshot from `store/`.
4. On **Privacy**, copy the answers from `store/listing.md`. The privacy policy is necessary, because the extension reads a website, even though it does so only on the computer.
5. On **Distribution**, select the visibility and the countries.
6. Select **Submit for review**.

Automatic updates:

1. In the [Google Cloud console](https://console.cloud.google.com), make a project and enable the **Chrome Web Store API**.
2. Make a service account. It needs no roles.
3. In the Chrome developer dashboard, open **Account** and add the email address of the service account.
4. Make a JSON key for the service account.
5. In GitHub, add the full JSON text as the secret `CHROME_SERVICE_ACCOUNT`. Then delete the file.
6. Add the variables `CHROME_PUBLISHER_ID` (from **Publisher > Settings**) and `CHROME_EXTENSION_ID` (from the **Package** tab).
7. Add the variable `PUBLISH_CHROME` with the value `true`.

## Microsoft Edge

Edge can also install from the Chrome Web Store, so this store is optional. Microsoft's guide lists no fee.

First version:

1. Register in [Partner Center](https://partner.microsoft.com/dashboard/microsoftedge/) for the Edge programme.
2. Make a new extension and upload `busy-critters-chromium-<version>.zip`.
3. Complete **Availability**, **Properties**, **Privacy** and **Store listings** from `store/listing.md`.
4. Select **Publish**. The review can take up to seven business days.

Automatic updates:

1. In Partner Center, open the **Publish API** page and select **Create API credentials**.
2. In GitHub, add the secrets `EDGE_CLIENT_ID` and `EDGE_API_KEY`.
3. Add the variable `EDGE_PRODUCT_ID`.
4. Add the variable `PUBLISH_EDGE` with the value `true`.

The API key has an expiry date. Replace it before then.

## Safari

Safari is experimental. Until version 1.0, the pipeline builds the app only when you start the `CI` workflow by hand: open **Actions > CI**, then select **Run workflow**. Nobody has tested the extension in Safari yet. Apple's packager warns that it does not know the `world` setting in the manifest, although MDN lists it for Safari 18. Without it, the critter follows only the stop button. Test this before you submit.

Cost: membership of the Apple Developer Program, US$99 for each year. You do not need a Mac.

1. Enrol at https://developer.apple.com/programs/enroll/.
2. In [App Store Connect](https://appstoreconnect.apple.com), open **Apps**, select **+**, then **New App**.
3. Select macOS, iOS or both. Use the bundle id `io.github.thesingularis.Busy-Critters`.
4. Open **Users and Access > Xcode Cloud > Safari Web Extension Packager** and select **Upload**.
5. Upload `busy-critters-safari-<version>.zip`.
6. When the build is ready, test it with TestFlight.
7. Open the app, add the build and the store text, and submit it for review.

There is no automatic upload for Safari here. Do steps 4 to 7 for each version.

## Send an update

1. On `main`, add a section for the new version to `CHANGELOG.md`, for example `## 0.3.0`. Commit it.
2. Run `npm version patch`, `minor` or `major`. This sets the version, commits it and makes the tag.
3. Run `git push --follow-tags`.
4. Look at the `Release` workflow in the **Actions** tab.

The workflow tests the version and makes a GitHub release with a ZIP file for each browser. Then it sends the version to each store that is connected. The text from `CHANGELOG.md` goes on the GitHub release and on the Firefox page.

### Rules

- Only a version tag makes a release. A push to `main` without a tag does not.
- The tag is `v` and the version in `package.json`, for example `v0.3.0`. The tagged commit must be on `main`.
- `CHANGELOG.md` must have a section for the version. If not, `npm version` stops before it makes a tag.
- Use `patch` for a fix, `minor` for a new character, animation or setting, and `major` for a change that breaks something for users.
- Use each version number one time. Do not move or delete a tag after you push it.
- Do not tag a version that you uploaded to a store by hand after you connect that store. The store refuses the same version again.

Each store can review an update before users get it. If a store refuses a version, correct it and use a new version number.
