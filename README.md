# TypeStudy // 전기기사 필기 타이핑 학습기

Monkeytype 감성의 2단 오버레이 타이핑 UI에 **PDF → JSON 변환·검수 스튜디오**와 **GitHub 비공개 저장소 동기화**를 결합한 모듈형 웹 앱입니다.

## 폴더 구조

```text
type-study/
├── index.html                 # 메인 화면 (학습 / PDF변환 / 덱관리 / 설정 / 동기화)
├── css/
│   ├── 01-themes.css          # Monkey Dark, Carbon, Nord, Paper Light 테마
│   ├── 02-layout.css          # PC/태블릿 반응형 레이아웃, 편집기·모달 스타일
│   └── 03-typing.css          # 2단 오버레이 타이핑, Smooth Caret, 정타/오타 색상
├── js/
│   ├── 01-config.js           # 기본 설정, 테마, 기호사전 기본값, 진도/상태 관리
│   ├── 02-hangul-ime.js       # 한글 자소 분해, 도깨비불 처리, IME 조합 중 오타 판정
│   ├── 03-symbol-converter.js # 기호 변환(한/영), HWP 수식 복원, 원문-변환 어절 동기화
│   ├── 04-typing-engine.js    # 2단 오버레이 입력, 오타 글자 붉게 표시, Smooth Caret, 타건음
│   ├── 05-pdf-parser.js       # PDF.js 로더, CBT 2단 기출/요점정리 파서, WebP 영역 크롭
│   ├── 06-storage-db.js       # IndexedDB 로컬 저장소, JSON 내보내기/불러오기
│   ├── 07-github-sync.js      # GitHub 비공개 저장소 REST API 동기화
│   ├── 08-ui-converter.js     # PDF 변환·편집·드래그 크롭·AI 프롬프트 UI
│   ├── 09-ui-settings.js      # 설정, 기호 사전 CRUD, 덱 관리, 동기화 UI
│   └── 10-app.js              # 메인 컨트롤러, 단축키, 샘플 덱 자동 로드
└── sample-data/
    └── sample-ee-demo.json    # 불러오기 테스트용 전기기사 공식 연습 덱
```

## 배포 및 실행 방법

### 방법 1: GitHub Pages 무료 배포 (PC · 태블릿 동시 사용 추천)
1. GitHub에 앱 코드용 저장소(예: `typestudy-app`, Public 가능 — 여기에는 앱 코드만 올라가고 PDF/교재 데이터는 절대 올리지 않습니다)를 생성합니다.
2. 압축을 푼 `type-study` 폴더 안의 파일(`index.html`, `css/`, `js/`, `sample-data/`)을 저장소 최상단에 업로드합니다.
3. 저장소 **Settings → Pages → Branch: `main` / `/ (root)` → Save** 클릭.
4. 1~2분 뒤 생성되는 `https://<아이디>.github.io/typestudy-app/` 주소로 PC와 태블릿 브라우저에서 접속합니다.

### 방법 2: 로컬 바로 실행
- 압축을 푼 뒤 `index.html`을 브라우저로 열어도 동작합니다(단, PDF.js CDN 로드를 위해 인터넷 연결 필요).

## GitHub 비공개 동기화 설정 (무료)
1. 공부 데이터 전용 **Private(비공개)** 저장소 생성 (예: `typestudy-data`, `Add a README file` 체크).
2. GitHub **Settings → Developer settings → Personal access tokens → Fine-grained tokens**에서 `Only select repositories`로 `typestudy-data`만 지정하고 `Contents: Read and write` 권한으로 토큰 발급.
3. 앱의 **GitHub 동기화** 탭에 아이디, 저장소명, `main`, 토큰을 입력 → **연결 테스트** → **양방향 스마트 동기화**.
