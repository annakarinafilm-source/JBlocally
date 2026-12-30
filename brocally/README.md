# 브로컬리: 문턱너머 동네가게

전북 14개 시·군의 전통시장과 동네가게를 거리와 취향으로 찾고, ‘갈게요’로 사장님과 이어지는 웹앱입니다. 휴대폰 홈 화면에 설치할 수 있습니다.

## 인터넷에 올리기 (10분)

1. 받은 압축 파일을 풉니다. `brocally` 폴더가 생깁니다.
2. [app.netlify.com](https://app.netlify.com)에서 가입하고 **로그인합니다.** 로그인하지 않고 올리면 서버가 설치되지 않습니다.
3. [app.netlify.com/drop](https://app.netlify.com/drop)에 `brocally` 폴더를 통째로 끌어다 놓습니다.
4. 1~3분 뒤 `https://이름.netlify.app` 주소가 나옵니다. Project configuration에서 이름을 바꿀 수 있습니다.
5. 주소 뒤에 `/api/config`를 붙여 열어 봅니다. `{"ai":true,"push":"..."}`처럼 나오면 서버까지 켜진 것입니다. ‘찾을 수 없음’이 나오면 아래 ‘서버가 안 켜질 때’를 보세요.

올린 앱은 처음에 비공개입니다. Netlify에서 Make public을 눌러야 다른 사람이 열 수 있습니다.

약속과 가게를 담는 저장소는 저절로 생깁니다.

### 선택 설정 (Project configuration > Environment variables)

| 이름 | 하는 일 |
| --- | --- |
| `ANTHROPIC_API_KEY` | 넣지 않아도 됩니다. Netlify가 자동으로 AI를 연결하고 Netlify 크레딧에서 차감합니다. 직접 만든 인증키를 쓰고 싶을 때만 넣습니다. |
| `ADMIN_KEY` | 12자 이상. `/admin.html`에서 등록 가게를 확인하거나 숨길 때 씁니다. |
| `AI_DAILY_LIMIT` | 하루 AI 호출 수. 기본 300. 크레딧이 빨리 줄면 낮춥니다. |
| `ANTHROPIC_MODEL` | 기본 `claude-haiku-5-5` |

값을 넣은 뒤에는 Deploys에서 다시 배포해야 적용됩니다. 열쇠는 이 폴더의 파일에 적지 마세요.

### 서버가 안 켜질 때

폴더를 GitHub 저장소에 올리고 Netlify의 Add new project > Import an existing project로 연결하세요. 설정은 `netlify.toml`에 들어 있습니다.

## 발표장 비상용: 노트북에서 돌리기

[Node.js](https://nodejs.org) 20 이상을 설치하고 이 폴더에서 실행합니다. 인터넷이 될 때 `npm install`을 미리 해 두세요.

```
npm install
npm start
```

화면에 나온 주소를 같은 와이파이의 휴대폰에서 엽니다. 이 방식에서는 휴대폰에 앱 설치와 닫힌 상태의 알림이 되지 않습니다.

## 구조

- `public/index.html` 화면, `public/sw.js` 오프라인과 알림
- `lib/core.mjs` 서버 규칙, `lib/prompts.mjs` AI에게 시키는 일
- `netlify/functions` Netlify 연결, `server.mjs` 노트북 실행
- `npm run check` 서버 시험

## 누가 무엇을 볼 수 있나

- 약속은 보낸 손님과 그 가게 사장님만 봅니다. 시연용 가상 가게의 약속은 누구나 볼 수 있습니다.
- 회원가입 대신 기기에 저장된 열쇠로 구분합니다. 브라우저 자료를 지우면 열쇠도 사라지므로, 사장님은 알림 화면의 QR로 다른 기기에도 연결해 두세요.
- 기존 가게를 ‘우리 가게예요’로 등록하면 운영자가 확인할 때까지 따로 표시됩니다.
- 약속은 7일, 시연용 약속은 1일 뒤 지워집니다.

## 자료 출처

전북경제포털(전통시장·상점가 현황, 특성화시장), 전주시 비짓전주, 한국관광공사, 전북 소상공인 데이터 분석 요약보고서. 일부 자료는 비상업 이용만 허용되고 변경이 제한됩니다. 상업 서비스로 바꾸기 전에 이용 허락을 받으세요.
