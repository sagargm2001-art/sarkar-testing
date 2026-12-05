# Service request form → owner's WhatsApp (no redirect)

When this is set up, a visitor fills in the **Service Request Form** on the website and presses **Submit**.
They stay on the website and do not need WhatsApp. The request then:

1. is saved as a row in a Google Sheet (your list of all requests, also on the Google Sheets phone app),
2. arrives on the owner's WhatsApp by itself,
3. can also be emailed to you (optional).

It costs nothing to run. The "backend" is a small Google Apps Script (`Code.gs`, next to this file) that runs in
your own Google account. There is no server to look after.

Until it is set up, the form keeps working the old way: it opens WhatsApp on the visitor's phone.

---

## 1. Choose how the WhatsApp message is sent

Someone has to send the WhatsApp to the owner's number. Pick one:

| | **A. CallMeBot** | **B. Meta WhatsApp Cloud API** (official) |
|---|---|---|
| Set-up time | 5 minutes | about an hour, plus template approval |
| Cost | free | about ₹0.11–0.15 per request (Meta's utility-message rate; check Meta's pricing page) |
| Sender | CallMeBot's own WhatsApp number | a WhatsApp Business number you register with Meta |
| Catch | its free API is for **personal use only** and can be slow or down at times | needs a Meta Business account and a phone number that is **not** already used in the WhatsApp app |

Recommendation: start with **A** to see it working today, then move to **B** for everyday business use.
Every request is saved in the Sheet either way, so none is lost if WhatsApp delivery fails.

### A. CallMeBot (free, for trying out)

1. Open callmebot.com, go to its **WhatsApp API** page and note the bot's phone number shown there
   (it changes from time to time, so always take it from that page).
2. On the owner's phone (98929 20688), save that number as a contact.
3. Send it this WhatsApp message: `I allow callmebot to send me messages`
4. The bot replies with your **API key**. Keep it for step 3 below.

### B. Meta WhatsApp Cloud API (official)

1. Go to developers.facebook.com → **My Apps → Create app** → type **Business**, and add the **WhatsApp** product.
   This also creates (or links) a Meta Business account.
2. Under **WhatsApp → API Setup** you get a test sending number. Note its **Phone number ID**.
   For real use, add your own sending number there: a SIM that is not used in the WhatsApp app.
3. Add the owner's number (98929 20688) as a recipient, if the page asks for it.
4. **Message templates → Create template**:
   - Category **Utility**, name `service_request`, language **English**
   - Body:
     ```
     New service request {{1}} from the website.
     Service: {{2}}
     Name: {{3}}
     Contact number: {{4}}
     Message: {{5}}
     ```
   - Submit it and wait for approval (usually minutes to a few hours).
5. Create a **permanent access token**: Business settings → Users → **System users** → add one → give it the
   app with the `whatsapp_business_messaging` permission → **Generate token**.
   (The token on the API Setup page is only valid for 24 hours.)

---

## 2. Make the Google Sheet and paste the script

1. Sign in to the Google account that should own the requests, and create a new Google Sheet,
   for example "Tuljabhavani – Service requests".
2. In the Sheet: **Extensions → Apps Script**.
3. Delete what is in `Code.gs` and paste in the whole of `tools/request-backend/Code.gs` from this repo. Save (Ctrl+S).

## 3. Add the settings (Script properties)

In Apps Script: **Project Settings** (gear icon) → **Script properties** → **Add script property**.
Add these. The keys and token stay inside your Google account and never appear on the website.

| Property | Value |
|---|---|
| `OWNER_WHATSAPP` | `919892920688` (country code + number, digits only) |
| `WA_PROVIDER` | `callmebot` or `meta` |
| `CALLMEBOT_APIKEY` | the key from step 1A (CallMeBot only) |
| `META_TOKEN` | the permanent token from step 1B (Meta only) |
| `META_PHONE_NUMBER_ID` | the Phone number ID from step 1B (Meta only) |
| `META_TEMPLATE` | optional, default `service_request` |
| `META_TEMPLATE_LANG` | optional, default `en` |
| `NOTIFY_EMAIL` | optional: an email address that also gets every request |

## 4. Test it from the editor

1. In the Apps Script editor, choose **testSetup** in the function list at the top and press **Run**.
2. Google asks for permission the first time. Because this is your own script, it shows "Google hasn't verified
   this app": click **Advanced → Go to … (unsafe) → Allow**.
3. The owner should get a WhatsApp "New service request TE-0001 …", and the Sheet gets a **Requests** tab with the
   test row. If the WhatsApp did not come, the **WhatsApp** column says why (for example `not set up (CALLMEBOT_APIKEY)`
   or `failed: meta 401 …`).

## 5. Publish it as a web app

1. **Deploy → New deployment** → gear → **Web app**.
2. **Execute as: Me**, **Who has access: Anyone** (website visitors are not signed in to Google).
3. **Deploy**, then copy the **Web app URL**. It looks like `https://script.google.com/macros/s/…/exec`.
4. Open that URL in a browser: it should show `{"ok":true,"app":"service-request",...}`.

## 6. Connect the website

1. In `src/data/site.json` set `"requestEndpoint": "https://script.google.com/macros/s/…/exec"`.
2. `node build.mjs && node tools/check.mjs`, then commit and push.
   The build adds the Google addresses to the site's Content-Security-Policy by itself.
3. On the live site, send one real request from a phone and check that the WhatsApp arrives.

---

## Good to know

- **Changing Code.gs later:** after saving, go to **Deploy → Manage deployments → ✏️ → Version: New version → Deploy**.
  Otherwise the old code keeps running. The URL stays the same.
- **Spam protection:** a hidden field catches simple bots. Also, one number can send at most 3 requests per
  10 minutes, and 60 requests per hour in total, so nobody can flood the owner's WhatsApp.
- **If sending fails** (Google down, no internet), the visitor sees "could not be sent" with **Send on WhatsApp
  instead** and **Call** buttons. Nothing opens by itself.
- **Privacy:** the website's privacy policy switches to the matching text by itself once `requestEndpoint` is set.
  With CallMeBot, requests also pass through CallMeBot, so use Meta for long-term business use.
- **Limits** (free Google account): about 20,000 WhatsApp sends and 100 emails a day, far more than needed.
