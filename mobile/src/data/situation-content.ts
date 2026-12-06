/**
 * 상황 맵 장면 콘텐츠 — 가짜 데이터. 값은 프로토타입 SITS(expr · rp) · SIT_LEARN(bank) · SIT_MIS + SIT_KO(flow) · SIT_MORE · SIT_QUIZ · SIT_Q0 그대로예요.
 * 맞는 API: 18 `/lessons/:id` (장면 콘텐츠 한 덩어리). 키 = 맵 데이터의 contentId ('travel-1' = 맵 id-장면 번호).
 * 새 장면 = 여기에 한 덩어리 + data/maps/situation-maps.json 의 장면 줄 하나. 화면은 저절로 생겨요.
 * (SIT_LEARN 의 patterns · dialogue · talk 는 v480 부터 장면 흐름에서 안 써서 옮기지 않았어요)
 * 이 파일은 프로토타입에서 뽑아 만든 거라 손으로 고치기보다 다시 뽑는 게 좋아요.
 */
import { BIZ_SCENES } from './scenes/biz';
import { BIZ_B_SCENES } from './scenes/biz-b';
import { CAFE_SCENES } from './scenes/cafe';
import { CAFE_B_SCENES } from './scenes/cafe-b';
import { CAMPUS_A_SCENES } from './scenes/campus-a';
import { CAMPUS_B_SCENES } from './scenes/campus-b';
import { CAMPUS_C_SCENES } from './scenes/campus-c';
import { JA_BIZ_SCENES } from './scenes/ja-biz';
import { JA_BIZ_B_SCENES } from './scenes/ja-biz-b';
import { JA_CAFE_SCENES } from './scenes/ja-cafe';
import { JA_CAFE_B_SCENES } from './scenes/ja-cafe-b';
import { JA_CAMPUS_SCENES } from './scenes/ja-campus';
import { JA_CAMPUS_B_SCENES } from './scenes/ja-campus-b';
import { JA_TRAVEL_A_SCENES } from './scenes/ja-travel-a';
import { JA_TRAVEL_B_SCENES } from './scenes/ja-travel-b';
import { TRAVEL_A_SCENES } from './scenes/travel-a';
import { TRAVEL_B_SCENES } from './scenes/travel-b';
import { TRAVEL_LV } from './scenes-lv/travel';
import { BIZ_LV } from './scenes-lv/biz';
import { CAFE_LV } from './scenes-lv/cafe';
import { CAMPUS_LV } from './scenes-lv/campus';
import { JA_TRAVEL_LV } from './scenes-lv/ja-travel';
import { JA_BIZ_LV } from './scenes-lv/ja-biz';
import { JA_CAFE_LV } from './scenes-lv/ja-cafe';
import { JA_CAMPUS_LV } from './scenes-lv/ja-campus';

/** [영어 표현, 뜻, 예문] */
export type Expr = [en: string, ko: string, example: string];
/** [영어, 한국어] (+ 1 = 마지막 말) */
export type Line = [en: string, ko: string] | [en: string, ko: string, last: 1];
/** 롤플레이 대본 (리스닝 룸 · 상황 퀴즈 말한 사람 이름에 써요) */
export type Roleplay = { who: string; c: string; title: string; intro: string; lines: Line[]; chips: string[] };
/** Word Bank: [예문, 단어, 뜻 빈칸 문장, 뜻] */
/** meaning: 빈칸 답(ko)에 조사 · 활용이 붙어 단어 뜻과 다를 때 짝 맞추기 · 힌트에 쓰는 단어 그대로의 뜻 (spilled → 쏟았다) */
export type BankRow = [en: string, word: string, koBlank: string, ko: string, meaning?: string];
/** 장면 롤플레이 한 순간: 직원 말 · 내가 할 일 · 레벨 0~4 문장(영어 · 한국어) */
export type Moment = { staff: [en: string, ko: string]; ko: string; lv: string[]; kos: string[] };
/** 미션: 제목 · 상황 · 미션 확인 정규식 */
export type Mission = Moment & { t: string; sit: string; re: string };
export type Twist = Moment & { k: string };
export type Flow = { who: string; role: string; c: string; arrive: Moment; mis: Mission[]; twist: Twist; end: [en: string, ko: string] };
/** 미션 뒤 이어지는 직원 질문: [영어, 한국어, 추천 답 3개] */
export type MoreQ = [en: string, ko: string, replies: string[]];
/** 상황 퀴즈 한 줄: [상황(한국어), 상대가 하는 말(없으면 null), 정답 문장, 정답 뜻, 빈칸 단어(없으면 null), 그럴듯하지만 틀린 말 2개, 어색한 직역 표현(지금은 보기로 안 써요), 빈칸 오답 2개] */
export type QuizRow = [ctx: string, line: string | null, ans: string, ansKo: string, blank: string | null, near: string[], awkward: string, blankWrong: string[]];
/** Lv.0 왕기초: 단어 ['w', 한국어, 예문, 정답 단어, 오답 3개] · 문법 ['g', 문장 뜻, 빈칸 문장(___), 정답, 오답 3개, 문법 팁] */
export type Q0Row = ['w', ko: string, example: string, ans: string, wrong: string[]] | ['g', ko: string, sentence: string, ans: string, wrong: string[], tip: string];

/**
 * 난이도별 KEY 표현 5개 · Word Bank 10개 (2026-12-03): 초급 easy (A1~A2 · N5) · 중급 mid (B1~B2 장면 전문 단어 · N3) · 고급 hard (C1 실무 · 관용 · N2~N1 · 경어).
 * mid 가 없으면 중급은 위 expr · bank (처음 만든 장면 기본 단어 — 쉬워서 mid 로 바꿔요)
 */
export type LevelWords = { expr: Expr[]; bank: BankRow[] };
export type SceneLevels = { easy: LevelWords; mid?: LevelWords; hard: LevelWords };

/** lvs: 난이도별 표현 · 단어 (없으면 세 난이도 모두 expr · bank) */
export type SceneContent = { expr: Expr[]; rp: Roleplay; bank: BankRow[]; flow: Flow; more: MoreQ[]; quiz: QuizRow[]; q0: Q0Row[]; lvs?: SceneLevels };

/** 난이도(콘텐츠 레벨 0~4)의 KEY 표현 · Word Bank: 0 · 1 초급 → easy · 2 중급 → mid · 3 · 4 고급 → hard */
export const levelWords = (c: SceneContent, lv: number): LevelWords => (lv <= 1 ? c.lvs?.easy : lv >= 3 ? c.lvs?.hard : c.lvs?.mid) ?? { expr: c.expr, bank: c.bank };

const BASE_SCENES: Record<string, SceneContent> = {
  "travel-1": {
    expr: [
      ["Can I have a window seat?","창가 자리로 주실 수 있나요?","Can I have a window seat, please?"],
      ["I’d like to check this bag.","이 가방을 부치고 싶어요.","I’d like to check this bag. It’s about 20 kilos."],
      ["Is this my carry-on?","이건 기내용인가요?","Can I take this as my carry-on?"],
      ["What time is boarding?","탑승은 몇 시예요?","What time is boarding, and which gate?"],
      ["Is the flight on time?","비행기가 제시간에 뜨나요?","Excuse me, is the flight on time?"],
    ],
    rp: {
      who: "Agent", c: "#2F4E8C", title: "공항 체크인 카운터", intro: "체크인 카운터 직원이 말을 걸어요. 창가 자리를 받고, 가방을 부치고, 탑승 시간을 물어보세요.",
      lines: [
        ["Good morning. Can I see your passport, please?","안녕하세요. 여권 보여 주시겠어요?"],
        ["Thank you. Do you have a seat preference?","감사합니다. 원하시는 자리가 있나요?"],
        ["Sure. Are you checking any bags today?","네. 오늘 부치실 짐이 있나요?"],
        ["All set. Here’s your boarding pass. Any questions?","다 됐습니다. 탑승권 여기 있어요. 궁금한 점 있나요?"],
        ["Boarding starts at 10:40 at Gate 23. Have a nice flight!","탑승은 10시 40분, 23번 게이트예요. 좋은 여행 되세요!",1],
      ],
      chips: ["Here you go.","Can I have a window seat?","I’d like to check this bag.","What time is boarding?"],
    },
    bank: [
      ["Can I see your passport, please?","passport","___ 보여 주시겠어요?","여권"],
      ["Here is your boarding pass.","boarding pass","___ 여기 있어요.","탑승권"],
      ["Can I have an aisle seat?","aisle seat","___로 주실 수 있나요?","통로 자리"],
      ["Your bag is overweight.","overweight","가방이 ___예요.","무게 초과"],
      ["Is this my carry-on?","carry-on","이건 ___인가요?","기내용 가방"],
      ["Boarding starts at Gate 23.","gate","23번 ___에서 탑승해요.","탑승구"],
      ["The flight is delayed.","delayed","비행기가 ___.","지연됐어요","지연된"],
      ["Do you have any liquids?","liquids","___ 있으세요?","액체류"],
      ["Please put your bag on the scale.","scale","가방을 ___에 올려 주세요.","저울"],
      ["My final destination is Sydney.","destination","최종 ___는 시드니예요.","목적지"],
    ],
    flow: {
      who: "Logan", role: "항공사 직원", c: "#2F4E8C",
      arrive: { staff: ["Good morning. Can I see your passport, please?","안녕하세요. 여권 보여 주시겠어요?"], ko: "여권을 건네요", lv: ["Here.","Here you go.","Sure, here's my passport.","Of course. Here's my passport and my booking number.","Sure, here you go. I checked in online, but I still need to drop off a bag."], kos: ["여기요.","여기 있어요.","네, 여기 제 여권이요.","물론이죠. 여기 제 여권이랑 예약 번호예요.","네, 여기요. 온라인으로 체크인했는데, 가방은 아직 부쳐야 해요."] },
      mis: [
        { t: "창가 자리 받기", sit: "직원이 원하는 자리를 물어봐요", ko: "창가 자리로 주세요", re: "window", staff: ["Do you have a seat preference?","원하시는 자리 있으세요?"], lv: ["Window, please.","Can I have a window seat?","Can I have a window seat, please? I like to look outside.","Would it be possible to get a window seat near the front?","I'd prefer a window seat if there's one left, ideally not too far back."], kos: ["창가요.","창가 자리로 주실 수 있나요?","창가 자리로 주실 수 있나요? 밖을 보는 걸 좋아해서요.","앞쪽 창가 자리로 받을 수 있을까요?","남아 있다면 창가 자리가 좋아요. 되도록 너무 뒤쪽은 아니었으면 해요."] },
        { t: "가방 부치기", sit: "직원이 부칠 짐을 물어봐요", ko: "이 가방을 부치고 싶어요", re: "bag|check", staff: ["Are you checking any bags today?","오늘 부치실 짐 있으세요?"], lv: ["Bag, please.","I'd like to check this bag.","Yes, I'd like to check this bag. It's about 20 kilos.","Could I check this one and carry the small one on?","Just this bag. It might be a little overweight — is there any way to avoid the fee?"], kos: ["가방이요.","이 가방을 부치고 싶어요.","네, 이 가방을 부치고 싶어요. 20킬로쯤 돼요.","이건 부치고, 작은 건 기내에 들고 타도 될까요?","이 가방 하나예요. 무게가 조금 넘을 수도 있는데, 요금을 안 낼 방법이 있을까요?"] },
        { t: "탑승 시간 묻기", sit: "탑승권을 받았어요", ko: "탑승은 몇 시예요?", re: "what time|when|boarding|gate", staff: ["All set. Here's your boarding pass.","다 됐습니다. 탑승권 여기 있어요."], lv: ["Boarding time?","What time is boarding?","Thank you. What time is boarding, and which gate?","Thanks. What time should I be at the gate?","Thanks a lot. Roughly when does boarding start, and is the gate far from security?"], kos: ["탑승 시간이요?","탑승은 몇 시예요?","감사합니다. 탑승은 몇 시고, 게이트는 어디예요?","감사해요. 게이트에 몇 시까지 가야 하나요?","정말 감사해요. 탑승은 대략 언제 시작하고, 게이트가 보안 검색대에서 멀어요?"] },
      ],
      twist: { k: "돌발 상황! 가방 무게가 초과됐어요", staff: ["Your bag is three kilos over the limit.","가방이 3킬로 초과예요."], ko: "짐을 빼거나 요금을 물어봐요", lv: ["Oh. How much?","Oh no. How much is the fee?","Oh, I see. Can I take some things out?","Could I move a few things into my carry-on instead?","I'd rather not pay the fee. Would it be okay if I repacked it quickly over there?"], kos: ["아. 얼마예요?","이런. 요금이 얼마예요?","아, 그렇군요. 짐을 좀 빼도 될까요?","대신 몇 가지를 기내용 가방으로 옮겨도 될까요?","요금은 안 내고 싶어요. 저쪽에서 얼른 다시 싸도 괜찮을까요?"] },
      end: ["Boarding starts at 10:40 at Gate 23. Have a nice flight!","탑승은 10시 40분, 23번 게이트예요. 즐거운 비행 되세요!"],
    },
    more: [
      ["Is this your first trip to Sydney?","시드니는 처음 가세요?",["Yes, it's my first time.","No, I've been there once.","Yes! I'm so excited."]],
      ["What are you planning to do there?","거기서 뭐 할 계획이에요?",["I'm going to visit the Opera House.","I want to go to the beach.","I'm meeting my friends."]],
      ["How long is your trip?","여행은 얼마나 해요?",["About a week.","Ten days.","Just four days."]],
      ["Are you traveling alone?","혼자 여행하세요?",["Yes, I'm traveling alone.","No, with my friend.","I'm traveling with my family."]],
      ["Do you like long flights?","긴 비행 좋아하세요?",["Not really. They're tiring.","Yes, I like watching movies.","They're okay."]],
      ["Do you need anything else today?","오늘 더 필요한 거 있으세요?",["No, that's all. Thank you.","Where is the security check?","Is there a café near the gate?"]],
    ],
    quiz: [
      ["직원이 원하는 자리가 있는지 물어요. 창가에 앉고 싶어요.","Do you have a seat preference?","Could I get a window seat, please?","창가 자리로 주실 수 있나요?","window",["Can I open the window, please?","I'd like an aisle seat, please."],"Give me window seat.",["door","side"]],
      ["부칠 가방이 하나 있어요.","Are you checking any bags today?","Yes, I'd like to check this bag.","네, 이 가방 부칠게요.","check",["Yes, I'd like to check out today.","No, I'll carry everything on."],"Yes, I want to send this bag.",["send","give"]],
      ["가방을 저울에 올렸어요. 무게가 괜찮은지 궁금해요.","Please put your bag on the scale.","Is it under the weight limit?","무게 제한 안 넘었나요?","limit",["Is it under the seat?","How much does this bag cost?"],"My bag is too heavy, no?",["line","point"]],
      ["가방 무게가 초과됐대요. 추가 요금이 얼마인지 알고 싶어요.","Your bag is three kilos over the limit.","How much is the overweight fee?","초과 요금이 얼마예요?","fee",["How much does the bag weigh?","Can I get a discount on my ticket?"],"Can you just pass it, please?",["money","pay"]],
      ["손에 든 작은 가방은 비행기에 들고 탈 거예요.","Is this bag going in the cabin with you?","Yes, this is my carry-on.","네, 이건 기내용이에요.","carry-on",["Yes, please check it all the way through.","No, it's not mine."],"Yes, this is my hand bag for airplane.",["carry-out","take-in"]],
      ["보조배터리는 부치는 가방이 아니라 기내용 가방에 넣어 뒀어요.","Do you have any batteries in your checked bag?","No, my power bank is in my carry-on.","아니요, 보조배터리는 기내용 가방에 있어요.","power bank",["No, my phone is fully charged.","Yes, could you charge it for me?"],"I have auxiliary battery in my bag.",["charger","adapter"]],
      ["탑승권을 받았어요. 언제부터 탈 수 있는지 궁금해요.","Here's your boarding pass.","What time does boarding start?","탑승은 몇 시에 시작해요?","boarding",["What time does the flight land?","Where can I buy a boarding pass?"],"When is the riding time?",["riding","landing"]],
      ["몇 번 게이트로 가야 하는지 몰라요.",null,"Which gate do I go to?","몇 번 게이트로 가요?","gate",["Which gate did you come from?","Is the gate free?"],"Gate number is what?",["door","exit"]],
      ["전광판에 내 비행기 옆에 Delayed가 떴어요.",null,"Is my flight delayed?","제 비행기 지연됐나요?","delayed",["Is my flight full?","Is my flight cheap?"],"My airplane is late-late?",["canceled","stopped"]],
      ["친구랑 같이 왔어요. 붙어 앉고 싶어요.","Is there anything else I can help you with?","Could my friend and I sit together?","친구랑 같이 앉을 수 있을까요?","together",["Could my friend sit in my seat?","Could my friend check in for me?"],"Me and friend, same place sit, please.",["alone","apart"]],
      ["수하물 태그를 받았어요. 도착해서 가방을 어디서 찾는지 궁금해요.","Here's your baggage claim tag.","Thanks. Where do I pick up my bag?","감사해요. 가방은 어디서 찾아요?","pick up",["Thanks. Where do I drop off my bag?","Thanks. Can I keep this tag?"],"Thanks. Where is my bag coming?",["pick out","take on"]],
      ["직원이 여권을 달라고 해요.","Can I see your passport, please?","Sure, here you go.","네, 여기요.",null,["Sure, go ahead.","Sure, I'll see it."],"Sure, here you are going.",[]],
      ["온라인으로 체크인은 이미 했어요. 가방만 맡기면 돼요.","Did you check in online?","Yes, I just need to drop off my bag.","네, 가방만 부치면 돼요.","drop off",["Yes, I just need to pick up my bag.","No, I don't have a bag."],"Yes, only bag throw.",["drop by","drop out"]],
      ["비상구 좌석이래요. 비상시 도울 수 있냐고 물어요.","This is an exit row. Are you willing to help in an emergency?","Yes, I can do that.","네, 할 수 있어요.",null,["Yes, I'm in an emergency.","Yes, where is the exit?"],"Yes, okay okay.",[]],
      ["항공 마일리지를 적립하고 싶어요.",null,"Can I add my frequent flyer number?","마일리지 회원 번호 넣어 주실 수 있나요?","frequent flyer",["Can I add another bag?","Can I use my phone number to fly?"],"Please save my mileage point.",["free flight","fast pass"]],
    ],
    q0: [
      ["w","창가 (자리)","Could I get a window seat?","window",["aisle","door","wall"]],
      ["w","통로 쪽 (자리)","I'd like an aisle seat.","aisle",["window","exit","gate"]],
      ["w","여권","Here's my passport.","passport",["password","ticket","visa"]],
      ["w","탑승권","Here's your boarding pass.","boarding pass",["passport","receipt","bag tag"]],
      ["w","(가방을) 부치다","I'd like to check this bag.","check",["carry","open","buy"]],
      ["w","기내용 가방","This is my carry-on.","carry-on",["checked bag","baggage claim","trunk"]],
      ["w","탑승구 (게이트)","Which gate do I go to?","gate",["door","exit","counter"]],
      ["w","지연된","Is my flight delayed?","delayed",["canceled","on time","early"]],
      ["g","창가 자리로 주실 수 있나요?","Could I ___ a window seat?","get",["gets","got","getting"],"Could I + 동사원형 = 정중한 부탁이에요."],
      ["g","이 가방을 부치고 싶어요.","I'd like ___ check this bag.","to",["for","at","on"],"I'd like to + 동사 = ~하고 싶어요."],
      ["g","제 여권 여기 있어요.","Here ___ my passport.","is",["are","am","be"],"Here is + 하나 · Here are + 여러 개"],
      ["g","저희 탑승권 여기 있어요.","Here ___ our boarding passes.","are",["is","am","be"],"boarding passes처럼 여러 개면 Here are예요."],
      ["g","탑승은 몇 시예요?","What ___ is boarding?","time",["clock","watch","timer"],"What time ~? = 몇 시에 ~?"],
      ["g","23번 게이트로 가세요.","Go ___ Gate 23.","to",["at","in","on"],"어디로 갈 때는 go to + 장소"],
      ["g","추가 가방이 하나 있어요.","I have ___ extra bag.","an",["a","two","much"],"모음 소리 앞에는 a 대신 an (an extra, an aisle)"],
    ],
  },
  "travel-2": {
    expr: [
      ["Could I get some water?","물 좀 주시겠어요?","Excuse me, could I get some water?"],
      ["I’ll have the chicken, please.","닭고기로 할게요.","I’ll have the chicken, please. Thank you."],
      ["Can I have another blanket?","담요 하나 더 주시겠어요?","It’s a bit cold. Can I have another blanket?"],
      ["Do you have any snacks?","간식 있나요?","Do you have any snacks left?"],
      ["Could you wake me up for the meal?","식사 때 깨워 주실 수 있나요?","Could you wake me up for the meal, please?"],
    ],
    rp: {
      who: "Crew", c: "#3F6B3A", title: "기내 서비스", intro: "승무원이 음료와 식사를 물어봐요. 물을 받고, 메뉴를 고르고, 담요를 하나 더 부탁해 보세요.",
      lines: [
        ["Hi there! Would you like something to drink?","안녕하세요! 음료 드시겠어요?"],
        ["Of course. And for dinner, we have chicken or beef.","물론이죠. 저녁은 닭고기와 소고기가 있어요."],
        ["Great choice. Is there anything else I can get you?","좋아요. 더 필요한 거 있으세요?"],
        ["No problem. I’ll bring it right away. Enjoy your meal!","그럼요. 바로 가져다드릴게요. 맛있게 드세요!",1],
      ],
      chips: ["Could I get some water?","I’ll have the chicken, please.","Can I have another blanket?"],
    },
    bank: [
      ["Please fasten your seat belt.","seat belt","___를 매 주세요.","안전벨트"],
      ["Could I get a pillow?","pillow","___ 좀 주시겠어요?","베개"],
      ["Would you like something to drink?","drink","___ 드시겠어요?","음료"],
      ["We have chicken or beef.","beef","닭고기와 ___가 있어요.","소고기"],
      ["Please put your bag in the overhead bin.","overhead bin","가방을 ___에 넣어 주세요.","머리 위 짐칸"],
      ["Can I use the restroom now?","restroom","지금 ___ 써도 될까요?","화장실 (호주: toilet)"],
      ["We will land in thirty minutes.","land","30분 후에 ___해요.","착륙","착륙하다"],
      ["Could I get an arrival card?","arrival card","___ 한 장 주시겠어요?","입국 신고서"],
      ["There is some turbulence.","turbulence","___가 조금 있어요.","난기류"],
      ["Can I have another blanket?","blanket","___ 하나 더 주시겠어요?","담요"],
    ],
    flow: {
      who: "Aiden", role: "승무원", c: "#3F6B3A",
      arrive: { staff: ["Hi there! Can I get you something to drink?","안녕하세요! 음료 드릴까요?"], ko: "물을 부탁해요", lv: ["Water, please.","Could I get some water?","Could I get some water, please? No ice.","Could I have some sparkling water, if you have it?","I'd love some water, and maybe a coffee a bit later, if that's okay."], kos: ["물이요.","물 좀 주시겠어요?","물 좀 주시겠어요? 얼음은 빼고요.","탄산수 있으면 좀 주시겠어요?","물 주시면 좋겠어요. 괜찮으면 이따가 커피도 한 잔 부탁드려요."] },
      mis: [
        { t: "식사 고르기", sit: "승무원이 식사를 물어봐요", ko: "닭고기로 할게요", re: "chicken|beef|i'?ll have|go with", staff: ["For dinner, we have chicken or beef.","저녁은 닭고기와 소고기가 있어요."], lv: ["Chicken, please.","I'll have the chicken, please.","I'll have the chicken, please. Thank you.","I'll go with the chicken. Does it come with rice?","I'll have the chicken, please — and could I swap the bread for some fruit?"], kos: ["닭고기요.","닭고기로 할게요.","닭고기로 할게요. 감사합니다.","닭고기로 할게요. 밥이 같이 나오나요?","닭고기로 할게요. 그리고 빵 대신 과일로 바꿔 주실 수 있나요?"] },
        { t: "담요 부탁하기", sit: "조금 추워요", ko: "담요 하나 더 주시겠어요?", re: "blanket", staff: ["Is there anything else I can get you?","더 필요한 거 있으세요?"], lv: ["Blanket, please.","Can I have another blanket?","It's a bit cold. Can I have another blanket?","Would you mind bringing me another blanket? It's quite cold.","It's freezing back here — could I get another blanket, or is there any way to turn the air down?"], kos: ["담요요.","담요 하나 더 주시겠어요?","좀 추워요. 담요 하나 더 주시겠어요?","담요 하나 더 가져다주실 수 있을까요? 꽤 추워서요.","여기 뒤쪽이 너무 추워요. 담요를 하나 더 주시거나, 에어컨을 좀 줄여 주실 수 있을까요?"] },
        { t: "화장실 묻기", sit: "식사가 끝났어요", ko: "지금 화장실 써도 되나요?", re: "restroom|bathroom|toilet", staff: ["Here you go. Enjoy your meal!","여기 있어요. 맛있게 드세요!"], lv: ["Restroom?","Can I use the restroom now?","Thank you. Can I use the restroom now?","Thanks. Is it okay to use the restroom during the meal service?","Thank you. Before you go — is the restroom free right now, or should I wait until the carts are gone?"], kos: ["화장실이요?","지금 화장실 써도 되나요?","감사합니다. 지금 화장실 써도 되나요?","감사해요. 식사 서비스 중에 화장실 써도 괜찮나요?","감사해요. 가시기 전에요, 지금 화장실 비어 있어요? 아니면 카트가 지나갈 때까지 기다릴까요?"] },
      ],
      twist: { k: "돌발 상황! 닭고기가 다 떨어졌어요", staff: ["I'm so sorry, we just ran out of chicken.","죄송해요, 닭고기가 방금 다 떨어졌어요."], ko: "다른 메뉴로 바꿔요", lv: ["Beef, then.","That's okay. I'll have the beef.","No problem. I'll have the beef, then.","That's fine. Is there a vegetarian option, or just beef?","No worries. Do you happen to have anything lighter? If not, the beef is fine."], kos: ["그럼 소고기요.","괜찮아요. 소고기로 할게요.","문제없어요. 그럼 소고기로 할게요.","괜찮아요. 채식 메뉴도 있나요, 아니면 소고기만 있나요?","괜찮아요. 혹시 좀 가벼운 메뉴 있어요? 없으면 소고기도 좋아요."] },
      end: ["Sure, it's right behind you. Let me know if you need anything!","네, 바로 뒤에 있어요. 필요한 거 있으면 말씀하세요!"],
    },
    more: [
      ["Is this your first time flying with us?","저희 항공 처음 이용하세요?",["Yes, it is.","No, I fly with you often.","It's my second time."]],
      ["Are you traveling for work or for fun?","일로 가세요, 여행으로 가세요?",["For fun. I'm on vacation.","For work.","Both, actually."]],
      ["Would you like some tea or coffee later?","이따가 차나 커피 드릴까요?",["Coffee, please.","Tea would be great.","No, thank you."]],
      ["Do you need anything to help you sleep?","주무시는 데 필요한 거 있으세요?",["Could I get an eye mask?","Earplugs, please.","I'm fine, thanks."]],
      ["Are you enjoying the movies?","영화는 재미있게 보고 계세요?",["Yes, there are many good ones.","Not really.","I haven't checked yet."]],
      ["We'll land in about two hours. Anything else?","두 시간 후에 착륙해요. 더 필요한 거 있으세요?",["No, I'm good. Thanks.","Could I get some water?","What's the weather like there?"]],
    ],
    quiz: [
      ["승무원이 음료를 물어요. 물을 마시고 싶어요.","Would you like something to drink?","Could I get some water, please?","물 좀 주시겠어요?","water",["Could I get some air, please?","Could I get some sleep, please?"],"Water give me.",["waiter","weather"]],
      ["식사로 닭고기와 소고기 중에 닭고기를 먹고 싶어요.","Chicken or beef?","I'll have the chicken, please.","닭고기로 할게요.","have",["I had chicken yesterday.","I'll have the window, please."],"Chicken, give me.",["be","do"]],
      ["좀 추워요. 담요가 하나 더 필요해요.",null,"Could I have an extra blanket?","담요 하나 더 주실 수 있나요?","blanket",["Could I have an extra seat?","Could I have an extra meal?"],"Blanket one more, please.",["bucket","basket"]],
      ["앞사람 등받이가 너무 넘어와서 불편해요. 승무원에게 부탁해요.",null,"Could you ask him to raise his seat a little?","앞사람한테 등받이를 조금만 세워 달라고 말해 주실 수 있나요?","raise",["Could you ask him to change seats with me?","Could you raise my seat a little?"],"His chair is too lying.",["race","rice"]],
      ["자는 동안 식사를 놓치고 싶지 않아요.",null,"Could you wake me up for the meal?","식사 때 깨워 주실 수 있나요?","wake me up",["Could you wake up for the meal?","Could you bring the meal after I sleep?"],"When meal, wake me.",["make me up","take me up"]],
      ["화장실 문 앞이에요. 안에 사람이 있는지 몰라요.",null,"Is anyone in there?","안에 누구 있어요?",null,["Is anyone sitting here?","Who is in the restroom's name?"],"Inside person exist?",[]],
      ["창가 자리인데 화장실에 가려면 옆 사람을 지나가야 해요.",null,"Excuse me, could I get past?","실례지만 좀 지나갈게요.","get past",["Excuse me, could I get off?","Excuse me, could you get up for the meal?"],"Sorry, I go.",["get pass","go pass"]],
      ["입국 신고서를 받았는데 펜이 없어요.","Do you need an arrival card?","Yes, please. Could I borrow a pen too?","네, 펜도 빌릴 수 있을까요?","borrow",["No, I already arrived.","Yes, please. Could I keep the pen?"],"Yes, please. Could I lend a pen too?",["lend","rent"]],
      ["면세품을 살 생각이 없어요.","Would you like anything from duty-free?","No, thank you. I'm fine.","아니요, 괜찮아요.","fine",["No, thank you. I'm free.","Yes, I'm duty-free."],"No need. Not want.",["free","find","fire"]],
      ["채식 식사를 주는데, 나는 그걸 신청한 적이 없어요.","Here's your vegetarian meal.","Oh, I didn't order that. I think there's a mistake.","저 그거 주문 안 했어요. 착오가 있는 것 같아요.","mistake",["Oh, I didn't eat that yet.","Oh, thanks. I love vegetarian food."],"Not mine, wrong wrong.",["miss","mess"]],
      ["다 먹은 쟁반을 치워 줬으면 해요.",null,"Could you take this tray, please?","이 쟁반 좀 가져가 주시겠어요?","take",["Could you bring this tray, please?","Could I take this tray home?"],"Please clean this.",["make","give"]],
      ["이어폰에서 소리가 안 나요.",null,"My headphones aren't working.","이어폰이 안 돼요.","working",["My headphones are too loud.","My headphones are in my bag."],"My earphone is broken-ed.",["walking","worked"]],
      ["도착까지 얼마나 남았는지 궁금해요.",null,"How long until we land?","착륙까지 얼마나 남았어요?","land",["How long until we take off?","How long is the flight back?"],"When we arrive time?",["lend","line"]],
      ["속이 울렁거려요. 비행기 멀미 같아요.","Are you okay?","I'm feeling a little airsick.","비행기 멀미가 좀 나요.","airsick",["I'm feeling a little homesick.","I'm feeling a little hungry."],"I have flying sickness.",["airline","airy"]],
      ["짐칸에 가방을 올려야 하는데 너무 높아요.",null,"Could you help me put this up there?","이거 위에 올리는 것 좀 도와주실 수 있나요?","put",["Could you help me take this down later?","Could you put me up there?"],"Help me, bag, up.",["pull","pat"]],
    ],
    q0: [
      ["w","물","Could I get some water?","water",["juice","tea","milk"]],
      ["w","담요","Could I have an extra blanket?","blanket",["pillow","jacket","towel"]],
      ["w","베개","Could I get a pillow?","pillow",["blanket","seat","bag"]],
      ["w","승무원","I'll ask the flight attendant.","flight attendant",["pilot","passenger","officer"]],
      ["w","화장실 (호주: toilet)","Where is the restroom?","restroom",["bedroom","kitchen","lobby"]],
      ["w","소고기","I'll have the beef, please.","beef",["chicken","pork","fish"]],
      ["w","간식","Do you have any snacks?","snack",["meal","dinner","menu"]],
      ["w","착륙하다","How long until we land?","land",["take off","board","fly"]],
      ["g","닭고기로 할게요.","I'll ___ the chicken, please.","have",["has","having","had"],"I'll have ~ = ~로 할게요 (주문할 때)"],
      ["g","물 좀 주시겠어요?","Could I get ___ water?","some",["a","an","many"],"water처럼 셀 수 없는 것 앞에는 some"],
      ["g","담요 하나 더 주실래요?","Could I have ___ extra blanket?","an",["a","many","some"],"extra는 모음 소리로 시작해서 an"],
      ["g","추워요.","I ___ cold.","am",["is","are","be"],"I 다음에는 am (I am = I’m)"],
      ["g","식사 때 깨워 주세요.","Please wake me ___ for the meal.","up",["on","off","in"],"wake me up = 나를 깨우다"],
      ["g","펜 좀 빌릴 수 있을까요?","Could I ___ a pen?","borrow",["lend","give","rent"],"내가 빌릴 땐 borrow · 남에게 빌려줄 땐 lend"],
      ["g","착륙까지 얼마나 남았어요?","How ___ until we land?","long",["much","many","old"],"How long ~? = 얼마나 오래 ~?"],
    ],
  },
  "travel-3": {
    expr: [
      ["I’m here on vacation.","휴가로 왔어요.","I’m here on vacation for a week."],
      ["I’m staying for five days.","5일 동안 있을 거예요.","I’m staying for five days."],
      ["I’m staying at a hotel downtown.","시내 호텔에 묵어요.","I’m staying at the Grand Hotel downtown."],
      ["It’s my first time here.","여기는 처음이에요.","It’s my first time here, so I’m excited."],
      ["Here’s my return ticket.","돌아가는 표 여기 있어요.","Here’s my return ticket, if you need it."],
    ],
    rp: {
      who: "Officer", c: "#2F2D3A", title: "입국 심사대", intro: "입국 심사관이 방문 목적과 기간, 숙소를 물어요. 짧고 분명하게 답해 보세요.",
      lines: [
        ["Hello. What’s the purpose of your visit?","안녕하세요. 방문 목적이 뭐예요?"],
        ["How long are you staying?","얼마나 머무르시나요?"],
        ["Where are you staying?","어디에 묵으시나요?"],
        ["Is this your first time here?","여기 처음 오셨어요?"],
        ["Okay. Enjoy your stay!","좋아요. 즐거운 여행 되세요!",1],
      ],
      chips: ["I’m here on vacation.","I’m staying for five days.","I’m staying at a hotel downtown.","It’s my first time here."],
    },
    bank: [
      ["What is the purpose of your visit?","purpose","방문 ___이 뭐예요?","목적"],
      ["I'm here on vacation.","vacation","___로 왔어요.","휴가 (호주: holiday)"],
      ["Do you have a return ticket?","return ticket","___ 있으세요?","돌아가는 표"],
      ["Please look at the camera.","camera","___를 봐 주세요.","카메라"],
      ["Put your fingers on the scanner.","fingers","스캐너에 ___을 올려 주세요.","손가락"],
      ["Do you have anything to declare?","declare","___할 물건 있으세요?","신고","신고하다"],
      ["I'm here for a business trip.","business trip","___으로 왔어요.","출장"],
      ["How long are you staying?","how long","___ 머무르시나요?","얼마나"],
      ["Where is the baggage claim?","baggage claim","___은 어디예요?","짐 찾는 곳"],
      ["Enjoy your stay!","stay","즐거운 ___ 되세요!","여행(머무름)","머무르다"],
    ],
    flow: {
      who: "Logan", role: "입국 심사관", c: "#2F2D3A",
      arrive: { staff: ["Hello. Passport, please.","안녕하세요. 여권 주세요."], ko: "여권을 건네요", lv: ["Here.","Here you go.","Here's my passport.","Sure. Here's my passport and my return ticket.","Of course. Here's my passport — I also have my hotel booking if you need it."], kos: ["여기요.","여기 있어요.","여기 제 여권이에요.","네. 여기 제 여권이랑 돌아가는 표예요.","물론이죠. 여기 여권이요. 필요하시면 호텔 예약 내역도 있어요."] },
      mis: [
        { t: "방문 목적 말하기", sit: "방문 목적을 물어봐요", ko: "휴가로 왔어요", re: "vacation|holiday|trip|here", staff: ["What's the purpose of your visit?","방문 목적이 뭐예요?"], lv: ["Vacation.","I'm here on vacation.","I'm here on vacation with my friend.","I'm here on vacation, mostly to see Sydney and the coast.","Mainly a vacation, though I'll also meet a client for one afternoon."], kos: ["휴가요.","휴가로 왔어요.","친구랑 휴가로 왔어요.","휴가로 왔어요. 주로 시드니랑 해안을 보려고요.","주로 휴가예요. 그래도 하루 오후는 고객사도 만나요."] },
        { t: "기간 · 숙소 말하기", sit: "얼마나 머무는지, 어디에 묵는지 물어봐요", ko: "5일 동안 시내 호텔에 묵어요", re: "stay|days|nights|hotel|week", staff: ["How long are you staying, and where?","얼마나 머무르시고, 어디에서 지내세요?"], lv: ["Five days. Hotel.","I'm staying for five days at a hotel.","I'm staying for five days at a hotel downtown.","I'm staying for five days at the Grand Hotel downtown.","Five nights in total — the first three downtown, then two near the beach."], kos: ["5일이요. 호텔이요.","호텔에서 5일 동안 묵어요.","시내 호텔에서 5일 동안 묵어요.","시내 그랜드 호텔에서 5일 동안 묵어요.","총 5박이에요. 처음 3박은 시내에서, 2박은 해변 근처에서요."] },
        { t: "첫 방문 말하기", sit: "여기 처음인지 물어봐요", ko: "여기 처음이에요", re: "first", staff: ["Is this your first time here?","여기 처음이세요?"], lv: ["Yes, first time.","Yes, it's my first time here.","Yes, it's my first time in Australia.","Yes, it's my first time here, so I'm really excited.","It's my first time in Sydney, although I visited Melbourne a few years ago."], kos: ["네, 처음이요.","네, 여기 처음이에요.","네, 호주는 처음이에요.","네, 여기 처음이라 정말 설레요.","시드니는 처음이에요. 몇 년 전에 멜버른은 가 봤어요."] },
      ],
      twist: { k: "돌발 상황! 돌아가는 표를 보여 달래요", staff: ["Do you have a return ticket?","돌아가는 표 있으세요?"], ko: "돌아가는 표를 보여 줘요", lv: ["Yes. Here.","Yes. Here it is.","Yes, it's on my phone. Here you go.","Yes, I'm flying back on Sunday. Here's the e-ticket.","Yes, I'm leaving on the twelfth — I can show you the booking on my phone."], kos: ["네. 여기요.","네. 여기 있어요.","네, 휴대폰에 있어요. 여기요.","네, 일요일에 돌아가요. 여기 전자 항공권이에요.","네, 12일에 떠나요. 휴대폰으로 예약 내역을 보여 드릴게요."] },
      end: ["Okay. Here's your passport. Enjoy your stay!","여권 여기 있어요. 즐거운 여행 되세요!"],
    },
    more: [
      ["What do you do for work?","무슨 일 하세요?",["I'm an office worker.","I'm a student.","I work in marketing."]],
      ["Who are you traveling with?","누구랑 여행하세요?",["I'm traveling alone.","With my friend.","With my family."]],
      ["How much cash are you carrying?","현금은 얼마나 가지고 계세요?",["About 300 dollars.","Not much. I use my card.","Around 500 dollars."]],
      ["Are you bringing any food?","음식 가지고 오셨어요?",["No, I'm not.","Just some snacks.","Only some chocolate."]],
      ["What places will you visit?","어디어디 가세요?",["The Opera House and Bondi Beach.","Mostly the city.","I'll visit some museums."]],
      ["Have you been to other countries recently?","최근 다른 나라에 가 보셨어요?",["Yes, Japan last year.","No, not recently.","I went to Vietnam in spring."]],
    ],
    quiz: [
      ["심사관이 방문 목적을 물어요. 휴가로 왔어요.","What's the purpose of your visit?","I'm here on vacation.","휴가로 왔어요.","vacation",["I'm here on a plane.","I'm here for the purpose."],"Purpose is travel.",["vocation","location"]],
      ["얼마나 머무는지 물어요. 5일 있을 거예요.","How long are you staying?","I'm staying for five days.","5일 동안 있어요.","for",["I'm staying at a hotel.","I stayed five days ago."],"Five days stay.",["during","since"]],
      ["어디서 묵는지 물어요. 시내 그랜드 호텔이에요.","Where are you staying?","At the Grand Hotel downtown.","시내 그랜드 호텔이요.","downtown",["For five days downtown.","I'm staying with pleasure."],"Hotel. Grand. Downtown.",["download","downstairs"]],
      ["이 나라는 처음이에요.","Is this your first time here?","Yes, it's my first time.","네, 처음이에요.","first",["Yes, it's my first name.","No, it's my first time."],"Yes, first visit is this.",["last","fast"]],
      ["직업을 물어요. 마케팅 일을 해요.","What do you do?","I work in marketing.","마케팅 일을 해요.","work",["I do sightseeing.","I'm doing fine, thanks."],"My job is marketing work.",["walk","word"]],
      ["혼자 왔는지 물어요. 친구랑 같이 왔어요.","Are you traveling alone?","No, I'm with my friend.","아니요, 친구랑 같이 왔어요.","with",["No, I'm alone with my friend.","Yes, I'm traveling with my friend."],"No, friend together.",["by","at"]],
      ["돌아가는 비행기표가 있는지 물어요.","Do you have a return ticket?","Yes, here's my return ticket.","네, 돌아가는 표 여기 있어요.","return",["Yes, here's my boarding pass.","Yes, I'll return the ticket."],"Yes, coming back ticket here.",["retire","repeat"]],
      ["세관 신고할 물건이 없어요.","Do you have anything to declare?","No, nothing to declare.","아니요, 신고할 것 없어요.","declare",["No, I have nothing to eat.","Yes, I'd like to declare my hotel."],"No, nothing to report me.",["decline","decide"]],
      ["음식이 있는지 물어요. 과자만 조금 있어요.","Are you carrying any food?","Just some snacks. Do I need to declare them?","과자만 있어요. 신고해야 하나요?","snacks",["Just some cash. Is that okay?","No, I already ate on the plane."],"Only cookie little bit.",["snakes","snaps"]],
      ["현금을 얼마나 가지고 있는지 물어요. 500달러쯤 있어요.","How much cash are you carrying?","About 500 dollars.","500달러 정도요.","About",["About five days.","It costs 500 dollars."],"Around 500 dollar money.",["Abroad","Ahead"]],
      ["심사관의 질문을 못 알아들었어요.",null,"Sorry, could you say that again?","죄송한데, 다시 말씀해 주실 수 있나요?","again",["Sorry, could you say that faster?","Sorry, I can't say."],"What? Again!",["gain","agent"]],
      ["카메라를 보라고 해요. 이렇게 하면 되는지 확인하고 싶어요.","Please look at the camera.","Like this?","이렇게요?",null,["Like a camera?","I like this."],"Me look, okay?",[]],
      ["지문 스캐너에 손가락을 올리래요. 어느 손인지 헷갈려요.","Put your fingers on the scanner.","Which hand, the right or the left?","어느 손이요, 오른손이요 왼손이요?","hand",["Which finger do you like?","Which scanner is better?"],"Right? Left?",["hang","hard"]],
      ["이 도시 다음에 어디로 가는지 물어요. 여기서 서울로 돌아가요.","Where are you going after this?","I'm flying back to Seoul from here.","여기서 서울로 돌아가요.","back",["I'm flying here from Seoul.","I'm going to the hotel after this."],"Next, Seoul return.",["black","bag"]],
      ["심사가 끝났어요. 인사하고 나가요.","Okay. Enjoy your stay!","Thank you. Have a good day!","감사합니다. 좋은 하루 보내세요!","good",["Thank you. Enjoy your stay too!","You're welcome. Enjoy!"],"Thank you. You too enjoy.",["god","goods","goody"]],
    ],
    q0: [
      ["w","휴가 (호주: holiday)","I'm here on vacation.","vacation",["business","study","work"]],
      ["w","출장","I'm here on a business trip.","business trip",["vacation","day trip","road trip"]],
      ["w","머물다","I'm staying for five days.","stay",["leave","visit","arrive"]],
      ["w","시내 · 도심 (호주: the city)","My hotel is downtown.","downtown",["upstairs","outside","overseas"]],
      ["w","돌아가는 표","Here's my return ticket.","return ticket",["one-way ticket","boarding pass","receipt"]],
      ["w","(세관에) 신고하다","I have nothing to declare.","declare",["decide","describe","deliver"]],
      ["w","현금","I have about 500 dollars in cash.","cash",["card","receipt","account"]],
      ["w","목적","What's the purpose of your visit?","purpose",["plan","price","place"]],
      ["g","5일 동안 있을 거예요.","I'm staying ___ five days.","for",["during","in","since"],"for + 기간 (for five days)"],
      ["g","그랜드 호텔에 묵어요.","I'm staying ___ the Grand Hotel.","at",["on","to","for"],"at + 장소 (at a hotel)"],
      ["g","여기 처음이에요.","It's my ___ time here.","first",["one","once","firstly"],"first time = 처음"],
      ["g","친구랑 같이 왔어요.","I'm here ___ my friend.","with",["and","to","for"],"with = ~와 함께"],
      ["g","마케팅 일을 해요.","I ___ in marketing.","work",["works","working","worked"],"I 다음에는 동사원형 (I work)"],
      ["g","다시 말씀해 주시겠어요?","Could you say that ___?","again",["more","back","repeat"],"again = 다시"],
      ["g","관광하러 왔어요.","I'm here ___ sightseeing.","for",["to","at","with"],"for + 명사 = ~하러 (for sightseeing, for work)"],
    ],
  },
  "biz-1": {
    expr: [
      ["Nice to finally meet you.","드디어 뵙네요.","Nice to finally meet you in person."],
      ["I’m in charge of marketing.","마케팅을 맡고 있어요.","I’m in charge of marketing for the Asia team."],
      ["I’ve heard a lot about you.","말씀 많이 들었어요.","I’ve heard a lot about your project."],
      ["Shall we get started?","시작할까요?","Everyone’s here. Shall we get started?"],
      ["Let’s keep in touch.","계속 연락해요.","It was great talking to you. Let’s keep in touch."],
    ],
    rp: {
      who: "Ms. Lee", c: "#493087", title: "첫 미팅", intro: "협력사 담당자를 처음 만났어요. 인사하고, 내 역할을 소개하고, 회의를 시작해 보세요.",
      lines: [
        ["Hi, you must be from PALLO. I’m Jenny Lee.","안녕하세요, 팔로에서 오셨죠? 제니 리예요."],
        ["Nice to meet you too. What do you do at PALLO?","저도 반가워요. 팔로에서 어떤 일을 하세요?"],
        ["Interesting! How long have you been on that team?","흥미롭네요! 그 팀에는 얼마나 계셨어요?"],
        ["Great. Shall we get started? Here’s today’s agenda.","좋아요. 시작할까요? 오늘 안건이에요.",1],
      ],
      chips: ["Nice to finally meet you.","I’m in charge of ___.","I’ve heard a lot about you.","Shall we get started?"],
    },
    bank: [
      ["Here is my business card.","business card","제 ___이에요.","명함"],
      ["Let's look at the agenda.","agenda","___을 볼까요.","안건"],
      ["I'm in charge of the budget.","budget","___을 맡고 있어요.","예산"],
      ["What is the deadline?","deadline","___이 언제예요?","마감"],
      ["Can you share your screen?","share","화면을 ___해 주실 수 있나요?","공유","공유하다"],
      ["Let me introduce my team.","introduce","저희 팀을 ___할게요.","소개","소개하다"],
      ["I'll send you the details by email.","details","___을 메일로 보내 드릴게요.","자세한 내용"],
      ["Our client is happy with it.","client","___가 만족해요.","고객사"],
      ["Let's set up a follow-up meeting.","follow-up","___ 회의를 잡아요.","후속"],
      ["Let's keep in touch.","keep in touch","계속 ___.","연락해요","계속 연락하다"],
    ],
    flow: {
      who: "Lily", role: "협력사 담당자", c: "#493087",
      arrive: { staff: ["Hi, you must be from PALLO. I'm Lily Park.","안녕하세요, 팔로에서 오셨죠? 릴리 박이에요."], ko: "반갑게 인사해요", lv: ["Hi. Nice to meet you.","Nice to finally meet you.","Nice to finally meet you. I'm from PALLO.","It's great to finally meet you in person.","Great to finally put a face to the name — thanks for having us."], kos: ["안녕하세요. 반가워요.","드디어 뵙네요.","드디어 뵙네요. 팔로에서 왔어요.","드디어 직접 뵙게 돼서 정말 반가워요.","드디어 얼굴을 뵙네요. 초대해 주셔서 감사해요."] },
      mis: [
        { t: "내 역할 소개하기", sit: "어떤 일을 하는지 물어봐요", ko: "마케팅을 맡고 있어요", re: "in charge|marketing|lead|team|responsible", staff: ["So, what do you do at PALLO?","팔로에서 어떤 일을 하세요?"], lv: ["Marketing.","I'm in charge of marketing.","I'm in charge of marketing for the Asia team.","I'm in charge of marketing in Asia, mainly social media and events.","I lead marketing for Asia — basically anything from campaigns to partnerships like this one."], kos: ["마케팅이요.","마케팅을 맡고 있어요.","아시아팀 마케팅을 맡고 있어요.","아시아 마케팅을 맡고 있어요. 주로 SNS랑 행사예요.","아시아 마케팅을 이끌고 있어요. 캠페인부터 이번 같은 협업까지 다 해요."] },
        { t: "회의 시작하기", sit: "다들 모였어요", ko: "시작할까요?", re: "shall we|start|begin|kick off", staff: ["Everyone's here now.","이제 다 모였네요."], lv: ["Start?","Shall we get started?","Great. Shall we get started?","Great, everyone's here. Shall we start with the agenda?","Perfect timing. Shall we kick off with a quick round of introductions and then go through the agenda?"], kos: ["시작해요?","시작할까요?","좋아요. 시작할까요?","좋아요, 다 오셨네요. 안건부터 시작할까요?","딱 맞춰 오셨네요. 간단히 서로 소개하고 나서 안건을 살펴볼까요?"] },
        { t: "연락 이어 가기", sit: "회의가 끝났어요", ko: "계속 연락해요", re: "keep in touch|email|follow up|talk soon|call", staff: ["Thanks for coming today.","오늘 와 주셔서 감사해요."], lv: ["Thank you. Talk soon.","Thank you. Let's keep in touch.","Thank you. It was great talking to you. Let's keep in touch.","Thanks for your time. I'll send you the details by email. Let's keep in touch.","Thanks so much. I'll follow up with a summary by Friday, and let's set up the next call then."], kos: ["감사합니다. 또 연락해요.","감사합니다. 계속 연락해요.","감사합니다. 이야기 나눠서 정말 좋았어요. 계속 연락해요.","시간 내 주셔서 감사해요. 자세한 내용은 메일로 보내 드릴게요. 계속 연락해요.","정말 감사해요. 금요일까지 요약본을 보내 드릴 테니, 그때 다음 통화를 잡아요."] },
      ],
      twist: { k: "돌발 상황! 매니저가 늦는대요", staff: ["Sorry, my manager is running ten minutes late.","죄송해요, 매니저가 10분 늦는대요."], ko: "괜찮다고 하고 다른 걸 먼저 해요", lv: ["Okay. No problem.","That's okay. We can wait.","No problem. Shall we start with small talk?","No worries. Shall we go over the timeline while we wait?","Not a problem at all. Why don't we cover the smaller points first and save the budget for when she arrives?"], kos: ["네. 괜찮아요.","괜찮아요. 기다릴게요.","괜찮아요. 가볍게 이야기부터 할까요?","괜찮아요. 기다리는 동안 일정을 먼저 볼까요?","전혀 문제없어요. 작은 것부터 다루고, 예산은 그분이 오시면 이야기할까요?"] },
      end: ["Sounds great. Talk soon!","좋아요. 또 연락해요!"],
    },
    more: [
      ["How was your trip here today?","오늘 오시는 길은 어땠어요?",["It was easy. Thanks.","There was a lot of traffic.","It was fine, thank you."]],
      ["How long have you been at PALLO?","팔로에서 일하신 지 얼마나 됐어요?",["About two years.","I joined last year.","Almost five years."]],
      ["What's your team working on these days?","요즘 팀에서 뭐 하세요?",["We're working on a new app.","We're planning a campaign.","We're opening an office in Japan."]],
      ["What do you think of our proposal?","저희 제안 어떻게 생각하세요?",["It looks great.","I like it, but I have a few questions.","Can we talk about the budget?"]],
      ["When would be a good time for the next meeting?","다음 미팅은 언제가 좋을까요?",["How about next Tuesday?","Any time next week is fine.","Can I check my schedule and email you?"]],
      ["Do you have any other questions for us?","더 궁금한 거 있으세요?",["No, that's all for now.","Who should I contact for details?","When is the deadline?"]],
    ],
    quiz: [
      ["협력사 담당자를 처음 직접 만났어요. 그동안 메일로만 연락했어요.","Hi, you must be from PALLO. I'm Jenny Lee.","Yes, I'm Tammy. Nice to finally meet you in person.","네, 태미예요. 드디어 직접 뵙네요.","in person",["Yes, I'm Tammy. Nice to meet you again.","Yes, I'm from PALLO. Where are you from?"],"Yes, I am PALLO's Tammy. Nice meeting.",["by person","on person"]],
      ["무슨 일을 하는지 물어요. 아시아 팀 마케팅을 맡고 있어요.","What do you do at PALLO?","I'm in charge of marketing for the Asia team.","아시아 팀 마케팅을 맡고 있어요.","in charge of",["I'm charging marketing for the Asia team.","I work at PALLO for three years."],"My position is marketing part.",["on charge of","in change of"]],
      ["그 팀에 얼마나 있었는지 물어요. 2년쯤 됐어요.","How long have you been on that team?","About two years now.","이제 2년쯤 됐어요.","About",["For two years ago.","Two years later."],"Two year.",["Since","During"]],
      ["상대 회사 프로젝트 이야기를 미리 많이 들었어요.",null,"I've heard a lot about your project.","프로젝트 얘기 많이 들었어요.","heard",["I've told a lot about your project.","I've heard a lot of your noise."],"I listened your project much.",["hear","heared"]],
      ["참석자가 다 모였어요. 회의를 시작하자고 해요.",null,"Since everyone's here, shall we get started?","다 모였으니 시작할까요?","get started",["Since everyone's here, shall we finish?","Since everyone's here, shall we leave?"],"Everybody come. Start!",["get starting","get start"]],
      ["커피나 차를 권해요. 물이면 충분해요.","Can I get you some coffee or tea?","Just water would be great, thanks.","물이면 충분해요, 감사합니다.","would be",["Coffee is great, I'll pay for it.","No thanks, I'm on a meeting."],"Water, okay.",["wood be","had be"]],
      ["명함을 건네요. 이메일 주소는 뒷면에 있어요.",null,"Here's my card. My email's on the back.","제 명함이에요. 이메일은 뒷면에 있어요.","card",["Here's my credit card.","Please take my car."],"This is my name card.",["cart","code"]],
      ["상대 이름을 어떻게 발음하는지 헷갈려요.",null,"Sorry, how do you pronounce your name?","죄송한데, 성함을 어떻게 발음하세요?","pronounce",["Sorry, how do you spell my name?","Sorry, what's your name again? I forgot it."],"Your name, how read?",["announce","promise"]],
      ["오는 길이 어땠는지 물어요. 차도 안 막히고 편하게 왔어요.","How was your trip here?","Pretty smooth, thanks. The traffic wasn't bad.","꽤 순조로웠어요. 차도 안 막혔고요.","smooth",["Pretty smooth, thanks. I'll trip tomorrow.","I'm here on a business trip."],"Trip was no problem, traffic no.",["smoothly","smell"]],
      ["이번 프로젝트에서 맡을 역할을 물어요. 런칭 캠페인을 맡아요.","So, what will your role be on this project?","I'll be handling the launch campaign.","런칭 캠페인을 맡게 될 거예요.","handling",["I'll be watching the launch on TV.","I handled my role last year."],"My role is campaign doing.",["handled","handle"]],
      ["상대가 빨리 말해서 마지막 부분을 놓쳤어요.",null,"Sorry, could you go over that last part again?","죄송한데, 마지막 부분 다시 말씀해 주시겠어요?","go over",["Sorry, could you go over there?","Sorry, can you speak Korean?"],"Pardon? Once more speak.",["go on","go off"]],
      ["3월에 출시하자는 의견에 동의해요.","We'd like to launch in March. What do you think?","That sounds good to me.","저는 좋아요.","sounds",["That sounds like March.","I don't think, I like it."],"I am agree.",["sound","sounding"]],
      ["예산을 오늘 확정해 달래요. 팀과 먼저 확인해야 해요.","Can you confirm the budget today?","Let me check with my team and get back to you.","팀이랑 확인하고 다시 연락드릴게요.","get back to",["Let me check my team and come back home.","Sure, I'll confirm it next year."],"I will ask team and call you after.",["get back from","get back at"]],
      ["미팅이 끝났어요. 시간 내 줘서 고맙다고 해요.",null,"Thanks for your time today.","오늘 시간 내 주셔서 감사해요.","time",["Thanks for your time yesterday.","Thanks for the time. What time is it?"],"Thank you for today's meeting time.",["team","tie"]],
      ["헤어지기 전에 앞으로도 연락하자고 해요.",null,"It was great meeting you. Let's keep in touch.","만나서 반가웠어요. 계속 연락해요.","keep in touch",["It was great meeting you. Let's keep in mind.","Nice to meet you. Let's get started."],"Nice to meet you. Contact often.",["keep in mind","keep on touch","keep in time"]],
    ],
    q0: [
      ["w","회의","Shall we start the meeting?","meeting",["meal","menu","message"]],
      ["w","명함","Here's my business card.","business card",["business trip","credit card","ID card"]],
      ["w","~을 담당하는","I'm in charge of marketing.","in charge of",["in change of","on charge of","charge for"]],
      ["w","동료","This is my coworker, Jin.","coworker",["customer","boss","guest"]],
      ["w","일정","Let's check the schedule.","schedule",["budget","contract","invoice"]],
      ["w","(회의) 안건","Here's today's agenda.","agenda",["schedule","budget","report"]],
      ["w","예산","Can you confirm the budget?","budget",["profit","price","bill"]],
      ["w","출시하다","We'll launch in March.","launch",["lunch","land","leave"]],
      ["g","만나서 반가워요.","Nice to ___ you.","meet",["meeting","met","meets"],"Nice to + 동사원형"],
      ["g","마케팅을 맡고 있어요.","I'm in charge ___ marketing.","of",["for","on","at"],"in charge of + 맡은 일"],
      ["g","여기서 2년째 일하고 있어요.","I've worked here ___ two years.","for",["since","during","ago"],"have + 과거분사 + for + 기간"],
      ["g","말씀 많이 들었어요.","I've ___ a lot about you.","heard",["hear","hearing","listened"],"have 다음에는 과거분사 (heard)"],
      ["g","시작할까요?","___ we get started?","Shall",["Do","Are","Did"],"Shall we ~? = ~할까요? (제안)"],
      ["g","저는 좋아요.","That ___ good to me.","sounds",["sound","sounding","is sound"],"That은 하나라서 동사에 -s (That sounds)"],
      ["g","다시 연락드릴게요.","I'll get back ___ you.","to",["for","at","with"],"get back to + 사람 = 다시 연락하다"],
    ],
  },
  "cafe-1": {
    expr: [
      ["Can I change my order?","주문을 바꿀 수 있을까요?","Sorry, can I change my order?"],
      ["Could I get it with oat milk?","오트밀크로 해 주실 수 있나요?","Could I get it with oat milk instead?"],
      ["Can you make it less sweet?","덜 달게 해 주실 수 있나요?","Can you make it less sweet, please?"],
      ["For here, please.","먹고 갈게요.","For here, please. Thanks."],
      ["Is there a free table?","빈자리 있나요?","Is there a free table by the window?"],
    ],
    rp: {
      who: "Barista", c: "#138A9E", title: "카페 카운터", intro: "라테를 주문했는데 바꾸고 싶어요. 우유를 바꾸고, 덜 달게 부탁하고, 자리도 물어보세요.",
      lines: [
        ["Hi! One iced latte, right?","안녕하세요! 아이스 라테 하나 맞죠?"],
        ["Sure, no problem. Anything else?","네, 그럼요. 더 필요한 거 있으세요?"],
        ["Got it. For here or to go?","알겠습니다. 드시고 가세요, 가져가세요?"],
        ["Here you go. There’s a free table by the window!","여기 있어요. 창가에 빈자리 있어요!",1],
      ],
      chips: ["Can I change my order?","Could I get it with oat milk?","Can you make it less sweet?","For here, please."],
    },
    bank: [
      ["Can I get a large size?","large","___ 사이즈로 주세요.","큰"],
      ["Could I get it with less ice?","less ice","___ 해 주세요.","얼음 적게"],
      ["I'd like an extra shot.","extra shot","___을 추가하고 싶어요.","샷","샷 추가"],
      ["Is it decaf?","decaf","___인가요?","디카페인"],
      ["Can I have a straw?","straw","___ 하나 주시겠어요?","빨대"],
      ["Here is your receipt.","receipt","___ 여기 있어요.","영수증"],
      ["Can you make it less sweet?","sweet","덜 ___ 해 주세요.","달게","단"],
      ["For here or to go?","to go","드시고 가세요, ___?","가져가세요","포장 (가져가는)"],
      ["Can I pay by card?","card","___로 계산할 수 있나요?","카드"],
      ["Is there a free table?","free table","___ 있나요?","빈자리"],
    ],
    flow: {
      who: "Lily", role: "바리스타", c: "#138A9E",
      arrive: { staff: ["Hi! One iced latte, right?","안녕하세요! 아이스 라테 하나 맞죠?"], ko: "내 주문이 맞다고 해요", lv: ["Yes.","Yes, that's right.","Yes, that's mine.","Yes, that's mine. Thank you.","Yes, that's mine — thanks for being so quick."], kos: ["네.","네, 맞아요.","네, 제 거예요.","네, 제 거예요. 감사합니다.","네, 제 거예요. 빨리 만들어 주셔서 감사해요."] },
      mis: [
        { t: "주문 바꾸기", sit: "음료가 나오기 전이에요", ko: "주문을 바꿀 수 있을까요?", re: "change|switch", staff: ["It's almost ready.","거의 다 됐어요."], lv: ["Change, please.","Can I change my order?","Sorry, can I change my order?","Sorry, is it too late to change my order?","I'm really sorry — if it's not too much trouble, could I still change my order?"], kos: ["바꿀게요.","주문 바꿀 수 있을까요?","죄송한데, 주문 바꿀 수 있을까요?","죄송한데, 주문 바꾸기엔 너무 늦었나요?","정말 죄송해요. 번거롭지 않으시면 아직 주문을 바꿀 수 있을까요?"] },
        { t: "우유 바꾸기", sit: "뭘로 바꿀지 물어봐요", ko: "오트밀크로 해 주세요", re: "oat", staff: ["Sure. What would you like?","그럼요. 뭘로 드릴까요?"], lv: ["Oat milk, please.","Could I get it with oat milk?","Could I get it with oat milk instead?","Could I get it with oat milk instead of regular milk?","Could you make it with oat milk instead, and maybe a little less ice?"], kos: ["오트밀크요.","오트밀크로 해 주실 수 있나요?","대신 오트밀크로 해 주실 수 있나요?","일반 우유 대신 오트밀크로 해 주실 수 있나요?","대신 오트밀크로 만들어 주시고, 얼음도 조금 적게 해 주실 수 있나요?"] },
        { t: "자리 묻기", sit: "음료를 받았어요", ko: "빈자리 있나요?", re: "table|seat|sit", staff: ["Here you go. For here or to go?","여기 있어요. 드시고 가세요, 가져가세요?"], lv: ["Here. Table?","For here. Is there a free table?","For here, please. Is there a free table?","For here, please. Is there a free table by the window?","For here, thanks. Is there anywhere quiet to sit? I need to make a call."], kos: ["여기서요. 자리요?","먹고 갈게요. 빈자리 있나요?","여기서 먹고 갈게요. 빈자리 있나요?","먹고 갈게요. 창가에 빈자리 있나요?","먹고 갈게요, 감사해요. 조용히 앉을 곳 있을까요? 전화를 해야 해서요."] },
      ],
      twist: { k: "돌발 상황! 오트밀크가 떨어졌어요", staff: ["Oh, sorry. We're out of oat milk today.","아, 죄송해요. 오늘 오트밀크가 떨어졌어요."], ko: "다른 우유로 바꿔요", lv: ["Soy milk, then.","That's okay. Do you have soy milk?","No problem. Could I get it with soy milk?","That's fine. What other milk do you have?","Ah, no worries. Which non-dairy option would you recommend instead?"], kos: ["그럼 두유요.","괜찮아요. 두유 있어요?","괜찮아요. 두유로 해 주실 수 있나요?","괜찮아요. 다른 우유는 뭐가 있어요?","아, 괜찮아요. 대신 어떤 식물성 우유를 추천하세요?"] },
      end: ["Sure! There's a free table by the window.","네! 창가에 빈자리 있어요."],
    },
    more: [
      ["Is this your first time here?","여기 처음 오셨어요?",["Yes, it is.","No, I come here often.","I've been here once."]],
      ["Would you like anything to eat with that?","같이 드실 거 있으세요?",["Can I get a muffin?","No, just the drink.","What do you recommend?"]],
      ["How's your drink?","음료 어떠세요?",["It's perfect. Thank you.","It's a little sweet.","It's great!"]],
      ["Do you need the Wi-Fi password?","와이파이 비밀번호 필요하세요?",["Yes, please.","No, I'm fine.","Is it on the receipt?"]],
      ["Are you working or just relaxing today?","오늘 일하세요, 쉬세요?",["I'm working on my laptop.","Just relaxing.","I'm meeting a friend."]],
      ["Can I get you anything else?","더 필요한 거 있으세요?",["No, thank you.","Can I get some water?","Could I get a refill later?"]],
    ],
    quiz: [
      ["바리스타가 주문을 확인해요. 마음이 바뀌어서 주문을 바꾸고 싶어요.","Hi! One iced latte, right?","Actually, could I change my order?","저기, 주문 좀 바꿀 수 있을까요?","change",["Actually, could I charge my order?","Actually, could I order my change?"],"Order change, possible?",["charge","chance"]],
      ["일반 우유 말고 오트밀크로 바꾸고 싶어요.",null,"Could I get it with oat milk instead?","대신 오트밀크로 해 주실 수 있나요?","instead",["Could I get it with oat milk in the bag?","Could I get some oatmeal instead?"],"Oat milk change, please.",["inside","instant"]],
      ["단 걸 별로 안 좋아해요.","Anything else?","Could you make it less sweet?","덜 달게 해 주실 수 있나요?","less",["Could you make it more sweet?","Could you make it less sweat?"],"Sugar little, please.",["lass","loss"]],
      ["카페에 앉아서 마시고 갈 거예요.","For here or to go?","For here, please.","먹고 갈게요.","here",["To go, please.","For you, please."],"Eat here.",["hear","hire"]],
      ["큰 사이즈로 마시고 싶어요.","What size would you like?","Can I get a large?","큰 걸로 주실래요?","large",["Can I get a larger cup later?","Can I get a large discount?"],"Big size, please.",["largely","lodge"]],
      ["얼음이 많으면 금방 싱거워져요. 얼음을 적게 넣어 달라고 해요.",null,"Light ice, please.","얼음 적게 주세요.","Light",["Light coffee, please.","No ice cream, please."],"Ice little, please.",["Night","Tight"]],
      ["커피를 더 진하게 마시고 싶어요.",null,"Could I add an extra shot?","샷 추가할 수 있을까요?","extra",["Could I add an extra cup?","Could I take an extra photo?"],"One more shot plus, please.",["extract","exit"]],
      ["금액을 들었어요. 카드로 내고 싶어요.","That'll be 6.50.","Can I pay by card?","카드로 계산할 수 있어요?","by",["Can I pay by tomorrow?","Can I pay my card?"],"Card is okay?",["to","for"]],
      ["영수증은 필요 없어요.","Would you like a receipt?","No, I'm good, thanks.","아니요, 괜찮아요.","good",["No, I'm good at it.","Yes, I'm good, thanks."],"No need receipt.",["goal","gold"]],
      ["주문할 때 이름을 물어요.","Can I get a name for the order?","It's Tammy. T-A-M-M-Y.","태미예요. T-A-M-M-Y.",null,["It's an iced latte.","My order name is coffee."],"My name is Tammy, call me.",[]],
      ["오트밀크로 바꿨는데 일반 우유로 나온 것 같아요.",null,"Sorry, I think this is regular milk. I asked for oat milk.","죄송한데, 이거 일반 우유 같아요. 오트밀크로 부탁드렸거든요.","asked for",["Sorry, I think this is oat milk. I asked for regular.","It's fine, I'll just take it. Thanks!"],"This is wrong! Change!",["asked to","asked at"]],
      ["빈자리처럼 보이는데 가방이 놓여 있어요.",null,"Is this seat taken?","이 자리 사람 있어요?","taken",["Is this seat taking?","Can I take this seat home?"],"Here, somebody sit?",["token","takes"]],
      ["와이파이를 쓰고 싶어요.",null,"What's the Wi-Fi password?","와이파이 비밀번호가 뭐예요?","password",["Is the Wi-Fi free with coffee?","Can you pass the word?"],"Wi-Fi password, please teach me.",["passport","pass"]],
      ["휴대폰 배터리가 얼마 안 남았어요. 충전하고 싶어요.",null,"Is there an outlet I could use?","쓸 수 있는 콘센트 있어요?","outlet",["Is there an outlet mall nearby?","Is there an outlet for my coffee?"],"Where is consent?",["outlook","output"]],
      ["나갈 때 바리스타가 인사해요.","Have a great day!","Thanks, you too!","감사해요, 그쪽도요!","too",["Thanks, me too!","You're welcome, have a great day!"],"Thank you, same same.",["to","two"]],
    ],
    q0: [
      ["w","뜨거운 (음료)","One hot latte, please.","hot",["iced","cold","cool"]],
      ["w","얼음","Light ice, please.","ice",["rice","water","cup"]],
      ["w","우유","Could I get it with oat milk?","milk",["water","sugar","syrup"]],
      ["w","영수증","Can I get a receipt?","receipt",["recipe","ticket","menu"]],
      ["w","빨대","Could I get a straw?","straw",["spoon","lid","napkin"]],
      ["w","콘센트","Is there an outlet I could use?","outlet",["consent","charger","cable"]],
      ["w","포장 (가져갈게요)","To go, please.","to go",["for here","to stay","delivery"]],
      ["w","비밀번호","What's the Wi-Fi password?","password",["passport","username","pass"]],
      ["g","라테 한 잔 주세요.","Can I get ___ latte?","a",["an","much","many"],"자음 소리 앞 a (a latte) · 모음 소리 앞 an (an iced latte)"],
      ["g","아이스 라테 하나 주세요.","Can I get ___ iced latte?","an",["a","much","many"],"iced는 모음 소리로 시작해서 an"],
      ["g","덜 달게 해 주세요.","Could you make it ___ sweet?","less",["fewer","small","lower"],"less + 형용사 = 덜 ~하게"],
      ["g","대신 오트밀크로 해 주세요.","Could I get it ___ oat milk instead?","with",["by","in","for"],"with + 재료 = ~를 넣어서"],
      ["g","카드로 계산할 수 있어요?","Can I pay ___ card?","by",["to","at","for"],"by card = 카드로 · in cash = 현금으로"],
      ["g","이 자리 사람 있어요?","Is this seat ___?","taken",["take","took","taking"],"be + 과거분사 (is taken) = 차지되어 있다"],
      ["g","물 두 잔 주세요.","Two ___ of water, please.","glasses",["glass","glasss","glassies"],"여러 개면 복수형 · glass → glasses"],
    ],
  },
};

/** 처음 5장면(프로토타입에서 뽑은 것) + 맵별 파일(data/scenes)에 손으로 쓴 나머지 장면 */
const ALL_SCENES: Record<string, SceneContent> = {
  ...BASE_SCENES,
  ...TRAVEL_A_SCENES,
  ...TRAVEL_B_SCENES,
  ...BIZ_SCENES,
  ...BIZ_B_SCENES,
  ...CAFE_SCENES,
  ...CAFE_B_SCENES,
  ...CAMPUS_A_SCENES,
  ...CAMPUS_B_SCENES,
  ...CAMPUS_C_SCENES,
  // 일본어 상황 맵 (구절마다 띄어 쓴 일본어 · 뜻은 한국어)
  ...JA_TRAVEL_A_SCENES,
  ...JA_TRAVEL_B_SCENES,
  ...JA_BIZ_SCENES,
  ...JA_BIZ_B_SCENES,
  ...JA_CAFE_SCENES,
  ...JA_CAFE_B_SCENES,
  ...JA_CAMPUS_SCENES,
  ...JA_CAMPUS_B_SCENES,
};

/** 난이도별 표현 · 단어 (data/scenes-lv · 맵마다 한 파일) */
const SCENE_LEVELS: Record<string, SceneLevels> = { ...TRAVEL_LV, ...BIZ_LV, ...CAFE_LV, ...CAMPUS_LV, ...JA_TRAVEL_LV, ...JA_BIZ_LV, ...JA_CAFE_LV, ...JA_CAMPUS_LV };

export const SCENE_CONTENT: Record<string, SceneContent> = Object.fromEntries(Object.entries(ALL_SCENES).map(([id, c]) => [id, SCENE_LEVELS[id] ? { ...c, lvs: SCENE_LEVELS[id] } : c]));
