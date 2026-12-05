/**
 * Tuljabhavani Enterprises: service request backend (Google Apps Script).
 *
 * The website's "Fill Out Your Service Request Form" posts here. For each request this script:
 *   1. checks it (name, 10-digit mobile, service; a hidden honeypot field stops simple bots),
 *   2. saves it as a row in this Google Sheet, so no request is ever lost,
 *   3. sends it to the owner's WhatsApp (Meta WhatsApp Cloud API, or CallMeBot),
 *   4. optionally emails a copy.
 * The visitor never leaves the website and does not need WhatsApp.
 *
 * Setup: see SETUP.md next to this file. Secrets go in Project Settings → Script properties,
 * never in this file:
 *   OWNER_WHATSAPP        owner's WhatsApp number with country code, digits only, e.g. 919892920688
 *   WA_PROVIDER           "meta" or "callmebot"
 *   META_TOKEN            (meta) permanent access token
 *   META_PHONE_NUMBER_ID  (meta) the sending number's Phone number ID
 *   META_TEMPLATE         (meta) approved template name, default "service_request"
 *   META_TEMPLATE_LANG    (meta) template language code, default "en"
 *   META_GRAPH_VERSION    (meta) Graph API version, default "v21.0"
 *   CALLMEBOT_APIKEY      (callmebot) the key the CallMeBot bot sent to the owner
 *   NOTIFY_EMAIL          optional: also email every request here
 *   SITE_URL              optional: "Back to the website" link, default https://tuljabhavanienterprises.in
 */

var SHEET_NAME = "Requests";
var HEADERS = ["Received", "Ref", "Service", "Name", "Contact number", "Message", "Page", "WhatsApp", "Email"];
var LIMITS = { perPhone: 3, perPhoneSeconds: 600, total: 60, totalSeconds: 3600 };

function doPost(e) {
  var p = (e && e.parameter) || {};
  var viaJs = p.js === "1";
  try {
    if (p.website) return reply_(viaJs, { ok: true, ref: "TE-0000" }); // honeypot filled: a bot. Pretend it worked.
    var req = clean_(p);
    if (req.errors.length) return reply_(viaJs, { ok: false, error: "invalid", fields: req.errors });

    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    var row, ref;
    try {
      if (!allow_(req.phone)) return reply_(viaJs, { ok: false, error: "rate" });
      var saved = save_(req);
      row = saved.row; ref = saved.ref;
    } finally {
      lock.releaseLock();
    }

    var text = message_(req, ref);
    var wa = sendWhatsApp_(req, ref, text);
    var mail = sendEmail_(req, ref, text);
    sheet_().getRange(row, 8, 1, 2).setValues([[wa, mail]]);
    return reply_(viaJs, { ok: true, ref: ref });
  } catch (err) {
    console.error(err && err.stack || err);
    return reply_(viaJs, { ok: false, error: "server" });
  }
}

// Open the web app URL in a browser to check it is live (shows no secrets).
function doGet() {
  var c = config_();
  return json_({ ok: true, app: "service-request", whatsapp: c.provider || "not set", email: !!c.email });
}

// Run this once from the editor (select testSetup ▸ Run): it asks for permissions, adds a test row
// and sends a test WhatsApp (and email) to the owner.
function testSetup() {
  var req = { service: "Test request", name: "Website test", phone: "9876543210", note: "If you can read this, the website form works.", page: "/test", errors: [] };
  var saved = save_(req);
  var text = message_(req, saved.ref);
  var wa = sendWhatsApp_(req, saved.ref, text);
  var mail = sendEmail_(req, saved.ref, text);
  sheet_().getRange(saved.row, 8, 1, 2).setValues([[wa, mail]]);
  console.log("WhatsApp: " + wa + " | Email: " + mail);
}

/* ---------- checks ---------- */

function clean_(p) {
  var tidy = function (v, max, keepLines) {
    var s = String(v == null ? "" : v);
    s = keepLines ? s.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, "") : s.replace(/[\u0000-\u001F\u007F]+/g, " ");
    return s.replace(/[ \t]{2,}/g, " ").trim().slice(0, max);
  };
  var digits = String(p.phone || "").replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
  var req = {
    name: tidy(p.name, 80),
    phone: digits,
    service: tidy(p.service, 100),
    note: tidy(p.text, 600, true),
    page: tidy(p.page, 120),
    errors: [],
  };
  if (!req.name) req.errors.push("name");
  if (!/^[6-9]\d{9}$/.test(req.phone)) req.errors.push("phone");
  if (!req.service) req.errors.push("service");
  return req;
}

// At most 3 requests per number in 10 minutes and 60 in an hour overall, so nobody can flood the owner's WhatsApp.
function allow_(phone) {
  var cache = CacheService.getScriptCache();
  var kp = "p:" + phone, kt = "t:" + Math.floor(Date.now() / (LIMITS.totalSeconds * 1000));
  var np = Number(cache.get(kp) || 0), nt = Number(cache.get(kt) || 0);
  if (np >= LIMITS.perPhone || nt >= LIMITS.total) return false;
  cache.put(kp, String(np + 1), LIMITS.perPhoneSeconds);
  cache.put(kt, String(nt + 1), LIMITS.totalSeconds);
  return true;
}

/* ---------- sheet ---------- */

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
  }
  return sh;
}

// A value starting with = + - @ would run as a formula in Sheets: store it as plain text.
function cell_(v) { v = String(v == null ? "" : v); return /^[=+\-@]/.test(v) ? "'" + v : v; }

function save_(req) {
  var sh = sheet_();
  var row = sh.getLastRow() + 1;
  var ref = "TE-" + ("000" + (row - 1)).slice(-4);
  sh.getRange(row, 1, 1, HEADERS.length).setValues([[
    new Date(), ref, cell_(req.service), cell_(req.name), "'" + req.phone, cell_(req.note), cell_(req.page), "sending…", "",
  ]]);
  return { row: row, ref: ref };
}

/* ---------- notifications ---------- */

function config_() {
  var pr = PropertiesService.getScriptProperties();
  var get = function (k, d) { var v = pr.getProperty(k); return v ? String(v).trim() : d || ""; };
  return {
    owner: get("OWNER_WHATSAPP").replace(/\D/g, ""),
    provider: get("WA_PROVIDER").toLowerCase(),
    metaToken: get("META_TOKEN"),
    metaPhoneId: get("META_PHONE_NUMBER_ID"),
    metaTemplate: get("META_TEMPLATE", "service_request"),
    metaLang: get("META_TEMPLATE_LANG", "en"),
    metaVersion: get("META_GRAPH_VERSION", "v21.0"),
    callmebotKey: get("CALLMEBOT_APIKEY"),
    email: get("NOTIFY_EMAIL"),
    site: get("SITE_URL", "https://tuljabhavanienterprises.in"),
  };
}

function when_() { return Utilities.formatDate(new Date(), "Asia/Kolkata", "dd MMM yyyy, h:mm a"); }

function message_(req, ref) {
  return [
    "New service request " + ref + " (website)",
    "Service: " + req.service,
    "Name: " + req.name,
    "Contact number: " + req.phone + "  (call: +91" + req.phone + ")",
    req.note ? "Message: " + req.note : "",
    req.page ? "Page: " + req.page : "",
    "Time: " + when_(),
  ].filter(String).join("\n");
}

function sendWhatsApp_(req, ref, text) {
  var c = config_();
  if (!c.owner) return "not set up (OWNER_WHATSAPP)";
  try {
    if (c.provider === "meta") return sendMeta_(c, req, ref);
    if (c.provider === "callmebot") return sendCallMeBot_(c, text);
    return "not set up (WA_PROVIDER)";
  } catch (err) {
    return "failed: " + String(err && err.message || err).slice(0, 120);
  }
}

// Meta WhatsApp Cloud API: a business-initiated message must use an approved template (see SETUP.md).
// Template variables may not contain new lines, tabs or 4+ spaces in a row, and may not be empty.
function sendMeta_(c, req, ref) {
  if (!c.metaToken || !c.metaPhoneId) return "not set up (META_TOKEN / META_PHONE_NUMBER_ID)";
  var param = function (v) {
    var s = String(v || "").replace(/[\r\n\t]+/g, " ").replace(/ {4,}/g, "   ").trim().slice(0, 900);
    return { type: "text", text: s || "-" };
  };
  var body = {
    messaging_product: "whatsapp",
    to: c.owner,
    type: "template",
    template: {
      name: c.metaTemplate,
      language: { code: c.metaLang },
      components: [{ type: "body", parameters: [param(ref), param(req.service), param(req.name), param("+91" + req.phone), param(req.note)] }],
    },
  };
  var res = UrlFetchApp.fetch("https://graph.facebook.com/" + c.metaVersion + "/" + c.metaPhoneId + "/messages", {
    method: "post",
    contentType: "application/json",
    headers: { Authorization: "Bearer " + c.metaToken },
    payload: JSON.stringify(body),
    muteHttpExceptions: true,
  });
  var code = res.getResponseCode(), out = res.getContentText();
  var id = "";
  try { id = JSON.parse(out).messages[0].id; } catch (e) { /* not sent */ }
  return code === 200 && id ? "sent (meta)" : "failed: meta " + code + " " + out.slice(0, 160);
}

// CallMeBot: free, but its free API is for personal use only. Good for trying the form out.
function sendCallMeBot_(c, text) {
  if (!c.callmebotKey) return "not set up (CALLMEBOT_APIKEY)";
  var url = "https://api.callmebot.com/whatsapp.php?phone=" + encodeURIComponent("+" + c.owner) +
    "&text=" + encodeURIComponent(text) + "&apikey=" + encodeURIComponent(c.callmebotKey);
  var res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  var code = res.getResponseCode();
  return code === 200 ? "sent (callmebot)" : "failed: callmebot " + code + " " + res.getContentText().slice(0, 120);
}

function sendEmail_(req, ref, text) {
  var c = config_();
  if (!c.email) return "off";
  try {
    MailApp.sendEmail({ to: c.email, subject: "New service request " + ref + ": " + req.service + " (" + req.name + ")", body: text });
    return "sent";
  } catch (err) {
    return "failed: " + String(err && err.message || err).slice(0, 120);
  }
}

/* ---------- replies ---------- */

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// The website's script asks for JSON (js=1). A browser without JavaScript posts the form itself and gets a short page.
function reply_(viaJs, obj) {
  if (viaJs) return json_(obj);
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (ch) { return "&#" + ch.charCodeAt(0) + ";"; }); };
  var site = config_().site;
  var msg = obj.ok
    ? "Thank you. We have received your request (" + esc(obj.ref) + ") and will call you back soon."
    : obj.error === "rate" ? "You have already sent a few requests. We will call you soon."
    : obj.error === "invalid" ? "Please go back and fill in your name, a 10-digit mobile number and the service you need."
    : "Sorry, something went wrong. Please call us.";
  return HtmlService.createHtmlOutput(
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<div style="font:18px/1.5 system-ui,sans-serif;max-width:32em;margin:2em auto;padding:0 1em">' +
    "<p>" + msg + '</p><p><a href="' + esc(site) + '" target="_top">Back to the website</a></p></div>'
  ).setTitle("Tuljabhavani Enterprises");
}
