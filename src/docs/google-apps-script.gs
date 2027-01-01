// Google Form -> Sheet -> this script -> Panache website.
// Setup: Form responses Sheet > Extensions > Apps Script > paste this > Triggers > Add trigger:
//   function onFormSubmit | Event source: From spreadsheet | Event type: On form submit
const URL = 'https://YOUR-DOMAIN/api/v1/webhook/faculty';
const SECRET = 'SAME_VALUE_AS_WEBHOOK_SECRET_IN_ENV';
function onFormSubmit(e) {
  const sh = e.range.getSheet(), row = e.range.getRow();
  const heads = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map((h) => String(h).toLowerCase());
  const col = (re) => heads.findIndex((h) => re.test(h));
  const vals = sh.getRange(row, 1, 1, heads.length).getValues()[0];
  const get = (re) => { const i = col(re); return i < 0 ? '' : String(vals[i]).trim(); };
  const res = UrlFetchApp.fetch(URL, { method: 'post', contentType: 'application/json', headers: { 'x-webhook-secret': SECRET }, muteHttpExceptions: true,
    payload: JSON.stringify({ name: get(/^name/), email: get(/email/), department: get(/department/), phone: get(/phone/), password: get(/password/) }) });
  const pi = col(/password/);
  // once the website has the entry, wipe the plain-text password from the Sheet
  if (res.getResponseCode() < 300 && pi >= 0) sh.getRange(row, pi + 1).setValue('(saved in website)');
}
