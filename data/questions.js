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
      '주관식 오타·표기 차이는 진행자가 판정해요 · 억울하면 폰의 🙋 이의신청',
      '생존자가 모두 틀리면 전원 생존!',
      '생존 {N}명 이하가 되면 패자부활전 한 번 (진행자가 열어요) · 빨리 맞힌 {R}명 부활',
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
    cheers: ['👏', '🔥', '🥃', '😂', '😱', '💪', '🎉', '❤️'],  // 소리별 음량 조절
    sounds: {
      tick: 'sounds/tick.mp3', ready: 'sounds/ready.mp3', start: 'sounds/start.mp3', beat: 'sounds/beat.mp3',
      lock: 'sounds/lock.mp3', correct: 'sounds/correct.mp3', wrong: 'sounds/wrong.mp3', revive: 'sounds/revive.mp3',
      finals: 'sounds/finals.mp3', bell: 'sounds/bell.mp3', fanfare: 'sounds/fanfare.mp3', join: 'sounds/join.mp3',
      undo: 'sounds/undo.mp3', appeal: 'sounds/appeal.mp3'
    }
  },

  questions: [
    /* ---------------- 1라운드 OX 은행 ---------------- */
    { id: 'ox1', round: 'ox', type: 'ox', level: 2, q: '미국 법상 ‘버번’이라는 이름은 미국에서 만든 위스키에만 붙일 수 있다', answer: 'O',
      note: '1964년 미국 의회가 버번을 ‘미국 고유의 술’로 지정했어요.' },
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
    { id: 'ox9', round: 'ox', type: 'ox', level: 2, q: '스카치위스키는 영어로 ‘Whiskey’가 아니라 ‘Whisky’로 쓴다', answer: 'O',
      note: '스코틀랜드·일본은 e 없이, 아일랜드·미국은 대체로 e를 넣어요.' },
    { id: 'ox10', round: 'ox', type: 'ox', level: 2, q: '블렌디드 스카치위스키는 몰트위스키와 그레인위스키를 섞은 것이다', answer: 'O',
      note: '몰트끼리만 섞으면 ‘블렌디드 몰트’라고 따로 불러요.' },
    { id: 'ox11', round: 'ox', type: 'ox', level: 2, q: '병에 적힌 숙성 연수(예: 12년)는 가장 오래된 원액 기준이다', answer: 'X',
      note: '가장 어린 원액 기준이에요. 12년이면 모든 원액이 12년 이상!' },
    { id: 'ox12', round: 'ox', type: 'ox', level: 2, q: '버번은 한 번도 쓰지 않은 새 오크통(안쪽을 그을린 통)에서 숙성해야 한다', answer: 'O',
      note: '새 통에서 나오는 진한 바닐라·캐러멜 향이 버번의 특징이에요.' },
    { id: 'ox13', round: 'ox', type: 'ox', level: 2, q: '일본 사케는 쌀로 만든 증류주다', answer: 'X',
      note: '사케는 쌀을 발효시킨 양조주예요.' },
    { id: 'ox14', round: 'ox', type: 'ox', level: 2, q: '진의 핵심 향은 주니퍼베리(노간주 열매)에서 나온다', answer: 'O' },
    { id: 'ox15', round: 'ox', type: 'ox', level: 2, q: '‘캐스크 스트렝스’는 물을 타지 않고 통에서 나온 도수 그대로 병입한 위스키다', answer: 'O' },
    { id: 'ox16', round: 'ox', type: 'ox', level: 2, q: '셰리는 스페인의 주정강화 와인이다', answer: 'O',
      note: '셰리를 담았던 통은 위스키 숙성에도 인기예요.' },
    { id: 'ox17', round: 'ox', type: 'ox', level: 2, q: '갓 증류한 위스키 원액은 무색투명하다', answer: 'O',
      note: '호박색은 오크통에서 숙성되며 생겨요.' },
    { id: 'ox18', round: 'ox', type: 'ox', level: 3, q: '스카치위스키는 알코올 도수 40% 이상으로 병입해야 한다', answer: 'O' },
    { id: 'ox19', round: 'ox', type: 'ox', level: 2, q: '라거는 상면발효 맥주다', answer: 'X',
      note: '라거는 하면발효, 에일이 상면발효예요.' },
    { id: 'ox20', round: 'ox', type: 'ox', level: 2, q: '샴페인은 병 안에서 2차 발효를 시켜 거품을 만든다', answer: 'O' },
    { id: 'ox21', round: 'ox', type: 'ox', level: 3, q: '잭 다니엘스는 숙성 전에 단풍나무 숯으로 원액을 거른다', answer: 'O',
      note: '‘링컨 카운티 프로세스’라고 불러요.' },
    { id: 'ox22', round: 'ox', type: 'ox', level: 1, q: '안동소주는 증류주다', answer: 'O',
      note: '발효한 술을 증류해서 만들어요.' },
    { id: 'ox23', round: 'ox', type: 'ox', level: 2, q: '싱글몰트의 ‘싱글’은 오크통 하나에서 나온 원액이라는 뜻이다', answer: 'X',
      note: '‘싱글’은 한 증류소라는 뜻이에요. 통 하나는 ‘싱글 캐스크’!' },
    // 11/30 추가: 쉬움 = 누구나 아는 주류상식, 어려움 = 위스키 심화
    { id: 'ox24', round: 'ox', type: 'ox', level: 1, q: '와인은 포도즙을 증류해서 만든다', answer: 'X',
      note: '포도즙을 발효시켜 만들어요. 와인을 증류하면 브랜디!' },
    { id: 'ox25', round: 'ox', type: 'ox', level: 1, q: '진토닉에 들어가는 술은 보드카다', answer: 'X',
      note: '이름 그대로 진(Gin)과 토닉워터예요.' },
    { id: 'ox26', round: 'ox', type: 'ox', level: 3, q: '스카치 몰트위스키는 연속식 증류기(칼럼 스틸)로 증류한다', answer: 'X',
      note: '몰트위스키는 구리 단식 증류기로, 그레인위스키가 연속식 증류기로 만들어요.' },
    { id: 'ox27', round: 'ox', type: 'ox', level: 3, q: '라벨의 ‘논 칠 필터드’는 위스키를 차갑게 식혀 거르는 과정을 생략했다는 뜻이다', answer: 'O',
      note: '차갑게 거르지 않아 향 성분이 더 남지만, 물이나 얼음을 넣으면 뿌옇게 될 수 있어요.' },
    { id: 'ox28', round: 'ox', type: 'ox', level: 3, q: '스카치위스키에는 색을 맞추기 위해 캐러멜 색소를 넣는 것이 허용된다', answer: 'O',
      note: '스카치 규정상 캐러멜 색소(E150a)는 허용돼요. 버번은 안 돼요.' },

    /* ---------------- 2라운드 주관식 은행 ---------------- */
    { id: 't3', round: 'text', type: 'text', level: 1, q: '데킬라의 원료가 되는 식물은?',
      answer: '아가베', accept: ['아가베', '아가배', '용설란', 'agave'], contains: ['아가베', '아가배', '용설란', 'agave'],
      note: '그중에서도 블루 아가베로 만들어요.' },
    { id: 't4', round: 'text', type: 'text', level: 1, q: '‘샴페인’은 어느 나라의 지역 이름에서 나왔을까?',
      answer: '프랑스', answerLabel: '프랑스 (샹파뉴 지방)',
      accept: ['프랑스', 'france', '불란서'], contains: ['프랑스', 'france'],
      note: '프랑스 샹파뉴(Champagne) 지방의 이름이에요.' },
    { id: 't9', round: 'text', type: 'text', level: 1, q: '야마자키, 히비키를 만드는 일본의 주류 회사는?',
      answer: '산토리', accept: ['산토리', 'suntory', '선토리'], contains: ['산토리', '선토리', 'suntory'] },
    { id: 't10', round: 'text', type: 'text', level: 1, q: '빵을 부풀리고 맥주를 발효시키는 미생물은?',
      answer: '효모', accept: ['효모', '이스트', 'yeast'], contains: ['효모', '이스트'] },
    { id: 't11', round: 'text', type: 'text', level: 1, q: '버번의 고향으로 불리는 미국의 주는?',
      answer: '켄터키', accept: ['켄터키', '켄터키주', '캔터키', '캔터키주', 'kentucky'], contains: ['켄터키', '캔터키', 'kentucky'] },
    { id: 't12', round: 'text', type: 'text', level: 1, q: '칵테일 ‘모히토’에 들어가는 대표적인 허브는?',
      answer: '민트', accept: ['민트', '박하', 'mint', '애플민트', '스피어민트', '민트잎'], contains: ['민트', '박하', 'mint'] },
    { id: 't13', round: 'text', type: 'text', level: 1, q: '위스키를 큰 얼음 위에 부어 마시는 방법을 부르는 말은?',
      answer: '온더록스', accept: ['온더록스', '온더락', '온더록', '온더락스', 'ontherocks', 'ontherock', '언더락', '언더록', '언더락스'], contains: ['온더', 'rock', '언더락', '언더록'],
      note: '흔히 ‘언더락’이라고 부르지만 바른 말은 ‘온더록스’예요.' },
    { id: 't14', round: 'text', type: 'text', level: 1, q: '아일랜드 더블린에서 탄생한 대표적인 흑맥주 브랜드는?',
      answer: '기네스', accept: ['기네스', 'guinness', '기네즈'], contains: ['기네스', 'guinness'] },
    { id: 't1', round: 'text', type: 'text', level: 2, q: '스카치위스키는 최소 몇 년 숙성해야 할까?',
      answer: '3년', accept: ['3', '3년', '삼', '삼년', '3년산'] },
    { id: 't6', round: 'text', type: 'text', level: 2, q: '라프로익·라가불린·아드벡 증류소가 모두 있는 스코틀랜드의 섬은?',
      answer: '아일라', accept: ['아일라', '아일라섬', 'islay', '아일레이', '아일레이섬'], contains: ['아일라', 'islay'],
      note: '스모키한 위스키의 성지로 불려요.' },
    { id: 't7', round: 'text', type: 'text', level: 2, q: '숙성 중 증발해 사라지는 위스키를 부르는 말은?',
      answer: '엔젤스 셰어', accept: ['엔젤스셰어', '엔젤스쉐어', '엔젤셰어', '엔젤쉐어', '앤젤스셰어', '앤젤스쉐어', 'angelsshare', '천사의몫'],
      contains: ['엔젤스셰어', '엔젤스쉐어', '엔젤셰어', '엔젤쉐어', '앤젤스셰어', '앤젤스쉐어', 'angelsshare'] },
    { id: 't16', round: 'text', type: 'text', level: 1, q: '헤네시·레미 마르탱·마르텔이 만드는 브랜디 종류는?',
      answer: '코냑', accept: ['코냑', '꼬냑', '코냐크', 'cognac', '꼬냐크', '꼬냐끄', '코냐끄'], contains: ['코냑', '꼬냑', '코냐', '꼬냐', 'cognac'] },
    { id: 't17', round: 'text', type: 'text', level: 2, q: '싱글몰트 위스키를 만드는 곡물은?',
      answer: '보리', accept: ['보리', '맥아', 'barley', '엿기름', '보리맥아', '맥아보리', '몰트보리'], contains: ['보리', '맥아', 'barley'],
      note: '싹을 틔워 말린 보리(맥아)만 써요.' },
    { id: 't18', round: 'text', type: 'text', level: 2, q: '몰트를 말릴 때 태워서 위스키에 스모키한 향을 입히는 연료는?',
      answer: '피트(이탄)', accept: ['피트', '이탄', 'peat', '토탄'], contains: ['피트', '이탄', 'peat', '토탄'] },
    { id: 't5', round: 'text', type: 'text', level: 3, q: '버번은 원료의 몇 % 이상이 옥수수여야 할까?',
      answer: '51%', accept: ['51', '51%', '51퍼센트', '51프로', '51퍼', '오십일'] },
    { id: 't20', round: 'text', type: 'text', level: 3, q: '맥캘란·글렌피딕·글렌리벳이 모여 있는, 증류소가 가장 많은 스코틀랜드 위스키 산지는? (여섯 글자)',
      answer: '스페이사이드', accept: ['스페이사이드', '스패이사이드', 'speyside', '스페이'], contains: ['스페이', '스패이', 'speyside'],
      note: '스페이강 주변에 50곳이 넘는 증류소가 모여 있어요.' },
    { id: 't21', round: 'text', type: 'text', level: 3, q: '싱글몰트 증류에 쓰는 구리 단식 증류기를 부르는 말은? (○○ 스틸)',
      answer: '팟 스틸', accept: ['팟스틸', '폿스틸', '포트스틸', 'potstill', '팟', '폿', '포트', 'pot'], contains: ['팟', '폿', '포트스', 'pot'] },
    { id: 't22', round: 'text', type: 'text', level: 2, q: '데킬라 등급 중 오크통에서 1~3년 숙성한 것은?',
      answer: '아녜호', accept: ['아녜호', '아네호', '아녜요', 'anejo', 'añejo'],
      note: '2개월~1년은 레포사도, 3년 이상은 엑스트라 아녜호예요.' },
    // 11/30 추가
    { id: 't23', round: 'text', type: 'text', level: 1, q: '소주와 맥주를 섞어 만드는 술을 줄여서 부르는 말은?',
      answer: '소맥', accept: ['소맥', '쏘맥', '소맥주', '소주맥주'], contains: ['소맥', '쏘맥'] },
    { id: 't24', round: 'text', type: 'text', level: 1, q: '거품이 나는 와인을 통틀어 부르는 말은? (○○○ 와인)',
      answer: '스파클링', accept: ['스파클링', '스파클링와인', '스파클링 와인', '발포성', '발포성와인', 'sparkling', 'sparklingwine'], contains: ['스파클링', '스파크링', '발포', 'sparkling'],
      note: '샴페인은 특정 지역에서 만든 스파클링 와인에만 쓰는 이름이에요.' },
    { id: 't25', round: 'text', type: 'text', level: 3, q: '미국식 표기로 ‘100 프루프(proof)’ 위스키는 알코올 도수 몇 %일까?',
      answer: '50%', accept: ['50', '50%', '50퍼센트', '50프로', '50도', '오십', '오십퍼센트'],
      note: '미국 프루프는 도수의 2배예요. 100 프루프 = 50%.' },
    { id: 't26', round: 'text', type: 'text', level: 3, q: '2년 이상 숙성하고 색소·향료를 넣지 않은 버번 등급을 부르는 말은? (○○○○○ 버번)',
      answer: '스트레이트', accept: ['스트레이트', '스트레이트버번', '스트레잇', 'straight', 'straightbourbon'], contains: ['스트레이트', '스트레잇', 'straight'],
      note: '‘스트레이트 버번’이라고 적혀 있으면 최소 2년 숙성이에요.' },
    { id: 't27', round: 'text', type: 'text', level: 3, q: '증류소를 갖지 않고, 증류소에서 원액(통)을 사서 자기 이름으로 병입해 파는 회사를 부르는 말은?',
      answer: '독립 병입자', accept: ['독립병입자', '독립병입', '독립병입회사', '독립보틀러', '독병', '인디펜던트보틀러', '인디펜던트보틀링', '인디펜던트', 'independentbottler', 'ib'],
      contains: ['독립병입', '독립보틀', '독병', '인디펜던트', 'independent'],
      note: '고든 앤 맥페일, 시그나토리 같은 회사들이에요.' },

    /* ---------------- 마지막 문제 ---------------- */
    { id: 't8', round: 'final', type: 'text', level: 3,
      q: '글렌피딕·글렌리벳처럼 스카치위스키 이름에 자주 붙는 ‘글렌(Glen)’은 게일어로 무슨 뜻일까?',
      answer: '계곡', accept: ['계곡', '골짜기', '산골짜기', '협곡', '좁은계곡', '골', 'valley'],
      contains: ['계곡', '골짜기', '협곡', 'valley'],
      note: '좁은 골짜기라는 뜻이에요. 글렌피딕은 ‘사슴의 계곡’!' },

    /* ---------------- 패자부활 · 서든데스 ---------------- */
    { id: 'rev', round: 'revival', type: 'choice',
      q: '스카치위스키 숙성에 가장 많이 쓰이는 중고 오크통은?',
      options: ['버번 통', '셰리 통', '와인 통', '럼 통'], answer: '버번 통',
      note: '스카치의 약 90%가 버번을 담았던 통에서 숙성돼요.' },
    { id: 'rev2', round: 'revival', type: 'choice',
      q: '잭 다니엘스 증류소가 있는 미국의 주는?',
      options: ['켄터키', '테네시', '텍사스', '버지니아'], answer: '테네시',
      note: '테네시주 린치버그에 있어요. 그래서 ‘테네시 위스키’라고 불러요.' },
    { id: 'sd', round: 'sudden', type: 'number',
      q: '글렌피딕 증류소에서 첫 원액이 흘러나온 해는? (연도 4자리)',
      answer: 1887, unit: '년', answerLabel: '1887년',
      note: '1887년 크리스마스에 첫 원액이 흘러나왔어요.' },
    { id: 'sd2', round: 'sudden', type: 'number',
      q: '《위스키 갤로어》 실화에서 좌초한 배에 실려 있던 위스키는 약 몇 병이었을까?',
      answer: 264000, answerRange: [260000, 264000], unit: '병', answerLabel: '약 26만~26만 4천 병',
      note: '자료에 따라 26만~26만 4천 병이라, 이 구간 안의 답은 모두 정답 취급해요.' }
  ]
};
