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
 * ※ 이 스크립트는 답안을 받기만 하고, 교사 코드 없이는 답안을 돌려주지 않습니다.
 *   (게임 랭킹용 공개 읽기 기능은 code.gs 쪽에만 있습니다.)
 * ※ 이 저장소에 올라간 파일에는 실제 교사 코드를 적지 않습니다.
 */

function doPost(e) {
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
  if (e && e.parameter && e.parameter.action === "dash") return dash_(e.parameter);
  return ContentService.createTextOutput(
    "이 웹 앱은 아화중학교 과학 워크시트 답안을 받는 용도입니다. POST 요청으로 사용해 주세요."
  );
}

/* ===================== 교사 대시보드(워크시트 답안 보기) =====================
 * worksheet-dashboard.html 이 GET ?action=dash&key=교사코드 로 탭 목록을,
 * ?action=dash&key=교사코드&sheet=탭이름 으로 그 탭의 답안을 읽어 갑니다.
 * 아래 DASHBOARD_KEY 를 정해 적은 뒤 배포해야 대시보드가 열려요.
 */
var DASHBOARD_KEY = "여기에_교사_확인코드";   // 예: "482915"
var DASH_SKIP_ = { "AI조사_기록": true };      // 대시보드 목록에서 뺄 탭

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
