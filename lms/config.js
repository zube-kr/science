/* =====================================================================
   학습 관리 시스템 설정 — 선생님이 한 번만 고치면 모든 워크시트에 적용
   apiUrls: 학년별 워크시트 스프레드시트의 Apps Script 웹 앱 주소(…/exec).
            그 시트에 lms/code.gs 모듈을 넣어 두면, 그 학년 학생의 명단·학습 기록을 그 시트에서 관리해요.
   apiUrl : 예전 통합 시트('아화중_과학학습성장기록(2026)')의 주소.
            학년 시트에 아직 모듈이 없으면 그 학년은 이 주소를 그대로 써요(옮기는 동안 기록이 끊기지 않게).
            세 학년 모두 옮긴 뒤에는 비워도 돼요.
   둘 다 비워 두면 '시험 모드'로 기록이 이 기기 브라우저에만 저장됩니다.
   ===================================================================== */
window.LMS_CONFIG = {
  apiUrls: {
    1: "https://script.google.com/macros/s/AKfycbw5vnU4-PzBtzfB4SiJWCI9PMH8DWvBjYdp4NuDylHKhwrKwBR-zx9FlJU6p8-nNAZu/exec",   // 아화중_중1_워크시트
    2: "https://script.google.com/macros/s/AKfycbwSwS4qcP-m9l-iTmlXxVM9t3qbay9yeuJ92pKvAMG-kUvxqINIzx3fDG3_Fr6s7gaX/exec",   // 아화중_중2_워크시트
    3: "https://script.google.com/macros/s/AKfycbzwRey-af1BoWs7MKBSDzUsB5aM6zMV04YnDZiTCLasXkCFnGG17kZ_KVmnUx-uMxY1ZA/exec"    // 아화중_중3_워크시트
  },
  apiUrl: "https://script.google.com/macros/s/AKfycbxDTSv6FvuoTQGedh_eEkA4waI5OZtNkKq76tIhUJ2pue1xYZieSIL58AFTl6Fg5kCZ8A/exec",
};
