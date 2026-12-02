// 중학교 2학년 워크시트(g2/) 공통 설정
// 원래 KISPP 과학실(프놈펜한국국제학교)에서 만든 워크시트를 이 사이트로 가져와 쓰고 있어요.
window.KISPP_CONFIG = {
  // ▣ 학생 워크시트 답안을 받을 구글 Apps Script 웹 앱 주소
  //   아화중_중2_워크시트 스프레드시트의 웹 앱(저장소 루트의 code-grade.gs)으로 보내요.
  //   제출하면 워크시트 제목 이름의 탭에 한 줄씩 쌓입니다.
  SUBMIT_URL: "https://script.google.com/macros/s/AKfycbwSwS4qcP-m9l-iTmlXxVM9t3qbay9yeuJ92pKvAMG-kUvxqINIzx3fDG3_Fr6s7gaX/exec",
  GRADE_TAB: "중2",
  // 탐구 학습 흐름 키트(js/inquiry-kit.js)가 단계별 기록을 보내는 주소 — 같은 중2 시트(code-grade.gs)의 '학습기록' 탭.
  // 시트 쪽 코드가 기록 기능을 모르면(예전 버전) 학생 기기에만 임시 저장했다가, 준비되면 보냅니다.
  LMS_URL: "https://script.google.com/macros/s/AKfycbwSwS4qcP-m9l-iTmlXxVM9t3qbay9yeuJ92pKvAMG-kUvxqINIzx3fDG3_Fr6s7gaX/exec",

  // ⑧ 별과 우주 워크시트는 답안을 JSON({ form, stuClass, stuNumber, name, '점수':'3/5', ... })으로 만들어요.
  // 루트 code.gs는 폼 형식(worksheet, grade, classNum, number, name, score, total, ...)만 읽으므로
  // 제출 직전에 이 형식으로 바꿔 보냅니다. 탭 이름은 "중2 Ⅷ 워크시트 제목"이 됩니다.
  toForm: function (p) {
    var out = new URLSearchParams();
    out.append("worksheet", "중2 Ⅷ " + (window.WS_TAB_TITLE || p.form || "별과 우주"));
    out.append("grade", "2");
    out.append("classNum", p.stuClass || "");
    out.append("number", p.stuNumber || "");
    out.append("name", p.name || "");
    var sc = String(p["점수"] || p.score || "").match(/^\s*(\d+)\s*\/\s*(\d+)\s*$/);
    if (sc) { out.append("score", sc[1]); out.append("total", sc[2]); }
    Object.keys(p).forEach(function (k) {
      if (["form", "stuClass", "stuNumber", "name", "점수", "score", "total", "grade", "worksheet", "classNum", "number"].indexOf(k) >= 0) return;
      var v = p[k];
      if (v === undefined || v === null) v = "";
      else if (typeof v === "object") v = JSON.stringify(v);
      out.append(k, String(v));
    });
    return out;
  }
  // 주소가 비어 있으면 화면에서 채점만 되고 스프레드시트로는 전송되지 않습니다.
};
