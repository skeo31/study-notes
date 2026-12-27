# 수능 Notes 로그인 유지 서버

이 폴더는 Cloudflare Workers와 D1에 배포하는 별도 인증 서버입니다. GitHub Pages에서 학습 앱을 계속 사용합니다. 공식 앱의 로그인 화면은 이 서버의 POST /config에서 공개 웹 클라이언트 ID만 받아옵니다. 운영 ID를 저장소에 넣지 않습니다. ID는 로그인 시 브라우저에서 볼 수 있으며, 보안 비밀번호와 갱신 토큰은 서버에서만 처리합니다.

## 기존 서비스 업데이트

1. 기존 Worker **study-notes-auth**에서 Settings → Builds를 엽니다. GitHub의 Cloudflare Workers and Pages 설치에 현재 저장소 권한이 있어야 합니다. 저장소를 다시 만들었다면 이름이 같아도 기존 연결을 확인하세요. 필요하면 이 Worker의 Git 저장소 연결만 해제하고 현재 저장소를 다시 연결하세요. D1, 세션 암호화 키와 Google 설정은 유지합니다.
2. 저장소는 `skeo31/study-notes`, 프로덕션 브랜치는 `main`, 루트는 `/auth-server`, 배포 명령은 `npm run deploy`입니다. 빌드 명령은 비워 둡니다. 배포 내역에서 새 커밋과 활성 버전을 확인하세요.
3. [배포 버전 확인](https://study-notes-auth.minseok7807.workers.dev/health)에서 서비스명과 서버 버전만 확인합니다. 1.5.1부터 제공하는 이 경로는 실제 Google 권한이나 DB 연결까지 검증하지 않습니다.
4. 새 브라우저 프로필에서 공식 사이트의 Drive 연결 창을 열어 ID 입력 없이 Google 로그인 버튼이 표시되는지 확인합니다. 이후 테스트 계정으로 연결, 재실행, 동기화, 기기 연결 중지를 확인합니다.

## 처음 설정할 때

1. [Google 인증 플랫폼의 클라이언트](https://console.cloud.google.com/auth/clients)에서 현재 수능 Notes에 사용하는 **같은 프로젝트의 기존 웹 클라이언트**를 확인하세요. 승인된 JavaScript 원본에 `https://skeo31.github.io`가 있어야 합니다. Google Drive API와 기존 `drive.appdata` 권한을 사용합니다. 별도 프로젝트로 바꾸면 기존 앱 전용 자료에 접근하지 못할 수 있습니다.
2. 개인 컴퓨터 터미널에서 `openssl rand -base64 32`를 실행해 암호화 키를 만드세요. Node.js를 쓸 경우 `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`도 가능합니다. 키를 안전하게 보관하세요. 채팅이나 GitHub에 보내지 마세요.
3. [Cloudflare에 인증 서버 배포](https://deploy.workers.cloudflare.com/?url=https://github.com/skeo31/study-notes/tree/main/auth-server)를 열어 서버용 저장소와 D1 데이터베이스를 만드세요. 요금제와 한도를 확인한 뒤 진행하세요. DB 바인딩 이름은 `DB`, 앱 원본은 `https://skeo31.github.io`로 둡니다. 배포 명령은 `npm run deploy`로 지정하세요. 데이터베이스 마이그레이션과 Worker 배포를 순서대로 실행합니다.
4. 아래 세 값은 **Cloudflare의 Worker Secrets**에만 입력하세요. 설정 중 입력란이 보이지 않으면 배포한 Worker의 Settings → Variables and Secrets에서 Secret 유형으로 추가하고 다시 배포하세요. 빌드 로그, 코드, 일반 공개 변수에 넣지 마세요.
5. Worker 주소와 공식 사이트의 원본을 확인합니다. 새 환경을 운영할 때는 앱의 고정 서버 주소와 콘텐츠 보안 정책을 함께 점검하세요. 운영 중인 서비스의 비밀값은 새로 생성하거나 덮어쓰지 마세요.
6. 공식 앱의 Drive 연결 창에서 **Google 계정으로 로그인**을 누르고 기존 계정으로 승인하세요. 새 기기에서도 한 번씩 승인합니다. 공용 기기에서는 연결하지 마세요.

| Secret | 입력값 |
| --- | --- |
| GOOGLE_CLIENT_ID | 기존 웹 클라이언트 ID 전체 |
| GOOGLE_CLIENT_SECRET | 해당 클라이언트의 보안 비밀번호 |
| SESSION_KEY | 2단계에서 만든 32바이트 키의 Base64 값 |

## 기존 GitHub 저장소에서 배포하는 경우

3단계에서 새 저장소를 만들지 않고 기존 저장소를 연결할 수 있습니다. 같은 Cloudflare 계정에 인증 전용 D1 데이터베이스 `study-notes-auth`를 먼저 만드세요. Workers에서 프로젝트 이름은 `study-notes-auth`, Path는 `/auth-server`, 배포 명령은 `npm run deploy`로 설정합니다. 빌드 명령은 비워 두고 미리보기 빌드는 끄세요. Google 인증 정보와 암호화 키는 빌드 변수에 입력하지 마세요.

기본 설정의 ID가 모두 0이면 배포 스크립트가 Wrangler로 D1 목록을 조회해 이름이 정확히 일치하는 데이터베이스 하나를 찾습니다. 배포 계정에 D1 조회 및 수정 권한이 필요합니다. 실제 ID는 임시 설정에만 넣으며 저장소에 올릴 필요가 없습니다. 명시적으로 ID를 지정한 기존 설정은 그대로 사용합니다. 마이그레이션이 실패하면 Worker 배포도 중단합니다.

## 연결 확인과 해제

- 첫 연결 시 자동 병합 안내를 표시하고, 계정 확인 후 기기 복구 사본을 만듭니다. 기존 기기에서는 Drive의 permissionId와 기기에 연결된 계정이 일치해야 합니다. 개인 기록은 사용하지 말고 별도 브라우저 프로필과 테스트 계정으로 확인하세요.
- 연결 후 앱을 완전히 닫고 다시 열어 계정 선택 없이 동기화되는지 확인하세요. 오프라인 상태에서는 기기에 저장된 기록을 유지하고 네트워크가 돌아오면 재시도합니다.
- **이 기기 연결 중지**를 누르면 기기의 키와 서버 세션을 삭제합니다. 서버 삭제를 확인할 수 없으면 안내가 표시됩니다. 전체 계정의 승인 해제가 필요하면 [Google 계정의 연결 관리](https://myaccount.google.com/connections)를 이용하세요. 다른 기기에도 영향을 줄 수 있습니다.
- 로그인 유지 기간은 기기별로 최초 연결 또는 마지막 Google 토큰 갱신 성공 시점부터 180일입니다. 계속 갱신하면 최초 연결 후 180일이 지나도 유지됩니다. 기존 세션은 유효 기간 안에 갱신에 성공하면 새 기준을 적용합니다. 오프라인 사용, 인증 요청값 조회, 갱신 실패로는 연장되지 않습니다. Google이 권한을 취소하거나 브라우저 저장소가 지워지면 더 일찍 재연결해야 합니다. 외부 앱이 Google의 Testing 상태이면 이 권한의 갱신 토큰은 보통 7일 후 만료됩니다. 배포 상태를 바꾸기 전에 대상 사용자와 Google의 검증 요건을 확인하세요.
- 갱신 토큰이 발급되지 않으면 새 연결은 완료되지 않습니다. 장기 연결을 다시 승인하려면 먼저 모든 기기의 저장 상태를 확인하고 Google 계정에서 기존 앱 승인을 해제한 뒤 재연결하세요. 앱 전용 데이터를 삭제하는 옵션은 선택하지 마세요.
- 서버 중단 중에도 기기 저장 기능을 사용할 수 있습니다. 새 기기 로그인과 인증 갱신은 서버 복구 후 다시 시도하세요. 일시적인 장애가 발생했을 때 세션을 지우거나 재발급할 필요는 없습니다.

## 보관 범위와 운영

서버는 권한 코드 교환과 계정 확인, 토큰 갱신만 처리합니다. 학습 파일과 기록은 브라우저가 Drive와 직접 주고받습니다. 서버가 발급받는 권한은 앱 전용 공간에 접근할 수 있으므로 신뢰하는 운영자만 서버와 비밀값에 접근하도록 하세요. 여러 GitHub Pages 프로젝트가 같은 원본을 공유하므로 같은 원본에서 신뢰할 수 없는 스크립트를 실행하지 마세요.

D1에 기기별 공개 키, 임의의 세션 ID와 일회용 요청값, Drive 계정 식별자, AES-GCM으로 암호화한 갱신 토큰, 만료 시각을 보관합니다. 만료된 세션은 즉시 거부하고 매일 정리합니다. 장기 로그인 시 개인 키는 내보내기가 불가능한 형태로 기기 IndexedDB에 남고 접근 토큰은 메모리에서만 사용합니다. 서버 로그에 요청 본문과 인증 헤더를 남기지 마세요. 운영 시 요청 제한을 설정하고 사용량을 확인하세요.

## 터미널에서 설치하는 경우

Node.js 24에서 `node --test worker.test.mjs`로 가상 Google 응답과 메모리 SQLite를 사용하는 테스트를 실행할 수 있습니다. 테스트에 계정은 필요하지 않습니다. 직접 배포하려면 이 폴더에서 다음 순서로 진행하세요.

```sh
npm install
npx wrangler login
# 기존 서비스를 갱신할 때는 연결된 계정과 D1 이름을 확인합니다.
npx wrangler whoami
npx wrangler d1 list
# 최초 설치 시에만 같은 계정에 D1이 없는 경우 다음 명령을 사용합니다.
# npx wrangler d1 create study-notes-auth
npm run deploy
```

최초 설치 시에만 아래 명령으로 누락된 비밀값을 등록하세요. 이미 설정한 `SESSION_KEY`를 새 값으로 교체하면 기존 로그인 세션의 갱신 토큰을 읽을 수 없게 됩니다.

```sh
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
npx wrangler secret put SESSION_KEY
```

[Google 인증 코드 팝업](https://developers.google.com/identity/oauth2/web/guides/use-code-model) · [갱신 토큰 만료](https://developers.google.com/identity/protocols/oauth2#expiration) · [Cloudflare 배포](https://developers.cloudflare.com/workers/platform/deploy-buttons/) · [Worker Secrets](https://developers.cloudflare.com/workers/configuration/secrets/)
