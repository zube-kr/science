/**
 * 아화중학교 과학 워크시트 답안 저장용 Apps Script — 학년별 스프레드시트(중1 / 중2)
 * ------------------------------------------------------------------
 * 스프레드시트 이름 예: 아화중_중1_워크시트, 아화중_중2_워크시트
 * (두 시트에 이 코드를 똑같이 넣고, 각각 따로 배포합니다.)
 *
 * 워크시트가 보내는 답안(worksheet=탭이름, grade, classNum, number, name, 문항들…, score, total)을
 * worksheet 이름의 탭에 한 줄씩 쌓습니다. 탭은 처음 제출될 때 자동으로 만들어지고,
 * 문항이 늘어나면 새 열이 뒤에 자동으로 붙습니다.
 *
 * ▣ 설치 방법
 * 1) 구글 스프레드시트를 새로 만들고 이름을 정합니다. (예: 아화중_중1_워크시트)
 * 2) 확장 프로그램 → Apps Script 를 열고, 기본 코드를 지운 뒤 이 파일 내용을 전체 붙여넣습니다.
 * 3) 맨 아래 DASHBOARD_KEY 에 교사 코드를 정해 적고 저장합니다.
 *    (교사 대시보드 worksheet-dashboard.html 에서 답안을 볼 때 쓰는 코드)
 * 4) 배포 → 새 배포 → 톱니바퀴에서 유형: 웹 앱
 *      - 실행 대상: 나
 *      - 액세스 권한이 있는 사용자: 모든 사용자
 *    로 배포하고 권한을 승인합니다.
 *    ("확인되지 않은 앱" 화면이 나오면 [고급] → [(프로젝트 이름)(으)로 이동] → [허용])
 * 5) 발급된 웹 앱 URL(https://script.google.com/macros/s/…/exec)을 복사해 알려 주세요.
 *    사이트의 그 학년 워크시트들이 이 주소로 답안을 보내도록 연결합니다.
 *
 * ▣ 코드를 고쳤을 때
 *   배포 → 배포 관리 → (연필) → 버전: 새 버전 → 배포  (주소는 그대로 유지)
 *
 * ▣ 과학 학습 성장 관리(lms/teacher.html)도 이 시트에서 하려면
 *   저장소의 lms/code.gs 를 같은 Apps Script에 '새 스크립트 파일'로 하나 더 넣으세요(설명은 그 파일 맨 위).
 *
 * ※ 이 스크립트는 답안을 받기만 하고, 교사 코드 없이는 답안을 돌려주지 않습니다.
 *   (게임 랭킹용 공개 읽기 기능은 code.gs 쪽에만 있습니다.)
 * ※ 이 저장소에 올라간 파일에는 실제 교사 코드를 적지 않습니다.
 */

function doPost(e) {
  // 탐구 학습 흐름 키트(inquiry-kit.js)의 단계별 기록은 {"action":"log", rows:[…]} JSON으로 옵니다.
  var act = actionBody_(e);
  // 학습 성장 관리(lms 모듈): 학생 기록 {action:"log", sid, code, rows} · 교사 판정 {action:"teacher", key, rows}
  if (act && (act.action === "teacher" || (act.action === "log" && act.sid))) {
    if (typeof lmsPost_ === "function") return lmsPost_(act);
    return ContentService.createTextOutput(JSON.stringify({ lms: false })).setMimeType(ContentService.MimeType.JSON);
  }
  if (act && act.action === "log") return handleLog_(act);
  if (act) return dashOut_({ ok: false, error: "unknown" });   // AI 힌트 등은 이 시트에서 아직 쓰지 않아요

  var lock = LockService.getScriptLock();
  lock.waitLock(20000); // 여러 학생이 동시에 제출해도 줄이 섞이지 않게
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var d = (e && e.parameter) || {};

    var sheetName = String(d.worksheet || "기타").slice(0, 90);
    var sheet = ss.getSheetByName(sheetName) || ss.insertSheet(sheetName);

    // 항상 맨 앞에 둘 컬럼 / 항상 맨 뒤에 둘 컬럼
    var fixedFront = ["grade", "classNum", "number", "name"];
    var fixedBack = ["score", "total"];
    var middleKeys = Object.keys(d).filter(function (k) {
      return k !== "worksheet" && fixedFront.indexOf(k) === -1 && fixedBack.indexOf(k) === -1;
    }).sort();
    var columns = ["timestamp"].concat(fixedFront, middleKeys, fixedBack);

    if (sheet.getLastRow() === 0) {
      sheet.appendRow(columns);
      sheet.setFrozenRows(1);
    } else {
      // 지금까지 없던 새 컬럼(새로 추가된 문항 등)이 있으면 뒤에 이어붙임
      var lastCol = sheet.getLastColumn();
      var header = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
      var newCols = columns.filter(function (c) { return header.indexOf(c) === -1; });
      if (newCols.length > 0) {
        sheet.getRange(1, lastCol + 1, 1, newCols.length).setValues([newCols]);
        header = header.concat(newCols);
      }
      columns = header;
    }

    sheet.appendRow(columns.map(function (col) {
      if (col === "timestamp") return new Date();
      return d[col] !== undefined ? d[col] : "";
    }));
    return ContentService.createTextOutput("OK");
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  // 학습 성장 관리(lms 모듈을 함께 넣었을 때): ping · login · student · class · codes
  if (typeof lmsGet_ === "function") { var lr = lmsGet_((e && e.parameter) || {}); if (lr) return lr; }
  if (e && e.parameter && e.parameter.action === "dash") return dash_(e.parameter);
  // 탐구 학습 흐름 키트가 "기록을 받을 수 있는지" 확인할 때 (AI 힌트 도우미는 꺼 둠 → 기본 힌트 모드)
  if (e && e.parameter && e.parameter.action === "status") return dashOut_({ ok: true, lms: 1, ai: false });
  return ContentService.createTextOutput(
    "이 웹 앱은 아화중학교 과학 워크시트 답안을 받는 용도입니다. POST 요청으로 사용해 주세요."
  );
}

/* ===================== 탐구 학습 기록('탐구기록' 탭) =====================
 * 워크시트의 질문 만들기 → 예측 → 탐구 → 논증 → 돌아보기 → 다음 질문 단계마다
 * 학생이 적은 생각을 한 줄씩 쌓습니다. 교사 대시보드에서 '탐구기록' 탭으로 볼 수 있어요.
 * ('학습기록' 탭은 학습 성장 관리(lms 모듈)가 씁니다.)
 */
var LOG_SHEET = "탐구기록";
var LOG_HEADERS = ["시각", "워크시트", "반", "번호", "이름", "단계", "항목", "학생 응답", "결과", "이해도", "기기"];

// 본문이 {"action": ...} JSON이면 꺼내 줍니다. 아니면 null (일반 답안 제출)
function actionBody_(e) {
  var body = e && e.postData && e.postData.contents;
  if (!body || body.charAt(0) !== "{") return null;
  try { var j = JSON.parse(body); return j && typeof j.action === "string" ? j : null; } catch (err) { return null; }
}
function clip_(v, n) { return String(v == null ? "" : v).slice(0, n || 2000); }

function handleLog_(d) {
  var rows = Array.isArray(d.rows) ? d.rows.slice(0, 60) : [];
  if (!rows.length) return dashOut_({ ok: false, error: "empty" });
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss.getSheetByName(LOG_SHEET);
    if (!sh) {
      sh = ss.insertSheet(LOG_SHEET);
      sh.appendRow(LOG_HEADERS);
      sh.setFrozenRows(1);
    }
    var now = new Date();
    var out = rows.map(function (r) {
      return [r.t ? new Date(Number(r.t)) : now, clip_(r.ws, 120), clip_(r.cls, 4), clip_(r.num, 4), clip_(r.name, 20),
        clip_(r.step, 30), clip_(r.item, 200), clip_(r.value, 3000), clip_(r.result, 60), clip_(r.conf, 20), clip_(r.dev, 40)];
    });
    sh.getRange(sh.getLastRow() + 1, 1, out.length, LOG_HEADERS.length).setValues(out);
    return dashOut_({ ok: true, n: out.length });
  } finally {
    lock.releaseLock();
  }
}

/* ===================== 교사 대시보드(워크시트 답안 보기) =====================
 * worksheet-dashboard.html 이 GET ?action=dash&key=교사코드 로 탭 목록을,
 * ?action=dash&key=교사코드&sheet=탭이름 으로 그 탭의 답안을 읽어 갑니다.
 * 아래 DASHBOARD_KEY 를 정해 적은 뒤 배포해야 대시보드가 열려요.
 */
var DASHBOARD_KEY = "여기에_교사_확인코드";   // 예: "482915"
var DASH_SKIP_ = { "AI조사_기록": true, "학생": true, "학습기록": true };   // 대시보드 목록에서 뺄 탭(명단·개인코드, 학습 성장 관리 원자료)

function dashOut_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function dashCell_(v) { return v instanceof Date ? v.toISOString() : v; }

function dash_(p) {
  if (!DASHBOARD_KEY || DASHBOARD_KEY.indexOf("여기에") === 0) return dashOut_({ ok: false, error: "setup" });
  if (String(p.key || "") !== DASHBOARD_KEY) return dashOut_({ ok: false, error: "key" });
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!p.sheet) {
    var list = ss.getSheets().filter(function (sh) { return !DASH_SKIP_[sh.getName()]; }).map(function (sh) {
      var n = sh.getLastRow();
      var last = n >= 2 ? dashCell_(sh.getRange(n, 1).getValue()) : "";
      return { name: sh.getName(), rows: Math.max(n - 1, 0), last: last };
    });
    return dashOut_({ ok: true, sheets: list });
  }
  var sheet = ss.getSheetByName(String(p.sheet));
  if (!sheet) return dashOut_({ ok: false, error: "nosheet" });
  if (sheet.getLastRow() < 1) return dashOut_({ ok: true, sheet: sheet.getName(), header: [], rows: [] });
  var values = sheet.getDataRange().getValues();
  return dashOut_({
    ok: true,
    sheet: sheet.getName(),
    header: values[0].map(String),
    rows: values.slice(1).map(function (r) { return r.map(dashCell_); })
  });
}
