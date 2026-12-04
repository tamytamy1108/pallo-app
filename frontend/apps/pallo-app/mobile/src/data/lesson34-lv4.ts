/**
 * Lv.4 FREE TALK & DEBATE 회차 콘텐츠 (가짜). 문장 · 순서는 프로토타입 LV4_101 · LV4_HW 그대로예요.
 * 맞는 API: 18 `/lessons/:id` (회차 콘텐츠 한 덩어리) · 21 `/lessons/:id/steps/:step`
 */
import type { Lv4Unit } from '@/data/lessons34';

/** #1 Behind the Mask (앞면 FREE TALK) + Should adults be allowed to sell an organ? (뒷면 DEBATE) */
export const LV4_HW: Lv4Unit = {
  ice: [
    { en: 'Have you ever celebrated Halloween?', ko: '핼러윈을 기념해 본 적이 있나요?', hint: 'Yes, I went to a Halloween party in Hongdae a few years ago.' },
    { en: 'What’s a costume you’ve worn, or one you’d love to pull off?', ko: '입어 본 코스튬이나, 한번 멋지게 소화해 보고 싶은 코스튬이 있나요?', hint: 'I’d love to pull off a vampire costume with fake fangs.' }
  ],
  free: [
    { bg: 'Halloween has no historical roots in Korea, yet every October, streets, cafés, and theme parks fill up with pumpkins, costumes, and themed events.', en: 'Why do you think Halloween took off in Korea despite having no roots?', ko: '뿌리가 없는데도 핼러윈이 한국에서 유행한 이유는 뭘까요?', model: 'I think Halloween took off in Korea because it gives young people a fun excuse to dress up and escape their routine. Unlike Chuseok or Seollal, it comes with no family duties at all. For example, my friends spend weeks planning costumes just to take photos in Hongdae. On a bigger scale, it shows that people in our society are hungry for festivals that are simply about having fun.', modelKo: '핼러윈이 한국에서 유행한 건 젊은 사람들에게 마음껏 꾸미고 일상에서 벗어날 재미있는 핑계가 되기 때문인 것 같아요. 추석이나 설날과 달리 가족 의무가 전혀 없으니까요. 예를 들어 제 친구들은 홍대에서 사진 찍으려고 몇 주 동안 코스튬을 준비해요. 더 크게 보면, 우리 사회 사람들이 그저 즐기기 위한 축제에 목말라 있다는 걸 보여 주는 것 같아요.' },
    { bg: 'Every generation grows up with its own scary stories — an urban legend whispered at school, a horror movie everyone watched, or a ghost story told on a school trip.', en: 'What scary story did your generation grow up with, and why did it catch on?', ko: '우리 세대가 자라며 듣던 무서운 이야기는? 왜 퍼졌을까요?', model: 'My generation grew up with the story of the Red Mask, a woman who stopped kids after school and asked if she was pretty. It caught on because it was short, easy to retell, and every school had its own version. For example, kids would swear it had happened to someone at the school next door. I think stories like this spread because people love sharing a little fear together, since it brings a group closer.', modelKo: '우리 세대는 방과 후에 아이들을 붙잡고 “나 예뻐?” 하고 묻는 빨간 마스크 이야기를 듣고 자랐어요. 짧고 옮기기 쉬운 데다 학교마다 자기만의 버전이 있었기 때문에 퍼졌어요. 예를 들어 아이들은 옆 학교 누가 진짜 겪었다고 맹세하곤 했죠. 이런 이야기가 퍼지는 건 사람들이 함께 조금 무서워하는 걸 좋아하기 때문인 것 같아요. 그게 무리를 더 가깝게 해 주니까요.' },
    { bg: 'Most of us can explain away a strange noise or a shadow in the dark, but some experiences stay with us, no matter how hard we try to rationalize them.', en: 'Have you ever had a spooky experience that still defies logic?', ko: '아직도 설명이 안 되는 오싹한 경험이 있나요?', model: 'Yes, I once heard footsteps upstairs at my grandmother’s house when nobody else was home. I still can’t explain it, because the doors were locked and the attic was empty. For example, my cousin heard the exact same sound a year later in the same room. I think many people hold on to stories like this because science can’t explain everything, and part of us wants to believe there’s something more.', modelKo: '네, 할머니 댁에 아무도 없을 때 위층에서 발소리를 들은 적이 있어요. 문은 다 잠겨 있었고 다락도 비어 있었기 때문에 아직도 설명이 안 돼요. 예를 들어 사촌도 1년 뒤 같은 방에서 똑같은 소리를 들었어요. 많은 사람이 이런 이야기를 붙들고 있는 건 과학이 모든 걸 설명하지는 못하고, 마음 한편으로는 무언가 더 있다고 믿고 싶기 때문인 것 같아요.' },
    { bg: 'Many ghost stories share a pattern: the ghost is someone who was wronged, forgotten, or never given a voice.', en: 'Are ghost stories just stories, or do they reflect something real in society?', ko: '귀신 이야기는 그냥 이야기일까요, 사회의 무언가를 비추는 걸까요?', model: 'I think ghost stories reflect something real in society. That’s because the ghost is usually someone who was treated unfairly while they were alive. For example, many Korean ghosts are young women who suffered injustice, which says a lot about how women were treated in the past. In that sense, ghost stories give a voice to the people society chose to ignore.', modelKo: '귀신 이야기는 사회의 진짜 무언가를 비춘다고 생각해요. 귀신은 보통 살아 있을 때 부당한 대우를 받은 사람이기 때문이에요. 예를 들어 한국 귀신 중에는 억울한 일을 당한 젊은 여성이 많은데, 이건 과거에 여성이 어떤 대우를 받았는지 잘 보여 줘요. 그런 의미에서 귀신 이야기는 사회가 외면한 사람들에게 목소리를 주는 셈이에요.' },
    { bg: 'Every year, debates arise about costumes that might cross the line — cultural appropriation, overly gory outfits, or hyper-sexualized uniforms.', en: 'Where do you draw the line between creative freedom and being insensitive?', ko: '창작의 자유와 무례함 사이, 어디에 선을 긋나요?', model: 'I draw the line when a costume makes fun of a real group of people. Creative freedom matters, but it shouldn’t come at the cost of someone else’s dignity. For example, dressing up as a zombie is fine, but wearing another culture’s sacred clothing as a joke is not. As a society, we should remember that a costume lasts one night for us, but the stereotype can follow others for years.', modelKo: '저는 코스튬이 실제 집단을 조롱할 때 선을 그어요. 창작의 자유도 중요하지만, 다른 사람의 존엄을 대가로 해서는 안 되니까요. 예를 들어 좀비 분장은 괜찮지만, 다른 문화의 신성한 옷을 장난으로 입는 건 안 돼요. 사회 전체로 보면, 코스튬은 우리에겐 하룻밤이지만 그 고정관념은 다른 사람을 몇 년이고 따라다닐 수 있다는 걸 기억해야 해요.' }
  ],
  better: [
    // 넷째 칸: FREE TALK 미션이 보는 핵심 구 (꼴이 바뀌어도 · 'gave me the chance' 같은 엉뚱한 말은 안 맞게 · 2026-12-02)
    ['Young people just liked it.', 'It struck a chord with young people.', undefined, 'str(uck|ike|ikes|iking) a chord'],
    ['Everyone knew that story.', 'It was on everyone’s lips for months.', undefined, "on everyone['’]?s lips"],
    ['It was very scary.', 'It gave me the creeps for weeks.', undefined, '(give|gives|gave|giving) (me|us|them|him|her|you) the creeps'],
    ['It shows what people are afraid of.', 'It holds up a mirror to what society fears.', undefined, 'h(old|olds|eld|olding) up a mirror'],
    ['It depends on the situation.', 'It really comes down to context and intent.', undefined, '(come|comes|came|coming) down to']
  ],
  key: [
    ['informed consent', '충분한 설명을 듣고 한 동의', 'Patients must give informed consent before surgery.', { en: 'What should a seller fully understand before agreeing to give up a kidney?', ko: '신장을 내주기로 동의하기 전에, 판매자는 무엇을 충분히 알아야 할까요?' }],
    ['financial pressure', '경제적 압박', 'Financial pressure can push people into risky choices.', { en: 'Why might someone agree to sell a kidney even if they don’t really want to?', ko: '정말 원하지 않는데도 신장을 팔겠다고 하는 사람이 있다면, 왜 그럴까요?' }],
    ['drive sales underground', '거래를 음지(불법 시장)로 몰다', 'A total ban might drive sales underground.', { en: 'What might happen if the government bans organ sales completely?', ko: '정부가 장기 판매를 완전히 금지하면 어떤 일이 생길까요?' }],
    ['equitable access', '공평한 접근(기회)', 'Everyone should have equitable access to transplants.', { en: 'Would paying for organs be fair to poor patients on the waiting list?', ko: '장기에 값을 매기는 게 대기 명단의 가난한 환자에게 공평할까요?' }],
    ['jeopardize', '위태롭게 하다', 'Debt could jeopardize a person’s free choice.', { en: 'How could heavy debt affect someone’s decision to sell an organ?', ko: '큰 빚은 장기를 팔지 말지 정하는 데 어떤 영향을 줄까요?' }],
    ['shift the risk onto', '위험을 ~에게 떠넘기다', 'The system may shift the risk onto the poor.', { en: 'If organ sales became legal, who would end up taking most of the risk?', ko: '장기 판매가 합법이 되면, 위험은 결국 누가 가장 많이 지게 될까요?' }]
  ],
  // 복습 KEY EXPRESSIONS 다시 꺼내기: 예습 예문과 겹치지 않는 새 문장 (key 와 같은 순서)
  roulette: [
    { en: 'Should Korea celebrate more holidays from other countries?', ko: '한국이 다른 나라 기념일을 더 즐겨도 될까요?', model: 'I think it’s fine to celebrate holidays from other countries, as long as we understand where they come from. New holidays give people a reason to get together and have fun. For example, Christmas started as a foreign holiday, but now it feels like our own. If we learn the meaning behind each day, these holidays can make our culture richer, not weaker.' },
    { en: 'Should blood donors be paid?', ko: '헌혈한 사람에게 돈을 줘야 할까요?', model: 'I don’t think blood donors should be paid in cash, but small rewards are okay. Money might attract people who hide health problems just to get paid. For example, a movie ticket or a snack says thank you without turning donation into a job. Keeping it a gift helps society trust that the blood supply is safe.' },
  ],
  recall: [
    'No hospital should operate without the donor’s informed consent.',
    'Under financial pressure, some people sell things they truly value.',
    'Heavy taxes on cigarettes can drive sales underground.',
    'Students in small towns deserve equitable access to good teachers.',
    'Skipping sleep before an exam can jeopardize your score.',
    'Cheap insurance plans often shift the risk onto patients.',
  ],
  debate: {
    q: 'Should adults be allowed to sell an organ?', qKo: '성인의 장기 판매를 허용해야 할까요?',
    situation: 'A proposed law would let adults sell a kidney under medical supervision. Supporters say regulation could make transactions safer and reduce transplant waiting lists. Opponents fear that financial pressure could make consent meaningless.',
    situationKo: '의료 감독 아래 성인이 신장을 팔 수 있게 하는 법안이 나왔어요. 찬성 측은 규제가 거래를 더 안전하게 하고 이식 대기 명단을 줄인다고 말하고, 반대 측은 경제적 압박이 동의를 무의미하게 만들 수 있다고 걱정해요.',
    A: { t: 'ALLOW REGULATED SALES', ko: '규제 아래 판매 허용', arg: 'Adults should have the right to make informed choices about their bodies. Legal sales could include screening, fair payment, and lifelong care. A ban may push sales underground.', argKo: ['성인은 자기 몸에 대해 알고 선택할 권리가 있어야 해요.', '합법 판매에는 검사 · 공정한 값 · 평생 관리가 들어갈 수 있어요.', '금지하면 판매가 음지로 숨을 수 있어요.'] },
    B: { t: 'KEEP SALES ILLEGAL', ko: '판매는 계속 불법', arg: 'Organ sales could turn poverty into a forced decision. Debt may undermine genuine consent, while wealthy patients gain an unfair advantage. Improve unpaid donation instead.', argKo: ['장기 거래는 가난을 강요된 결정으로 바꿀 수 있어요.', '빚 때문에 진짜 동의가 흔들리고, 부유한 환자만 유리해질 수 있어요.', '대신 무상 기증을 늘려야 해요.'] },
    askA: ['If a seller cannot pay rent, how voluntary is that choice?', 'What would stop brokers from targeting people in debt?', 'Who should cover a donor’s medical costs years later?'],
    askB: ['If sales continue illegally, how would a ban protect sellers?', 'Doesn’t a total ban jeopardize patients who could get a kidney sooner?', 'How would you reduce waiting lists without payment?'],
    rebut: {
      A: 'Poor sellers already take risks in secret, so a legal market with doctors watching is the safer choice.',
      B: 'Even with screening, money talks. People in debt will say yes because they feel they have no choice.',
    },
    claimReply: {
      A: [
        'Because it’s my body. If I fully understand the risks, the choice should be mine.',
        'Screening would check health and pressure, fair payment would stop brokers, and care would last for life.',
        'Yes. A ban doesn’t stop demand, so people would just buy and sell in secret.',
      ],
      B: [
        'If rent is due and you have no money, saying no is hardly a free choice.',
        'Rich patients could buy their way up the list while poor patients keep waiting.',
        'Opt-out systems like Spain’s already save lives without putting a price on organs.',
      ],
    },
    reply: { A: 'That’s a fair question. Strict screening and lifelong care would make sure no one sells out of desperation.', B: 'Good question. We could expand opt-out donation systems, like Spain does, to shorten waiting lists.' },
    closing: { A: 'To sum up, regulated sales protect sellers better than a ban, which only drives sales underground.', B: 'To sum up, financial pressure can jeopardize real consent, so organ sales should stay illegal.' }
  }
};

/** #101 The Present (교재 PDF 그대로: FREE TALK 5 · KEY 12 · SAY IT BETTER 5 / DEBATE: Should concerts go phone-free?) */
export const LV4_101: Lv4Unit = {
  ice: [
    { en: 'What’s the last small thing that made you smile?', ko: '최근에 나를 웃게 한 작은 일은 무엇인가요?', hint: 'A stranger held the door for me this morning, and it made my day.' },
    { en: 'How much would you pay for one extra hour in the day?', ko: '하루에 한 시간이 더 생긴다면 얼마를 낼 건가요?', hint: 'Honestly, I’d pay a lot, maybe 50 dollars, just to sleep more.' }
  ],
  free: [
    { bg: 'A Harvard study found that our minds wander almost half the time, and many of us eat, scroll, and half-listen to a podcast all on autopilot.', en: 'On a scale of 1 (fully here) to 10 (miles away), where are you in the shower, on the bus, or during a movie? What pulls you fully into the moment?', ko: '1점(지금 여기에 온전히 있음)부터 10점(딴생각에 푹 빠짐)까지라면, 샤워할 때 · 버스 안에서 · 영화를 볼 때 나는 몇 점인가요? 나를 지금 이 순간에 온전히 머물게 해 주는 건 무엇인가요?', model: 'In the shower I’m about an 8, and on the bus I’m probably a 10. That’s because my mind keeps running through my to-do list whenever I’m not busy. For example, the only time I’m fully here is when I play tennis with friends, since I can’t think about anything else. I think many people live on autopilot these days because society keeps us busy all the time.', modelKo: '샤워할 때는 8점쯤, 버스에서는 아마 10점이에요. 바쁘지 않을 때마다 머릿속으로 할 일 목록을 계속 넘기기 때문이에요. 예를 들어 제가 온전히 여기 있는 건 친구들과 테니스 칠 때뿐인데, 다른 생각을 할 틈이 없거든요. 요즘 많은 사람이 기계적으로 사는 건 사회가 늘 우리를 바쁘게 하기 때문인 것 같아요.' },
    { bg: '“Day in my life” vlogs follow people from morning coffee to bedtime, and many viewers now try to romanticize their lives, treating the walk home like a movie scene.', en: 'If you filmed your own “day in my life” vlog, what would it be full of, and which moment would you most want to show?', ko: '나만의 “day in my life” 브이로그를 찍는다면 어떤 장면들로 채워질까요? 그중 가장 보여 주고 싶은 순간은 언제인가요?', model: 'My vlog would be full of coffee, my commute, and long hours at my desk. The moment I’d most want to show is my evening walk by the river, because it’s the only time I really slow down. For example, last week I watched the sunset there and felt completely calm. I think people love these vlogs because they remind us that ordinary days are worth noticing too.', modelKo: '제 브이로그는 커피, 출퇴근길, 책상 앞에서 보내는 긴 시간으로 가득할 거예요. 가장 보여 주고 싶은 순간은 저녁에 강가를 걷는 시간인데, 그때만 정말 속도를 늦추기 때문이에요. 예를 들어 지난주에 거기서 노을을 보며 완전히 편안해졌어요. 사람들이 이런 브이로그를 좋아하는 건 평범한 하루도 눈여겨볼 가치가 있다는 걸 일깨워 주기 때문인 것 같아요.' },
    { bg: 'Psychologists call it “anticipatory nostalgia”: missing a moment before it’s even over, like the last night of a trip or the final episode of a favorite show. It may help us savor a good thing while it lasts.', en: 'What do people do to stretch out a good moment, like one more photo or one more round? Which habit do you secretly love?', ko: '사진 한 장 더, 한 판 더처럼 사람들은 좋은 순간을 늘리려고 무엇을 하나요? 남몰래 좋아하는 나만의 습관이 있나요?', model: 'People usually take one more photo or order one more round to make a good night last. I secretly love staying at the table a little longer after a meal, because the best conversations happen when no one is in a hurry. For example, on my last trip, my friends and I talked at a café until it closed. In such a fast-paced society, I think we hold on to these moments because we know they won’t last.', modelKo: '사람들은 좋은 밤을 늘리려고 보통 사진을 한 장 더 찍거나 한 잔 더 시켜요. 저는 밥을 먹은 뒤 식탁에 조금 더 앉아 있는 걸 남몰래 좋아하는데, 아무도 서두르지 않을 때 가장 좋은 대화가 나오기 때문이에요. 예를 들어 지난 여행에서 친구들과 카페가 문 닫을 때까지 이야기했어요. 이렇게 빠르게 돌아가는 사회에서 우리가 이런 순간을 붙잡는 건 오래가지 않는다는 걸 알기 때문인 것 같아요.' },
    { bg: 'There’s a name for “I’ll be happy when…”: the “arrival fallacy.” We expect lasting joy once we pass the exam or land the job, but the thrill fades and we move the goalposts on ourselves.', en: 'Make the best case for “I’ll be happy when…”: when does chasing the next goal help us, and when should we stop and enjoy the view?', ko: '“~하면 행복해질 거예요”라는 생각을 최대한 편들어 보세요. 다음 목표를 좇는 게 도움이 될 때는 언제이고, 멈춰서 지금을 즐겨야 할 때는 언제인가요?', model: 'Chasing the next goal helps us when it keeps us motivated and growing. It works because a clear target makes hard days feel meaningful. For example, studying for a certificate gave me a reason to get up early every morning. But as a society we keep moving the goalposts, so we should stop now and then to enjoy what we’ve already achieved.', modelKo: '다음 목표를 좇는 건 동기를 주고 성장하게 할 때 도움이 돼요. 분명한 목표가 있으면 힘든 날도 의미 있게 느껴지기 때문이에요. 예를 들어 자격증 공부 덕분에 매일 아침 일찍 일어날 이유가 생겼어요. 하지만 사회 전체가 목표를 자꾸 바꾸니까, 가끔은 멈춰서 이미 이룬 것을 즐겨야 해요.' },
    { bg: 'In one well-known study, people who wrote down a few things they were grateful for each week felt more optimistic about their lives. Yet we rarely count our blessings: Wi-Fi, hot water, and a friend who always has our back go unnoticed until they’re gone.', en: 'What would you miss first if it vanished for a week, and what would you do instead?', ko: '일주일 동안 사라진다면 가장 먼저 아쉬울 것은 무엇인가요? 그동안 대신 무엇을 할 건가요?', model: 'I’d miss my phone first, because it’s how I stay in touch with everyone. Without it, I’d probably feel lost for the first day or two. For example, I’d have to plan to meet friends in person instead of texting them, which might actually be nice. I think most people take these things for granted, and losing them for a week would make us count our blessings.', modelKo: '저는 휴대폰이 가장 먼저 아쉬울 거예요. 모든 사람과 연락하는 수단이기 때문이에요. 아마 처음 하루이틀은 길을 잃은 기분이 들 거예요. 예를 들어 친구에게 문자 대신 직접 만날 약속을 잡아야 할 텐데, 그게 오히려 좋을지도 몰라요. 대부분의 사람은 이런 것들을 당연하게 여기는데, 일주일만 없어도 가진 것에 감사하게 될 것 같아요.' }
  ],
  better: [
    ['I’m trying to do too much at once.', 'I’m stretched too thin right now.', '회사에서 일을 더 맡기 어려울 때 정중하게', 'stretched (too |so |really )?thin'],
    ['My days are pretty much the same.', 'My days run like clockwork.', '아주 규칙적이고 순조롭게', 'like clockwork'],
    ['I know I’ll miss this someday.', 'I’ll look back on this time fondly.', '따뜻하고 세련되게 · 송별 메일 · 스피치', '(look|looks|looked|looking) back on'],
    ['Don’t wait to enjoy life until you’re promoted.', 'Don’t put your life on hold for a promotion.', '커리어 조언 · 승진 때문에 지금의 삶을 미루지 말라고 할 때', '(put|puts|putting) (\\w+ ){0,3}on hold'],
    ['I don’t say thanks enough.', 'I should express my appreciation more often.', '격식 · 감사 메일 · 스피치 · 리뷰', '(express|expressed|expressing|show|showed) (my|our|your|their|his|her)? ?appreciation']
  ],
  key: [
    ['on autopilot', '아무 생각 없이, 기계적으로', 'I drove to work on autopilot and don’t remember the trip at all.', { en: 'What do you usually do without thinking on a busy morning?', ko: '바쁜 아침에 아무 생각 없이 하는 일은 무엇인가요?' }],
    ['be miles away', '딴생각에 빠져 있다', 'Sorry, what did you say? I was miles away.', { en: 'When does your mind usually drift off during the day?', ko: '하루 중 언제 주로 딴생각에 빠지나요?' }],
    ['romanticize your life', '평범한 순간을 특별하게 즐기다', 'I romanticize my life by lighting a candle while I cook dinner.', { en: 'What small thing do you do to make an ordinary day feel special?', ko: '평범한 하루를 특별하게 느끼려고 하는 작은 일이 있나요?' }],
    ['while it lasts', '좋은 게 계속되는 동안', 'The weather is perfect, so let’s enjoy it while it lasts.', { en: 'What good thing in your life right now probably won’t last forever?', ko: '지금 내 삶에서 영원하지는 않을 좋은 것은 무엇인가요?' }],
    ['move the goalposts', '목표를 자꾸 바꾸다', 'Every time I hit my target, I move the goalposts on myself.', { en: 'What happens when you finally reach a goal you’ve worked hard for?', ko: '열심히 노력한 목표를 드디어 이루면 어떻게 되나요?' }],
    ['count your blessings', '가진 것에 감사하다', 'When work gets hard, I try to count my blessings.', { en: 'What do you do when it feels like nothing is going your way?', ko: '일이 하나도 뜻대로 안 풀리는 것 같을 때 어떻게 하나요?' }],
    ['live in the moment', '지금 이 순간을 즐기다', 'Without my phone, I could finally live in the moment.', { en: 'What would change if you left your phone at home for a whole day?', ko: '하루 종일 휴대폰을 집에 두고 나간다면 무엇이 달라질까요?' }],
    ['a keepsake', '기념품, 추억의 물건', 'I kept the ticket as a keepsake from my first concert.', { en: 'What do you usually take home from a trip or a concert?', ko: '여행이나 콘서트에서 보통 무엇을 챙겨 오나요?' }],
    ['go too far', '도를 넘다', 'Banning phones completely might go too far.', { en: 'Is sealing every fan’s phone in a pouch a good idea?', ko: '모든 팬의 휴대폰을 파우치에 봉인하는 건 좋은 생각일까요?' }],
    ['hold someone’s attention', '관심을 붙잡다', 'A great show can hold the audience’s attention without a ban.', { en: 'What makes a live show so good that nobody reaches for their phone?', ko: '아무도 휴대폰에 손이 안 갈 만큼 좋은 공연은 무엇이 다를까요?' }],
    ['leak', '(공개 전 자료가) 유출되다', 'The new song leaked online before the album came out.', { en: 'Why do some artists worry about fans filming songs they haven’t released yet?', ko: '왜 어떤 가수들은 아직 안 낸 노래를 팬들이 찍는 걸 걱정할까요?' }],
    ['spoil something for someone', '남의 경험을 망치다', 'Phones held up high can spoil the show for people behind you.', { en: 'How do you feel when the person in front of you films the whole concert?', ko: '앞사람이 콘서트 내내 영상을 찍으면 어떤 기분이 드나요?' }]
  ],
  // 복습 KEY EXPRESSIONS 다시 꺼내기: 예습 예문과 겹치지 않는 새 문장 (key 와 같은 순서)
  roulette: [
    { en: 'Should schools ban phones for the whole school day?', ko: '학교에서 하루 종일 휴대폰을 금지해야 할까요?', model: 'I think schools should ban phones during class, but not for the whole day. Students focus better when they aren’t checking messages every few minutes. For example, my cousin’s school collects phones in the morning, and his grades went up. Still, kids need their phones after school, so a smart rule is better than a total ban.' },
    { en: 'Is it better to take lots of photos on a trip or to just enjoy it?', ko: '여행에서 사진을 많이 찍는 게 나을까요, 그냥 즐기는 게 나을까요?', model: 'I think it’s better to take a few photos and then put the camera away. Photos help us remember, but too many keep us from feeling the moment. For example, on my last trip I took ten pictures a day and enjoyed the rest with my eyes. If more people did this, we would all live in the moment a little more.' },
  ],
  recall: [
    'After years of the same commute, I walk to the station on autopilot.',
    'He nodded at me, but I could tell he was miles away.',
    'She likes to romanticize her life with fresh flowers on her desk.',
    'The coffee shop is giving out free cookies today, so enjoy the deal while it lasts.',
    'My boss keeps moving the goalposts, so the project never feels finished.',
    'Before bed, I count my blessings and write down three good things.',
    'On vacation, I put my camera away to live in the moment.',
    'My grandmother gave me her old watch as a keepsake.',
    'Reading your partner’s messages without asking goes too far.',
    'A good teacher can hold the class’s attention for a whole hour.',
    'Photos of the new phone leaked a week before the launch.',
    'Please don’t tell me the ending, or you’ll spoil the movie for me.',
  ],
  debate: {
    q: 'Should concerts go phone-free?', qKo: '콘서트는 휴대폰 금지여야 할까요?',
    warm: [
      ['With a great view or a delicious meal in front of you, do you take a photo first or enjoy it first? Why?', '멋진 풍경이나 맛있는 음식 앞에서 사진 먼저? 즐기기 먼저? 왜요?'],
      ['Is filming a few seconds of a show harmless, or does it spoil it for the people behind you? Where do you draw the line?', '공연을 몇 초 찍는 건 괜찮을까요, 뒷사람에게 방해일까요? 어디까지가 괜찮나요?']
    ],
    // 한 문장씩 소리 내어 읽는 SITUATION 이라 짧게 (예전 14문장 · 260단어) · 확인하기 어려운 숫자 · 인용 · 2026년 공연 이야기는 빼요 (2026-12-02)
    situation: 'For years, stars such as Adele and Billie Eilish have asked fans to put their phones down, and more performers now turn their shows into phone-free zones. At many of these shows, phones are sealed in pouches at the door and can only be unlocked outside the performance area. Supporters say bans stop new songs from leaking and keep screens from distracting other fans, so everyone can live in the moment. But bans have drawbacks: entry lines get longer, and some people need their phones in an emergency. Phones can even help artists, because viral concert clips can boost ticket sales. Some musicians say bans go too far and that a great show should hold fans’ attention on its own. Should concerts go phone-free?',
    situationKo: '아델, 빌리 아일리시 같은 스타들은 오래전부터 팬들에게 휴대폰을 내려놓아 달라고 했고, 이제는 공연을 아예 휴대폰 금지 구역으로 만드는 가수도 늘고 있어요. 입구에서 휴대폰을 파우치에 봉인하고, 공연장 밖 전용 장소에서만 열 수 있어요. 지지하는 쪽은 신곡 유출을 막고 화면이 다른 팬을 방해하지 않는다고 말해요. 하지만 입장 줄이 길어지고, 응급 상황엔 휴대폰이 꼭 필요하며, 공연 영상이 화제가 되면 티켓 판매에도 도움이 돼요. 이런 금지는 지나치다는 의견도 있어요.',
    A: { t: 'GO PHONE-FREE', ko: '“Live it, don’t film it.” · 휴대폰 금지', arg: 'Screens block views and distract everyone behind you. Without them, new songs don’t leak and the whole crowd shares the moment.', argKo: ['화면이 시야를 가리고 뒷사람을 방해해요.', '휴대폰이 없으면 신곡이 새어 나가지 않고, 모두가 그 순간을 함께해요.'] },
    B: { t: 'LET FANS DECIDE', ko: '“My ticket, my memories.” · 팬이 결정', arg: 'Fans pay to be there and deserve a keepsake. Phones matter in emergencies, viral clips help artists, and a great show should hold fans’ attention without a ban.', argKo: ['팬은 돈을 내고 왔으니 추억을 남길 자격이 있어요.', '휴대폰은 급한 일에 필요하고, 퍼지는 영상은 가수에게 도움이 되고, 좋은 공연이라면 금지 없이도 팬의 관심을 붙잡아야 해요.'] },
    askA: ['If a fan’s family needs to reach them, is a phone-free show still fair?', 'Isn’t it the artist’s job to be more interesting than a phone?', 'If fans paid for a ticket, why shouldn’t they take home a keepsake?'],
    askB: ['How often do you actually watch the videos you film at concerts?', 'Should one fan’s souvenir matter more than another fan’s view?', 'If you filmed the whole show, did you really see it?'],
    rebut: {
      A: 'If everyone films, the artist ends up playing to a wall of screens. That isn’t a real show anymore.',
      B: 'Fans already share the moment online. A ban only punishes the people who film for a few seconds.',
    },
    claimReply: {
      A: [
        'Honestly, yes. When ten phones go up in front of you, you’re watching screens, not the stage.',
        'Unreleased songs stay a surprise, and everyone sings along instead of filming.',
      ],
      B: [
        'Because the ticket was expensive. A short clip is how I remember the night.',
        'If my family can’t reach me in an emergency, a phone-free show isn’t safe.',
        'Clips go viral and bring in new fans. Many artists became famous that way.',
        'If the show is great, people forget their phones. A ban just covers up a boring show.',
      ],
    },
    reply: { A: 'Fair question. Phones could stay at a station near the exit, so families can still reach fans in an emergency.', B: 'Good question. Honestly, I rarely rewatch them, but a short clip is still a keepsake I care about.' },
    closing: { A: 'To sum up, a phone-free show lets the whole crowd live in the moment together, and that is worth a short wait at the door.', B: 'To sum up, fans paid for their memories, and a great show should hold their attention without a ban.' },
    useful: ['Be that as it may, …', 'Be that as it may, a blurry video is no substitute for being there.', '그렇다 하더라도 · 상대 말을 인정하고 반박할 때'],
    dkey: 6   // key의 뒤 6개가 DEBATE KEY EXPRESSIONS
  }
};
