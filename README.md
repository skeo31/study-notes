# Study Notes

강민석의 과목별 공부 자료실 · https://skeo31.github.io/study-notes/

## 폴더

| 폴더 | 과목 |
|---|---|
| `stats/` | 확률과 통계 |
| `calc/` | 미적분 |
| `aibigdata/` | 인공지능과 빅데이터 (글꼴·그림·KaTeX·문제 데이터 포함) |
| `ethics/` | AI 윤리 |
| `philosophy/` | 서양철학 |
| `english/` | 대학영어 |
| `cprog/`, `python/` | 아직 자료 없음 (manifest에만 등록) |

## 자료 추가 방법

1. 과목 폴더에 HTML 파일을 올린다.
2. `manifest.json`의 해당 과목 목록에 `{"file": "파일이름.html", "title": "보여줄 제목"}`을 추가한다.
3. 두 파일을 **한 커밋에 같이** 올린다. 연달아 커밋하면 앞의 배포가 취소된다.

## 파일 이름 규칙

- 영어 소문자, 숫자, 하이픈(`-`)만 쓴다. 한글·대문자·공백·점은 404의 원인이 된다.
- 앞에 단원 번호를 붙이고 내용을 영어로 짧게 쓴다. 예: `6-2-population-mean-estimation.html`
- HTML 파일은 `<!doctype html>`, `<meta charset="utf-8">`, `<meta name="viewport">`, `<title>`을 갖춰야 폰에서 제대로 보인다.

## 기타

- `404.html`은 예전 파일 주소로 들어오면 새 주소로 자동 이동시킨다. 파일 이름을 바꾸면 여기와 `index.html`의 `moved` 목록에 옛 주소 → 새 주소를 추가한다.
- 즐겨찾기·최근 기록은 각 기기의 브라우저에만 저장된다.
