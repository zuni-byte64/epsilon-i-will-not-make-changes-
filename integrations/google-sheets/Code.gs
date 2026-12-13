/**
 * Epsilon VII — copy website registrations into this Google Sheet.
 *
 * How it works (secure, no secret in the website):
 *   Every minute this script asks the Epsilon database for registrations it
 *   has not copied yet, using a secret EXPORT TOKEN that only this script
 *   knows. New rows are appended to the "Website Registrations" tab, then the
 *   script tells the database they are saved, so no registration is ever
 *   copied twice. Rows already in the sheet are also skipped by their ID.
 *
 * Setup: see SETUP.md next to this file. In short, set three Script
 * Properties (Project Settings → Script Properties):
 *   SUPABASE_URL       https://YOUR-PROJECT-REF.supabase.co
 *   SUPABASE_ANON_KEY  the public anon / publishable key (same as config.js)
 *   EXPORT_TOKEN       the token from:  select private.new_sheet_export_token();
 * then run `setup` once and approve the permissions.
 */

var SHEET_NAME = 'Website Registrations';
var STATUS_SHEET_NAME = 'Sync Status';
var MAX_MEMBERS = 6;
var BATCH = 100;

function headerRow_() {
  var h = ['Registration ID', 'Submitted (Pakistan time)', 'Status', 'Team name', 'Team size',
    'Team leader', 'Leader study level', 'Leader email', 'Leader phone', 'School / college'];
  for (var i = 1; i <= MAX_MEMBERS; i++) {
    h.push('Member ' + i + ' name', 'Member ' + i + ' study level', 'Member ' + i + ' email', 'Member ' + i + ' phone');
  }
  h.push('Modules', 'Notes', 'Submitted by account');
  return h;
}

function rowFor_(r) {
  var row = [r.registration_id, r.submitted_at, r.status, r.team_name, r.team_size,
    r.leader_name, r.leader_level, r.leader_email, r.leader_phone, r.institution];
  for (var i = 0; i < MAX_MEMBERS; i++) {
    var m = (r.members || [])[i] || {};
    row.push(m.name || '', m.level || '', m.email || '', m.phone || '');
  }
  row.push((r.modules || []).join(', '), r.notes || '', r.account_email || '');
  // Never let a cell be interpreted as a formula (=, +, -, @).
  return row.map(function (v) {
    var s = v === null || v === undefined ? '' : String(v);
    return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
  });
}

function config_() {
  var p = PropertiesService.getScriptProperties();
  var url = (p.getProperty('SUPABASE_URL') || '').replace(/\/+$/, '');
  var key = p.getProperty('SUPABASE_ANON_KEY') || '';
  var token = p.getProperty('EXPORT_TOKEN') || '';
  if (!/^https:\/\/.+/.test(url) || !key || token.length !== 64) {
    throw new Error('Missing Script Properties: set SUPABASE_URL, SUPABASE_ANON_KEY and EXPORT_TOKEN (see SETUP.md).');
  }
  return { url: url, key: key, token: token };
}

function rpc_(cfg, fn, args) {
  var res = UrlFetchApp.fetch(cfg.url + '/rest/v1/rpc/' + fn, {
    method: 'post',
    contentType: 'application/json',
    headers: { apikey: cfg.key, Authorization: 'Bearer ' + cfg.key },
    payload: JSON.stringify(args),
    muteHttpExceptions: true,
  });
  var code = res.getResponseCode();
  var text = res.getContentText();
  if (code !== 200) {
    var msg = text;
    try { msg = JSON.parse(text).message || text; } catch (e) { /* keep text */ }
    if (code === 401 || code === 403 || /export token/.test(msg)) {
      throw new Error('The database refused the export token. Create a new one with  select private.new_sheet_export_token();  and update EXPORT_TOKEN.');
    }
    throw new Error('Database error (HTTP ' + code + '): ' + msg);
  }
  return JSON.parse(text);
}

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(headerRow_());
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, headerRow_().length).setFontWeight('bold');
  }
  return sh;
}

function status_(ok, message) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var st = ss.getSheetByName(STATUS_SHEET_NAME) || ss.insertSheet(STATUS_SHEET_NAME);
  st.getRange(1, 1, 3, 2).setValues([
    ['Last sync', new Date()],
    ['Result', ok ? 'OK' : 'ERROR'],
    ['Details', message],
  ]);
}

/** Copies new registrations. Runs every minute once `setup` has been run. */
function syncRegistrations() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return; // a previous run is still working
  var added = 0;
  try {
    var cfg = config_();
    var sh = sheet_();
    for (var round = 0; round < 10; round++) {
      var pending = rpc_(cfg, 'sheet_export_pending', { p_token: cfg.token, p_limit: BATCH });
      if (!pending.length) break;
      var last = sh.getLastRow();
      var existing = {};
      if (last > 1) {
        sh.getRange(2, 1, last - 1, 1).getValues().forEach(function (r) { existing[String(r[0])] = true; });
      }
      var rows = [];
      var ids = [];
      pending.forEach(function (r) {
        ids.push(r.registration_id);
        if (!existing[r.registration_id]) {
          rows.push(rowFor_(r));
          existing[r.registration_id] = true;
        }
      });
      if (rows.length) {
        sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
        SpreadsheetApp.flush();
        added += rows.length;
      }
      // Only after the rows are safely in the sheet.
      rpc_(cfg, 'sheet_export_ack', { p_token: cfg.token, p_ids: ids });
      if (pending.length < BATCH) break;
    }
    status_(true, added ? added + ' new registration(s) added.' : 'No new registrations.');
  } catch (e) {
    status_(false, String(e && e.message ? e.message : e));
    throw e;
  } finally {
    lock.releaseLock();
  }
  return added;
}

/** Run once: checks the settings, copies existing registrations and starts the 1-minute timer. */
function setup() {
  config_();
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'syncRegistrations') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('syncRegistrations').timeBased().everyMinutes(1).create();
  return syncRegistrations();
}
