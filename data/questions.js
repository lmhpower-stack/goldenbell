/* =========================================================
   문제 은행 · 게임 설정  (이 파일만 고쳐서 올리면 문제가 바뀝니다)
   ---------------------------------------------------------
   ▶ 실제로 낼 문제 수와 난이도는 진행폰 대기 화면에서 고릅니다.
     여기 있는 문제는 '은행'이고, 진행폰이 조건에 맞게 골라 출제 목록을 만듭니다.

   level : 1 쉬움 · 2 보통 · 3 어려움
   type  : 'ox'      → O/X 버튼, 자동 판정
           'choice'  → 보기 버튼(options), 자동 판정
           'text'    → 주관식 입력, 진행폰에서 정답 묶음 체크
           'number'  → 숫자 입력, 가장 가까운 사람 승 (서든데스)
   round : 'ox'      → 1라운드 OX 은행
           'text'    → 2라운드 주관식 은행
           'final'   → 마지막 문제 (진행폰에서 '마지막 문제 포함'을 켜면 맨 끝에 출제)
           'revival' → 패자부활 문제 (진행폰 버튼으로 실행)
           'sudden'  → 서든데스 문제 (진행폰 버튼으로 실행)
   answer      : 정답 (ox는 'O'/'X', choice는 options 중 하나, number는 숫자)
   answerLabel : TV에 보여 줄 정답 문구 (없으면 answer 그대로)
   accept      : 주관식에서 '정답 후보'로 미리 체크해 둘 표기들 (띄어쓰기·대소문자 무시)
   contains    : 이 글자가 들어 있으면 미리 체크 (예: '아가베' → '블루 아가베'도 체크)
   note        : 정답 공개 때 TV에 나오는 한 줄 설명 (비워도 됨)
   time        : 이 문제만 제한시간(초)을 따로 줄 때
   id          : 겹치지 않게만 지으면 됩니다
   ========================================================= */
window.QUIZ = {
  title: '위스키 골든벨',
  subtitle: '2026 송년회',

  settings: {
    timeOX: 10,            // OX·보기 문제 기본 제한시간(초)
    timeText: 30,          // 주관식 기본 제한시간(초)
    timeNumber: 30,        // 서든데스(숫자) 기본 제한시간(초)
    readySeconds: 3,       // 문제가 뜬 뒤 3-2-1 카운트 (이동안은 답 못 냄)
    showNamesAtOrBelow: 3, // 생존자가 이 인원 이하일 때부터 TV에 이름 표시
    revivalMaxAlive: 5,    // 생존자가 이 인원 이하일 때 패자부활 버튼 활성화
    revivalMaxRevive: 5,   // 패자부활에서 부활하는 최대 인원 (맞힌 사람 중 빨리 낸 순, 0이면 제한 없음)
    lobbyShowNames: false, // 대기 화면 TV에 입장한 닉네임을 띄울지
    prizeText: '',         // 우승 화면 상품 문구 (비우면 '축하합니다! 오늘의 골든벨 주인공' 기본 문구)
    hostPin: '',           // 진행폰 PIN (비우면 묻지 않음)
    tension: true,         // 문제 푸는 동안 TV에서 심장 박동 긴장음
    // 시작 전 TV·참가자폰에 띄우는 규칙 안내 ({N}=패자부활이 열리는 생존 인원, {R}=부활 최대 인원)
    rules: [
      '폰 버튼으로 답해요 · 마감 전까지 바꿀 수 있어요 (바꾼 시각 기준)',
      '시간 안에 답을 안 내면 오답 → 탈락',
      '주관식은 띄어쓰기·흔한 표기 차이까지 정답으로 인정해요',
      '생존자가 모두 틀리면 전원 생존!',
      '생존 {N}명 이하가 되면 패자부활전 한 번 · 빨리 맞힌 {R}명 부활',
      '여럿 남으면 숫자 서든데스 · 가장 가까운 답 승 (동점은 먼저 낸 사람)'
    ],
    // 진행폰을 처음 열었을 때의 기본 구성 (진행폰에서 바꿀 수 있음)
    // difficulty: 'easy' 쉬움 위주 · 'normal' 보통 위주 · 'hard' 어려움 위주 · 'rise' 점점 어렵게
    defaultSetup: { ox: 5, text: 7, difficulty: 'rise', includeFinal: true },
    // 효과음: sounds 폴더의 mp3를 TV·진행폰에서 재생 (파일을 바꾸려면 같은 이름으로 덮어쓰기)
    // 경로를 '' 로 비우면 그 소리는 내장 합성음을 씁니다.
    volume: 1,             // 전체 음량 (0~1)
    soundVolume: { beat: 0.55, tick: 0.8, join: 0.6 },
    // 응원 이모티콘: 누가 보냈는지 TV에 안 나옴 (익명). O·X·숫자처럼 답을 흘릴 수 있는 이모티콘은 넣지 마세요. 끄려면 cheers: []
    // 진행폰·참가자폰은 폰(태블릿 포함)에서만 열림. PC·노트북은 TV 화면만. 끄려면 false
    phoneOnly: true,
    // 자동 진행: 진행폰 없이 TV가 알아서 진행 (TV에서 Enter/클릭으로 시작). 진행폰에서 언제든 수동으로 바꿀 수 있어요
    autoMode: true,
    autoTiming: { suspense: 1.5, showOX: 9, showText: 12, showRevival: 10, showSudden: 9 }, // 초: 공개 전 뜸 · 공개 화면 보여 주는 시간
    // 응원글: 참가자가 30자까지 이름 없이 TV에 띄움 (대기·정답 공개·우승 화면에서만). 끄려면 false
    cheerText: true,
    cheers: ['👏', '🔥', '🥃', '😂', '😱', '💪', '🎉', '❤️'],  // 소리별 음량 조절
    sounds: {
      tick: 'sounds/tick.mp3', ready: 'sounds/ready.mp3', start: 'sounds/start.mp3', beat: 'sounds/beat.mp3',
      lock: 'sounds/lock.mp3', correct: 'sounds/correct.mp3', wrong: 'sounds/wrong.mp3', revive: 'sounds/revive.mp3',
      finals: 'sounds/finals.mp3', bell: 'sounds/bell.mp3', fanfare: 'sounds/fanfare.mp3', join: 'sounds/join.mp3',
      undo: 'sounds/undo.mp3', appeal: 'sounds/appeal.mp3'
    }
  },

  questions: [
    // ── OX: 쉬움 = 누구나 아는 주류상식, 보통 = 맥주·와인·칵테일·소주 상식, 어려움 = 와인·주류 심화 ──
    { id: 'ox2', round: 'ox', type: 'ox', level: 1, q: '위스키는 병에 담긴 뒤에도 숙성 연수가 계속 늘어난다', answer: 'X',
      note: '숙성은 오크통 안에서만! 12년산은 10년을 묵혀도 12년산이에요.' },
    { id: 'ox3', round: 'ox', type: 'ox', level: 1, q: '스카치위스키는 스코틀랜드에서 증류·숙성해야 한다', answer: 'O',
      note: '증류도 숙성도 스코틀랜드에서 해야 스카치예요.' },
    { id: 'ox4', round: 'ox', type: 'ox', level: 1, q: '샤르도네는 레드 와인 품종이다', answer: 'X',
      note: '샤르도네는 대표적인 화이트 와인 품종이에요.' },
    { id: 'ox5', round: 'ox', type: 'ox', level: 1, q: '맥주의 쓴맛은 주로 홉에서 나온다', answer: 'O',
      note: '홉이 맥주의 쓴맛과 향을 맡아요.' },
    { id: 'ox6', round: 'ox', type: 'ox', level: 1, q: '막걸리는 증류주다', answer: 'X',
      note: '막걸리는 발효만 한 양조주예요.' },
    { id: 'ox7', round: 'ox', type: 'ox', level: 1, q: '럼은 사탕수수(즙이나 당밀)로 만든다', answer: 'O',
      note: '사탕수수즙이나 설탕을 만들고 남은 당밀로 만들어요.' },
    { id: 'ox8', round: 'ox', type: 'ox', level: 1, q: '보드카는 감자로만 만들 수 있다', answer: 'X',
      note: '밀·호밀·옥수수·감자 등 다양한 원료로 만들어요.' },
    { id: 'ox11', round: 'ox', type: 'ox', level: 3, q: '병에 적힌 숙성 연수(예: 12년)는 가장 오래된 원액 기준이다', answer: 'X',
      note: '가장 어린 원액 기준이에요. 12년이면 모든 원액이 12년 이상!' },
    { id: 'ox13', round: 'ox', type: 'ox', level: 2, q: '일본 사케는 쌀로 만든 증류주다', answer: 'X',
      note: '사케는 쌀을 발효시킨 양조주예요.' },
    { id: 'ox14', round: 'ox', type: 'ox', level: 2, q: '진의 핵심 향은 주니퍼베리(노간주 열매)에서 나온다', answer: 'O' },
    { id: 'ox16', round: 'ox', type: 'ox', level: 2, q: '셰리는 스페인의 주정강화 와인이다', answer: 'O',
      note: '셰리를 담았던 통은 위스키 숙성에도 인기예요.' },
    { id: 'ox19', round: 'ox', type: 'ox', level: 2, q: '라거는 상면발효 맥주다', answer: 'X',
      note: '라거는 하면발효, 에일이 상면발효예요.' },
    { id: 'ox20', round: 'ox', type: 'ox', level: 2, q: '샴페인은 병 안에서 2차 발효를 시켜 거품을 만든다', answer: 'O' },
    { id: 'ox22', round: 'ox', type: 'ox', level: 1, q: '안동소주는 증류주다', answer: 'O',
      note: '발효한 술을 증류해서 만들어요.' },
    { id: 'ox24', round: 'ox', type: 'ox', level: 1, q: '와인은 포도즙을 증류해서 만든다', answer: 'X',
      note: '포도즙을 발효시켜 만들어요. 와인을 증류하면 브랜디!' },
    { id: 'ox25', round: 'ox', type: 'ox', level: 1, q: '진토닉에 들어가는 술은 보드카다', answer: 'X',
      note: '이름 그대로 진(Gin)과 토닉워터예요.' },
    { id: 'ox31', round: 'ox', type: 'ox', level: 1, q: '레드 와인의 붉은색은 주로 포도 껍질에서 나온다', answer: 'O',
      note: '껍질째 담가 발효해서 색이 우러나요. 껍질을 빼면 화이트 와인처럼 맑아요.' },
    { id: 'ox32', round: 'ox', type: 'ox', level: 1, q: '맥주 거품을 만드는 기체는 산소다', answer: 'X',
      note: '발효 때 생긴 탄산가스(이산화탄소)예요. 일부 흑맥주는 질소도 써요.' },
    { id: 'ox33', round: 'ox', type: 'ox', level: 1, q: '도수 40도인 술은 술 100mL에 알코올이 40mL 들어 있다는 뜻이다', answer: 'O',
      note: '도수는 부피로 잰 알코올 비율(%)이에요.' },
    { id: 'ox34', round: 'ox', type: 'ox', level: 1, q: '일본 사케는 보통 맥주보다 도수가 낮다', answer: 'X',
      note: '사케는 보통 15도 안팎, 맥주는 5도 안팎이에요.' },
    { id: 'ox35', round: 'ox', type: 'ox', level: 1, q: '칵테일 ‘블러디 메리’에는 토마토 주스가 들어간다', answer: 'O',
      note: '보드카 + 토마토 주스가 기본이에요.' },
    { id: 'ox36', round: 'ox', type: 'ox', level: 1, q: '막걸리를 한자어로 ‘탁주(濁酒)’라고도 한다', answer: 'O',
      note: '흐릴 탁(濁) 자를 써요. 맑게 거른 술은 청주예요.' },
    { id: 'ox37', round: 'ox', type: 'ox', level: 2, q: '화이트 와인은 청포도로만 만들 수 있다', answer: 'X',
      note: '적포도도 껍질을 빼고 즙만 쓰면 화이트 와인이 돼요. 샴페인의 ‘블랑 드 누아’가 그 예!' },
    { id: 'ox38', round: 'ox', type: 'ox', level: 2, q: '데킬라라는 이름은 멕시코에서 만든 술에만 붙일 수 있다', answer: 'O',
      note: '원산지 보호를 받는 술이라 멕시코의 정해진 지역에서만 만들어요.' },
    { id: 'ox39', round: 'ox', type: 'ox', level: 2, q: '흑맥주의 검은색은 주로 볶은 맥아에서 나온다', answer: 'O',
      note: '커피 원두처럼 진하게 볶은 맥아가 색과 고소한 맛을 내요.' },
    { id: 'ox40', round: 'ox', type: 'ox', level: 2, q: 'IPA라는 맥주 이름의 ‘I’는 인도(India)를 뜻한다', answer: 'O',
      note: 'India Pale Ale. 영국에서 인도로 보내던 홉을 많이 넣은 맥주에서 나온 이름이에요.' },
    { id: 'ox41', round: 'ox', type: 'ox', level: 2, q: '독일식 밀맥주 ‘바이젠’은 이름처럼 밀을 넣어 만든다', answer: 'O',
      note: '바이젠(Weizen)은 독일어로 밀이에요.' },
    { id: 'ox42', round: 'ox', type: 'ox', level: 2, q: '포트 와인은 포르투갈의 주정강화 와인이다', answer: 'O',
      note: '포르투갈 포르투(Porto)에서 이름이 나왔어요.' },
    { id: 'ox43', round: 'ox', type: 'ox', level: 2, q: '아이리시 커피에는 위스키가 들어간다', answer: 'O',
      note: '뜨거운 커피 + 아이리시 위스키 + 설탕 + 크림이에요.' },
    { id: 'ox44', round: 'ox', type: 'ox', level: 2, q: '와인을 증류해서 만든 술을 브랜디라고 한다', answer: 'O',
      note: '브랜디는 ‘태운(증류한) 와인’이라는 네덜란드 말에서 나왔어요.' },
    { id: 'ox45', round: 'ox', type: 'ox', level: 2, q: '진로 소주의 상징 동물은 두꺼비다', answer: 'O',
      note: '두꺼비는 진로의 오랜 마스코트예요.' },
    { id: 'ox46', round: 'ox', type: 'ox', level: 2, q: '희석식 소주는 처음 나왔을 때보다 지금 도수가 더 높다', answer: 'X',
      note: '1960~70년대 희석식 소주는 30도였고, 지금은 16도 안팎까지 낮아졌어요.' },
    { id: 'ox47', round: 'ox', type: 'ox', level: 3, q: '보졸레 누보는 매년 11월 셋째 목요일에 출시된다', answer: 'O',
      note: '그해 수확한 포도로 만든 햇와인이라 출시일이 정해져 있어요.' },
    { id: 'ox48', round: 'ox', type: 'ox', level: 3, q: '샴페인 병 속 압력은 자동차 타이어 공기압보다 높다', answer: 'O',
      note: '샴페인은 5~6기압, 승용차 타이어는 2~2.5기압 정도예요. 그래서 병이 두꺼워요.' },
    { id: 'ox49', round: 'ox', type: 'ox', level: 3, q: '부르고뉴 지방 레드 와인의 대표 품종은 피노 누아다', answer: 'O',
      note: '부르고뉴 레드는 거의 피노 누아, 화이트는 샤르도네예요.' },
    { id: 'ox50', round: 'ox', type: 'ox', level: 3, q: '와인 라벨의 빈티지(연도)는 와인을 병에 담은 해를 뜻한다', answer: 'X',
      note: '포도를 수확한 해예요.' },
    // ── 주관식 ──
    { id: 't3', round: 'text', type: 'text', level: 1, q: '데킬라의 원료가 되는 식물은?',
      answer: '아가베', accept: ['아가베', '아가배', '용설란', 'agave'], contains: ['아가베', '아가배', '용설란', 'agave'],
      note: '그중에서도 블루 아가베로 만들어요.' },
    { id: 't4', round: 'text', type: 'text', level: 1, q: '‘샴페인’은 어느 나라의 지역 이름에서 나왔을까?',
      answer: '프랑스', answerLabel: '프랑스 (샹파뉴 지방)',
      accept: ['프랑스', 'france', '불란서'], contains: ['프랑스', 'france'],
      note: '프랑스 샹파뉴(Champagne) 지방의 이름이에요.' },
    { id: 't9', round: 'text', type: 'text', level: 2, q: '야마자키, 히비키를 만드는 일본의 주류 회사는?',
      answer: '산토리', accept: ['산토리', 'suntory', '선토리'], contains: ['산토리', '선토리', 'suntory'] },
    { id: 't10', round: 'text', type: 'text', level: 1, q: '빵을 부풀리고 맥주를 발효시키는 미생물은?',
      answer: '효모', accept: ['효모', '이스트', 'yeast'], contains: ['효모', '이스트'] },
    { id: 't12', round: 'text', type: 'text', level: 1, q: '칵테일 ‘모히토’에 들어가는 대표적인 허브는?',
      answer: '민트', accept: ['민트', '박하', 'mint', '애플민트', '스피어민트', '민트잎'], contains: ['민트', '박하', 'mint'] },
    { id: 't13', round: 'text', type: 'text', level: 1, q: '위스키를 큰 얼음 위에 부어 마시는 방법을 부르는 말은?',
      answer: '온더록스', accept: ['온더록스', '온더락', '온더록', '온더락스', 'ontherocks', 'ontherock', '언더락', '언더록', '언더락스'], contains: ['온더', 'rock', '언더락', '언더록'],
      note: '흔히 ‘언더락’이라고 부르지만 바른 말은 ‘온더록스’예요.' },
    { id: 't14', round: 'text', type: 'text', level: 1, q: '아일랜드 더블린에서 탄생한 대표적인 흑맥주 브랜드는?',
      answer: '기네스', accept: ['기네스', 'guinness', '기네즈'], contains: ['기네스', 'guinness'] },
    { id: 't7', round: 'text', type: 'text', level: 3, q: '숙성 중 증발해 사라지는 위스키를 부르는 말은?',
      answer: '엔젤스 셰어', accept: ['엔젤스셰어', '엔젤스쉐어', '엔젤셰어', '엔젤쉐어', '앤젤스셰어', '앤젤스쉐어', 'angelsshare', '천사의몫'],
      contains: ['엔젤스셰어', '엔젤스쉐어', '엔젤셰어', '엔젤쉐어', '앤젤스셰어', '앤젤스쉐어', 'angelsshare'] },
    { id: 't16', round: 'text', type: 'text', level: 1, q: '헤네시·레미 마르탱·마르텔이 만드는 브랜디 종류는?',
      answer: '코냑', accept: ['코냑', '꼬냑', '코냐크', 'cognac', '꼬냐크', '꼬냐끄', '코냐끄'], contains: ['코냑', '꼬냑', '코냐', '꼬냐', 'cognac'] },
    { id: 't22', round: 'text', type: 'text', level: 3, q: '데킬라 등급 중 오크통에서 1~3년 숙성한 것은?',
      answer: '아녜호', accept: ['아녜호', '아네호', '아녜요', 'anejo', 'añejo'],
      note: '2개월~1년은 레포사도, 3년 이상은 엑스트라 아녜호예요.' },
    { id: 't23', round: 'text', type: 'text', level: 1, q: '소주와 맥주를 섞어 만드는 술을 줄여서 부르는 말은?',
      answer: '소맥', accept: ['소맥', '쏘맥', '소맥주', '소주맥주'], contains: ['소맥', '쏘맥'] },
    { id: 't24', round: 'text', type: 'text', level: 1, q: '거품이 나는 와인을 통틀어 부르는 말은? (○○○○ 와인)',
      answer: '스파클링', accept: ['스파클링', '스파클링와인', '스파클링 와인', '발포성', '발포성와인', 'sparkling', 'sparklingwine'], contains: ['스파클링', '스파크링', '발포', 'sparkling'],
      note: '샴페인은 특정 지역에서 만든 스파클링 와인에만 쓰는 이름이에요.' },
    { id: 't31', round: 'text', type: 'text', level: 1, q: '레스토랑에서 와인을 골라 주고 서빙하는 와인 전문가를 부르는 말은?',
      answer: '소믈리에', accept: ['소믈리에', '쏘믈리에', '소물리에', '소믈리에르', 'sommelier'], contains: ['소믈리', '쏘믈리', '소물리', 'sommelier'] },
    { id: 't32', round: 'text', type: 'text', level: 1, q: '칵테일 재료를 넣고 흔들어 섞는, 뚜껑 달린 통을 부르는 말은?',
      answer: '셰이커', accept: ['셰이커', '쉐이커', '세이커', '쉐이커통', '셰이커통', '칵테일셰이커', '칵테일쉐이커', 'shaker'], contains: ['셰이커', '쉐이커', '세이커', 'shaker'] },
    { id: 't33', round: 'text', type: 'text', level: 1, q: '독일 뮌헨에서 매년 가을 열리는 세계 최대 맥주 축제는?',
      answer: '옥토버페스트', accept: ['옥토버페스트', '옥토버페스티벌', '오크토버페스트', '옥토버훼스트', '옥토버패스트', 'oktoberfest', 'octoberfest', '10월축제'], contains: ['옥토버', '오크토버', 'oktober', 'october'] },
    { id: 't34', round: 'text', type: 'text', level: 1, q: '위스키에 탄산수와 얼음을 넣어 길게 마시는 음료를 부르는 말은?',
      answer: '하이볼', accept: ['하이볼', '하이보루', '위스키하이볼', '위스키소다', 'highball'], contains: ['하이볼', 'highball'] },
    { id: 't35', round: 'text', type: 'text', level: 2, q: '와인을 공기와 닿게 하거나 앙금을 거르려고 다른 유리병에 천천히 옮겨 따르는 것을 부르는 말은?',
      answer: '디캔팅', accept: ['디캔팅', '디켄팅', '데캔팅', '디캔트', 'decanting', 'decant'], contains: ['디캔', '디켄', '데캔', 'decant'] },
    { id: 't36', round: 'text', type: 'text', level: 2, q: '생맥주를 영어로 부르는 말은? (○○○○ 비어)',
      answer: '드래프트', accept: ['드래프트', '드래프트비어', '드래프트맥주', '드레프트', '드래프', 'draft', 'draught', 'draftbeer', 'draughtbeer'], contains: ['드래프트', '드레프트', 'draft', 'draught'] },
    { id: 't37', round: 'text', type: 'text', level: 2, q: '보드카에 오렌지 주스를 섞은 칵테일 이름은?',
      answer: '스크루드라이버', accept: ['스크루드라이버', '스크류드라이버', '스쿠루드라이버', '드라이버', 'screwdriver'], contains: ['스크루', '스크류', 'screwdriver'] },
    { id: 't38', round: 'text', type: 'text', level: 2, q: '마오타이·우량예로 유명한 중국의 대표 증류주 종류는?',
      answer: '백주', accept: ['백주', '바이주', '빼갈', '배갈', '고량주', 'baijiu'], contains: ['백주', '바이주', '고량주', 'baijiu'],
      note: '수수(고량)로 많이 빚어서 고량주라고도 불러요.' },
    { id: 't39', round: 'text', type: 'text', level: 2, q: '칵테일을 만들 때 술의 양을 재는 작은 계량컵을 부르는 말은?',
      answer: '지거', accept: ['지거', '지거컵', '지가', '지거잔', 'jigger'], contains: ['지거', 'jigger'] },
    { id: 't40', round: 'text', type: 'text', level: 3, q: '샴페인 병목을 칼로 쳐서 단번에 따는 기술을 부르는 말은?',
      answer: '사브라주', accept: ['사브라주', '사브라쥬', '사브라지', '사베링', '사브레', 'sabrage', 'sabering'], contains: ['사브라', 'sabrage', 'saber'],
      note: '옛 기병들이 승리를 축하하며 칼로 따던 데서 나왔다고 해요.' },
    { id: 't41', round: 'text', type: 'text', level: 3, q: '이탈리아 베네토 지역에서 만드는 거품 와인으로, 칵테일 ‘아페롤 스프리츠’에도 들어가는 것은?',
      answer: '프로세코', accept: ['프로세코', '프로세꼬', '프로쎄코', '프로세카', 'prosecco'], contains: ['프로세코', '프로세꼬', '프로쎄코', 'prosecco'] },
    { id: 't42', round: 'text', type: 'text', level: 3, q: '세계에서 가장 많이 재배되는 레드 와인 포도 품종은?',
      answer: '카베르네 소비뇽', accept: ['카베르네소비뇽', '까베르네소비뇽', '카베르네쇼비뇽', '까베르네쇼비뇽', '카베르넷소비뇽', '까쇼', '카쇼', 'cabernetsauvignon'], contains: ['카베르네', '까베르네', 'cabernet'],
      note: '흔히 ‘까쇼’라고 불러요. 2위는 메를로예요.' },
    // ── 마지막 문제 · 패자부활 · 서든데스 ──
    { id: 't8', round: 'final', type: 'text', level: 3,
      q: '‘샴페인의 아버지’로 불리는 17세기 프랑스 수도사의 이름은? (동 ○○○)',
      answer: '페리뇽', accept: ['페리뇽', '동페리뇽', '돔페리뇽', '돔페리농', '동페리농', '페리농', '페리뇬', 'perignon', 'domperignon'],
      contains: ['페리뇽', '페리농', 'perignon'],
      note: '그의 이름을 딴 샴페인이 ‘돔 페리뇽’이에요. 실제로 샴페인을 처음 만든 사람은 아니라는 게 정설이에요.' },
    { id: 'rev', round: 'revival', type: 'choice',
      q: '맥주 ‘필스너’가 처음 태어난 나라는?',
      options: ['독일', '체코', '벨기에', '영국'], answer: '체코',
      note: '1842년 체코 플젠(Plzeň)에서 처음 만들어져 그 도시 이름이 붙었어요.' },
    { id: 'rev2', round: 'revival', type: 'choice',
      q: '칵테일 ‘마가리타’를 낼 때 잔 테두리에 묻히는 것은?',
      options: ['설탕', '소금', '후추', '시나몬'], answer: '소금',
      note: '데킬라·라임과 잘 어울리는 소금을 잔 테두리에 둘러요 (솔트 림).' },
    { id: 'sd', round: 'sudden', type: 'number',
      q: '하이트진로의 뿌리인 ‘진로 소주’가 처음 만들어진 해는? (연도 4자리)',
      answer: 1924, unit: '년', answerLabel: '1924년',
      note: '1924년 평안남도 용강의 진천양조상회에서 시작했어요.' },
    { id: 'sd2', round: 'sudden', type: 'number',
      q: '독일 뮌헨의 맥주 축제 ‘옥토버페스트’가 처음 열린 해는? (연도 4자리)',
      answer: 1810, unit: '년', answerLabel: '1810년',
      note: '바이에른 왕세자 루트비히의 결혼 축하 행사에서 시작됐어요.' }
  ]
};
