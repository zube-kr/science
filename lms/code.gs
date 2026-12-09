/* =====================================================================
   과학 학습 성장 관리 — 학년별 워크시트 스프레드시트에 "추가하는" 모듈
   ---------------------------------------------------------------------
   중1 · 중2 · 중3 워크시트 스프레드시트(아화중_중1_워크시트 / 아화중_중2_워크시트 /
   아화중_중3_워크시트)의 Apps Script에 이 파일을 "새 스크립트 파일"로 하나 더 넣으면,
   그 학년의 학생 명단('학생' 탭)과 학습 성장 기록('학습기록' 탭)을 그 시트에서 관리합니다.
   교사 대시보드(lms/teacher.html)는 학년을 고르면 그 학년 시트에서 기록을 읽어 와요.

   ▣ 설치 (학년 시트마다 한 번)
   1) 그 학년 스프레드시트 → 확장 프로그램 → Apps Script
   2) 왼쪽 '파일' 옆 [+] → 스크립트 → 이름: lms → 이 파일 내용을 통째로 붙여넣고 저장
      (원래 있던 워크시트 코드 파일은 그대로 둡니다. 그 파일의 doGet/doPost가 이 모듈을 불러 씁니다.
       중1·중2는 code-grade.gs, 중3은 code-3rd.gs 최신판이어야 해요.)
   3) 교사 비밀번호는 워크시트 코드 파일의 DASHBOARD_KEY 를 그대로 씁니다(따로 정할 필요 없음).
   4) 함수 목록에서 lmsSetup 실행(권한 허용) → '학생', '학습기록' 탭이 생김
   5) 예전 '아화중_과학학습성장기록' 시트에서 옮겨 오려면: 아래 LMS_OLD_URL 에 그 시트 주소를 넣고
      lmsImport 실행 → 이 학년 학생 명단과 기록만 골라 복사(이미 있는 줄은 건너뜀)
      새로 시작하려면: '학생' 탭에 학년·반·번호·이름을 적고 lmsMakeCodes 실행 → 개인코드 4자리 생성
   6) 배포 → 배포 관리 → (연필) → 버전: 새 버전 → 배포   (주소는 그대로)
   ※ 학습 기록에는 학년-반-번호만 남고, 이름과 개인코드는 '학생' 탭에만 있습니다.
   ===================================================================== */
var LMS_OLD_URL = "";                       // 예전 '아화중_과학학습성장기록(2026)' 스프레드시트 주소(옮겨 올 때만)
var LMS_VERSION = "2026-12-09-draft";       // 배포 확인용 (바꾸지 마세요) — 중간 저장 지원

var LMS_SH_ROSTER = "학생";
var LMS_SH_LOG = "학습기록";
var LMS_LOG_COLS = ["ts", "sid", "unit", "activity", "session", "item", "objectives", "kind", "correct", "attempts", "level", "confidence", "misconceptions", "answer", "aided", "savedAt"];
var LMS_ROSTER_COLS = ["학년", "반", "번호", "이름", "개인코드"];

function lmsKey_() { return typeof DASHBOARD_KEY === "string" ? DASHBOARD_KEY : ""; }
function lmsOut_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/* 이 스프레드시트가 몇 학년 것인지: 시트 이름의 '중1/중2/중3' (없으면 '학생' 탭의 첫 학년) */
function lmsGrade_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var m = /중\s*([123])/.exec(ss.getName());
  if (m) return Number(m[1]);
  var r = lmsRoster_();
  return r.length ? r[0].grade : 0;
}

function lmsSetup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var r = ss.getSheetByName(LMS_SH_ROSTER);
  if (!r) { r = ss.insertSheet(LMS_SH_ROSTER); r.appendRow(LMS_ROSTER_COLS); r.setFrozenRows(1); r.getRange("A1:E1").setFontWeight("bold").setBackground("#e8eefc"); }
  var l = ss.getSheetByName(LMS_SH_LOG);
  if (!l) { l = ss.insertSheet(LMS_SH_LOG); l.appendRow(LMS_LOG_COLS); l.setFrozenRows(1); l.getRange(1, 1, 1, LMS_LOG_COLS.length).setFontWeight("bold").setBackground("#e8f7ee"); }
  r.getRange("E:E").setNumberFormat("@");   // 개인코드 앞자리 0 유지
  l.getRange("B:B").setNumberFormat("@");   // 학생 번호(1-1-01)가 날짜로 바뀌지 않게
  l.getRange("N:N").setNumberFormat("@");   // 학생 답(1/2 등)이 날짜·숫자로 바뀌지 않게
  Logger.log("준비 완료(" + (lmsGrade_() || "?") + "학년): '학생' 탭에 명렬표를 적고 lmsMakeCodes 를 실행하거나, lmsImport 로 예전 기록을 옮겨 오세요.");
}

/* 비어 있는 개인코드를 4자리 숫자로 채움 (이미 있는 코드는 그대로) */
function lmsMakeCodes() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LMS_SH_ROSTER);
  var v = sh.getDataRange().getValues();
  var used = {};
  v.slice(1).forEach(function (row) { if (row[4]) used[String(row[4])] = 1; });
  for (var i = 1; i < v.length; i++) {
    if (!v[i][0] || String(v[i][4] || "")) continue;
    var c; do { c = String(Math.floor(1000 + Math.random() * 9000)); } while (used[c]);
    used[c] = 1; sh.getRange(i + 1, 5).setValue(c);
  }
}

/* 예전 통합 시트(LMS_OLD_URL)에서 이 학년 명단과 기록만 골라 복사 — 여러 번 실행해도 같은 줄은 한 번만 */
function lmsImport() {
  if (!LMS_OLD_URL) { Logger.log("❌ 맨 위 LMS_OLD_URL 에 예전 '아화중_과학학습성장기록' 스프레드시트 주소를 넣어 주세요."); return; }
  Logger.log("1/4 이 시트에 '학생'·'학습기록' 탭 준비…");
  lmsSetup();
  var g = lmsGrade_();
  if (!g) { Logger.log("❌ 이 시트가 몇 학년 것인지 모르겠어요. 스프레드시트 이름에 '중1'·'중2'·'중3'을 넣어 주세요."); return; }
  // 주소 뒤의 /edit?usp=sharing 같은 부분은 빼고 시트 ID만 써서 엽니다
  var idm = /\/d\/([a-zA-Z0-9_-]{20,})/.exec(LMS_OLD_URL) || /^([a-zA-Z0-9_-]{20,})$/.exec(String(LMS_OLD_URL).trim());
  if (!idm) { Logger.log("❌ LMS_OLD_URL 이 스프레드시트 주소가 아니에요. https://docs.google.com/spreadsheets/d/…/edit 모양이어야 해요."); return; }
  Logger.log("2/4 예전 시트 여는 중… (ID " + idm[1].slice(0, 8) + "…)");
  var old;
  try {
    old = SpreadsheetApp.openById(idm[1]);
  } catch (err) {
    Logger.log("❌ 예전 시트를 열지 못했어요: " + err.message);
    Logger.log("   · 지금 Apps Script를 연 구글 계정이 그 시트를 열 수 있는 계정인지 확인해 주세요(여러 계정에 로그인돼 있으면 크롬 시크릿 창에서 그 계정 하나로만 열어 실행).");
    Logger.log("   · 그 파일이 엑셀(.xlsx)이면 [파일 → Google 스프레드시트로 저장]으로 만든 구글 시트 주소를 넣어 주세요.");
    return;
  }
  Logger.log("3/4 예전 시트 '" + old.getName() + "'에서 " + g + "학년 명단·기록 고르는 중…");
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  // 명단
  var oR = old.getSheetByName(LMS_SH_ROSTER), nR = ss.getSheetByName(LMS_SH_ROSTER);
  var have = {};
  nR.getDataRange().getValues().slice(1).forEach(function (r) { if (r[0]) have[[Number(r[0]), Number(r[1]), Number(r[2])].join("-")] = 1; });
  var addR = (oR ? oR.getDataRange().getValues().slice(1) : []).filter(function (r) {
    return Number(r[0]) === g && !have[[Number(r[0]), Number(r[1]), Number(r[2])].join("-")];
  }).map(function (r) { return [r[0], r[1], r[2], r[3], String(r[4] || "")]; });
  if (addR.length) nR.getRange(nR.getLastRow() + 1, 1, addR.length, 5).setNumberFormat("@").setValues(addR);
  // 기록
  var oL = old.getSheetByName(LMS_SH_LOG), nL = ss.getSheetByName(LMS_SH_LOG);
  var known = {}; lmsRoster_().forEach(function (s) { known[s.sid] = 1; });
  var tz = old.getSpreadsheetTimeZone();
  var keyOf = function (r) { return [r[0] instanceof Date ? r[0].getTime() : r[0], r[1], r[4], r[5]].join("|"); };
  var seen = {}; nL.getDataRange().getValues().slice(1).forEach(function (r) { seen[keyOf(r)] = 1; });
  var addL = [];
  if (oL) {
    var v = oL.getDataRange().getValues(), head = v[0];
    v.slice(1).forEach(function (row) {
      var o = {}; head.forEach(function (h, i) { o[h] = row[i]; });
      var sid = lmsSidText_(o.sid, known, tz);
      if (String(sid).indexOf(g + "-") !== 0) return;
      var out = LMS_LOG_COLS.map(function (c) { return c === "sid" ? sid : (o[c] == null ? "" : o[c]); });
      if (seen[keyOf(out)]) return;
      seen[keyOf(out)] = 1; addL.push(out);
    });
  }
  if (addL.length) {
    var start = nL.getLastRow() + 1;
    nL.getRange(start, 2, addL.length, 1).setNumberFormat("@");
    nL.getRange(start, 14, addL.length, 1).setNumberFormat("@");
    nL.getRange(start, 1, addL.length, LMS_LOG_COLS.length).setValues(addL);
  }
  Logger.log("4/4 ✅ " + g + "학년: 학생 " + addR.length + "명, 기록 " + addL.length + "줄을 옮겨 왔어요. 이제 배포 → 배포 관리 → 새 버전으로 배포해 주세요.");
}

function lmsSidOf_(g, c, n) { return Number(g) + "-" + Number(c) + "-" + ("0" + Number(n)).slice(-2); }
function lmsRoster_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LMS_SH_ROSTER);
  if (!sh) return [];
  return sh.getDataRange().getValues().slice(1).filter(function (r) { return r[0] && r[1] && r[2]; })
    .map(function (r) { return { sid: lmsSidOf_(r[0], r[1], r[2]), grade: Number(r[0]), cls: Number(r[1]), num: Number(r[2]), name: String(r[3] || ""), code: String(r[4] || "") }; });
}
function lmsAuth_(sid, code) {
  var s = lmsRoster_().filter(function (x) { return x.sid === String(sid); })[0];
  return s && s.code && s.code === String(code) ? s : null;
}
/* 시트가 '1-1-01' 같은 학생 번호를 날짜로 바꿔 저장한 경우 원래 번호로 되돌림 */
function lmsSidText_(v, known, tz) {
  if (v === null || v === undefined || v === "") return "";
  var pad = function (n) { return ("0" + n).slice(-2); };
  var pick = function (y, m, d) {
    var a = (y % 100) + "-" + m + "-" + pad(d), b = d + "-" + m + "-" + pad(y % 100);
    return known[a] ? a : known[b] ? b : a;
  };
  if (Object.prototype.toString.call(v) === "[object Date]") { var p = Utilities.formatDate(v, tz, "yyyy-M-d").split("-").map(Number); return pick(p[0], p[1], p[2]); }
  if (typeof v === "number" && v > 20000 && v < 80000) {
    var d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000);
    return pick(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  var s = String(v).trim();
  if (known[s]) return s;
  var m = s.match(/^(\d{4})\s*[-.\/]\s*(\d{1,2})\s*[-.\/]\s*(\d{1,2})/);
  return m ? pick(+m[1], +m[2], +m[3]) : s;
}
/* 한 번만 실행: 학습기록 B열(학생 번호)을 모두 '1-1-01' 같은 글자로 고쳐 씀 */
function lmsFixSids() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(LMS_SH_LOG);
  var n = sh.getLastRow() - 1; if (n < 1) { Logger.log("기록이 없어요"); return; }
  var rg = sh.getRange(2, 2, n, 1), v = rg.getValues(), tz = ss.getSpreadsheetTimeZone();
  var known = {}; lmsRoster_().forEach(function (s) { known[s.sid] = 1; });
  rg.setNumberFormat("@"); rg.setValues(v.map(function (row) { return [lmsSidText_(row[0], known, tz)]; }));
  Logger.log("완료: " + n + "줄을 고쳤어요.");
}
function lmsLogRows_(filter) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(LMS_SH_LOG);
  if (!sh) return [];
  var v = sh.getDataRange().getValues(), head = v[0], tz = ss.getSpreadsheetTimeZone();
  var known = {}; lmsRoster_().forEach(function (s) { known[s.sid] = 1; });
  return v.slice(1).map(function (row) {
    var o = {}; head.forEach(function (h, i) { o[h] = h === "sid" ? lmsSidText_(row[i], known, tz) : (row[i] instanceof Date ? row[i].getTime() : row[i]); }); return o;
  }).filter(filter);
}

/* 워크시트 코드 파일의 doGet 이 먼저 불러요. 학습 관리 요청이 아니면 null */
function lmsGet_(p) {
  p = p || {};
  var act = p.action;
  if (["ping", "login", "student", "class", "codes", "draftLoad"].indexOf(act) < 0) return null;
  p.sid = p.stu || p.sid;   // ※ 주소 매개변수 이름 'sid'는 구글이 막아서(400 오류) 'stu'를 씀
  try {
    if (act === "ping") return lmsOut_({ ok: true, app: "science-lms", version: LMS_VERSION, grade: lmsGrade_(),
      ready: !!SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LMS_SH_LOG) });
    if (act === "login") {
      var s = lmsAuth_(p.sid, p.code);
      return s ? lmsOut_({ ok: true, name: s.name }) : lmsOut_({ ok: false, code: "auth", error: "번호 또는 개인코드가 맞지 않아요" });
    }
    if (act === "draftLoad") {   // 중간 저장 불러오기: 학생 본인만
      var sd = lmsAuth_(p.sid, p.code);
      if (!sd) return lmsOut_({ ok: false, code: "auth", error: "번호 또는 개인코드가 맞지 않아요" });
      var d = lmsDraftFind_(sd.sid, String(p.page || ""));
      return lmsOut_(d ? { ok: true, found: true, savedAt: d.savedAt, data: d.data } : { ok: true, found: false });
    }
    if (act === "student") {
      var st = lmsAuth_(p.sid, p.code);
      if (!st) return lmsOut_({ ok: false, code: "auth", error: "번호 또는 개인코드가 맞지 않아요" });
      return lmsOut_({ ok: true, name: st.name, rows: lmsLogRows_(function (r) { return String(r.sid) === st.sid; }) });
    }
    var key = lmsKey_();
    if (!key || key.indexOf("여기에") === 0 || p.key !== key) return lmsOut_({ ok: false, code: "key", error: "교사 비밀번호가 맞지 않아요" });
    var g = Number(p.grade), c = Number(p.cls);
    var ro = lmsRoster_().filter(function (x) { return (!g || x.grade === g) && (!c || x.cls === c); });
    if (act === "codes") return lmsOut_({ ok: true, roster: ro });
    var pre = g ? (g + "-" + (c ? c + "-" : "")) : "";
    return lmsOut_({ ok: true, roster: ro.map(function (x) { return { sid: x.sid, grade: x.grade, cls: x.cls, num: x.num, name: x.name }; }),
      rows: lmsLogRows_(function (r) { return String(r.sid).indexOf(pre) === 0; }) });
  } catch (err) { return lmsOut_({ ok: false, error: String(err) }); }
}

/* 워크시트 코드 파일의 doPost 가 학습 관리 요청({action:"log", sid, code, rows} / {action:"teacher", key, rows})을 넘겨줘요 */
function lmsPost_(b) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LMS_SH_LOG);
    if (!sh) return lmsOut_({ ok: false, error: "lmsSetup 을 먼저 실행하세요" });
    var rows = [];
    if (b.action === "log" && b.draft) {   // 중간 저장: {action:"log", sid, code, draft:{page, data}}
      var sd = lmsAuth_(b.sid, b.code);
      if (!sd) return lmsOut_({ ok: false, code: "auth", error: "번호 또는 개인코드가 맞지 않아요" });
      return lmsOut_(lmsDraftSave_(sd.sid, String(b.draft.page || ""), String(b.draft.data || "")));
    }
    if (b.action === "log") {
      var s = lmsAuth_(b.sid, b.code);
      if (!s) return lmsOut_({ ok: false, code: "auth", error: "번호 또는 개인코드가 맞지 않아요" });
      rows = (b.rows || []).slice(0, 200).map(function (r) { var o = {}; for (var k in r) o[k] = r[k]; o.sid = s.sid; return o; });   // 다른 학생 번호로 기록하는 것 방지
    } else if (b.action === "teacher") {
      var key = lmsKey_();
      if (!key || key.indexOf("여기에") === 0 || b.key !== key) return lmsOut_({ ok: false, code: "key", error: "교사 비밀번호가 맞지 않아요" });
      rows = (b.rows || []).slice(0, 200);
    } else return lmsOut_({ ok: false, error: "알 수 없는 요청" });
    var now = new Date();
    // 학생이 쓴 글이 '=' 등으로 시작하면 수식으로 실행되지 않게 앞에 ' 를 붙임
    var safe = function (v) { return (typeof v === "string" && /^[=+\-@]/.test(v)) ? "'" + v : v; };
    var vals = rows.map(function (r) {
      return LMS_LOG_COLS.map(function (c) { return c === "savedAt" ? now : (r[c] == null ? "" : safe(c === "answer" ? String(r[c]).slice(0, 1000) : r[c])); });
    });
    if (vals.length) {
      var start = sh.getLastRow() + 1;
      sh.getRange(start, 2, vals.length, 1).setNumberFormat("@");    // sid
      sh.getRange(start, 14, vals.length, 1).setNumberFormat("@");   // answer
      sh.getRange(start, 1, vals.length, LMS_LOG_COLS.length).setValues(vals);
    }
    return lmsOut_({ ok: true, saved: vals.length });
  } catch (err) {
    return lmsOut_({ ok: false, error: String(err) });
  } finally { try { lock.releaseLock(); } catch (e) {} }
}

/* ===================== 중간 저장('중간저장' 탭) =====================
 * 학생이 워크시트에서 [💾 중간 저장]을 누르면 그 순간의 답(입력 칸·선택·순서)을 학생 번호·워크시트별로
 * 한 줄에 덮어써 둡니다. 다음 시간에 같은 워크시트를 열고 개인코드로 연결하면 이어서 할 수 있어요.
 * 한 칸에 다 안 들어가면 오른쪽 칸으로 나눠 저장합니다.
 */
var LMS_SH_DRAFT = "중간저장";
var LMS_DRAFT_CHUNK = 45000, LMS_DRAFT_MAX = 400000;

function lmsDraftSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(LMS_SH_DRAFT);
  if (!sh) {
    sh = ss.insertSheet(LMS_SH_DRAFT);
    sh.appendRow(["sid", "워크시트", "저장 시각", "글자 수", "data"]);
    sh.setFrozenRows(1);
    sh.getRange("A:A").setNumberFormat("@");
  }
  return sh;
}
function lmsDraftFind_(sid, page) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LMS_SH_DRAFT);
  if (!sh || sh.getLastRow() < 2) return null;
  var v = sh.getDataRange().getValues();
  for (var i = 1; i < v.length; i++) {
    if (String(v[i][0]) === sid && String(v[i][1]) === page) {
      var data = v[i].slice(4).join("");
      var t = v[i][2];
      return { row: i + 1, savedAt: t instanceof Date ? t.getTime() : t, data: data };
    }
  }
  return null;
}
function lmsDraftSave_(sid, page, data) {
  if (!page) return { ok: false, error: "워크시트 이름이 없어요" };
  if (data.length > LMS_DRAFT_MAX) return { ok: false, error: "저장할 내용이 너무 커요" };
  var sh = lmsDraftSheet_();
  var parts = [];
  for (var i = 0; i < data.length; i += LMS_DRAFT_CHUNK) parts.push(data.slice(i, i + LMS_DRAFT_CHUNK));
  if (!parts.length) parts.push("");
  // 학생이 쓴 글이 '=' 로 시작해도 수식이 되지 않게(JSON이라 보통 '{'로 시작)
  parts = parts.map(function (x, k) { return k === 0 && /^[=+\-@]/.test(x) ? "'" + x : x; });
  var now = new Date();
  var found = lmsDraftFind_(sid, page);
  var row = found ? found.row : sh.getLastRow() + 1;
  var width = Math.max(sh.getLastColumn(), 4 + parts.length);
  var vals = [sid, page, now, data.length].concat(parts);
  while (vals.length < width) vals.push("");
  sh.getRange(row, 1, 1, 1).setNumberFormat("@");
  sh.getRange(row, 5, 1, width - 4).setNumberFormat("@");
  sh.getRange(row, 1, 1, width).setValues([vals]);
  return { ok: true, savedAt: now.getTime(), size: data.length };
}
