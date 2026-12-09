/**
 * 흔한 영어 낱말 (기본꼴) — 규칙 교정(fixSentence · 상황 맵 fixParts · lesson34 aiFix)이 이 낱말은 '오타'로 고치지 않아요.
 * 작은 교정 사전에 없는 맞는 낱말을 비슷한 사전 낱말로 바꾸던 일 (near → hear · station → situation · 2026-12-09 사용자).
 * 고칠 후보로는 쓰지 않아요 — 후보는 화면 문장 · 기존 교정 사전에서만 (낱말이 많으면 엉뚱한 후보가 늘어요).
 * 꼴이 바뀐 것(-s · -es · -ed · -ing · -ly · -er · -est · -ies)은 isKnownWord 가 기본꼴로 찾아요.
 */
const LIST = `
a able about above abroad absent accept accident account across act action active activity actor actress actual add address adult advance adventure advice afraid after afternoon again against age ago agree ahead air airline airplane airport aisle alarm album alcohol alive all allergy allow almost alone along already also although always amazing among amount angry animal another answer any anybody anyone anything anyway anywhere apartment apple appointment april area arm armchair around arrive arrival art article artist as ask asleep at attention attractive august aunt autumn available avenue average awake away awesome awful
baby back bad bag baggage bake bakery balcony ball banana band bank bar barber baseball basket basketball bath bathroom battery be beach bean bear beautiful because become bed bedroom beef beer before begin beginning behind believe bell belong below belt beside best better between bicycle big bike bill bird birthday bit bite black blanket blood blouse blue board boarding boat body boil book booking bookstore boot border bored boring born borrow boss both bottle bottom bowl box boy brain bread break breakfast bridge bright bring brother brown brush build building burger burn bus business busy but butter button buy by
cab cabin cafe cafeteria cake calendar call calm camera camp camping can cancel candy cap capital car card care careful carry cart case cash cashier castle cat catch cause ceiling center central century chair chance change channel charge cheap check checkout cheese chef chicken child chocolate choice choose church cinema circle city class classroom clean clear clerk climb clinic clock close closet clothes cloud cloudy club coach coat coffee coin cold collect college color come comfortable company complain complete computer concert condition confirm connect connection contact continue cook cookie cool copy corner correct cost cotton couch could count counter country couple course cousin cover crazy cream credit cross crowd crowded cry cup cupboard curry customer cut cute
dad daily dance danger dangerous dark date daughter day dead deal dear decide decision deep delay delicious deliver dentist department departure depend describe desk dessert destination detail dictionary die diet different difficult dining dinner direct direction dirty discount discuss dish doctor document dog dollar door double down downstairs downtown drama draw dream dress drink drive driver drop drug dry during duty
each ear early earn earth easily east easy eat egg either elevator else email empty end engine enjoy enough enter entrance envelope escalator especially euro evening event ever every everybody everyone everything everywhere exactly exam example excellent except exchange excited exciting excuse exercise exit expect expensive experience explain express extra eye
face fact factory fall false family famous fan far fare farm fashion fast fat father favorite fear february fee feel festival fever few field fill film final finally find fine finger finish fire first fish fit fix flat flight floor flower flu fly follow food foot football for foreign forest forget fork form forward free freezer fresh friday fridge friend friendly from front fruit full fun funny furniture future
game garden gas gate gentleman get gift girl give glad glass glasses go goal gold golf good goodbye grade grandfather grandmother grape grass gray great green greet grocery ground group grow guess guest guide guitar gym
hair half hall hamburger hand handle happen happy hard hat hate have he head headache health healthy hear heart heat heavy height hello help her here hi high hike hiking hill him hip his history hit hobby hold holiday home homework honest hope horse hospital hot hotel hour house how however hug huge hungry hurry hurt husband
i ice idea if ill important in include information inside instead interest interested interesting international internet into invite island it item
jacket january jeans job join joke journey juice july jump june just
keep key kid kilo kilogram kilometer kind king kitchen knee knife know
lady lake lamp land language large last late later laugh laundry lazy learn least leave left leg lemon lend less lesson let letter library lie life lift light like line list listen little live living local lock long look lose lost lot loud love lovely low luck lucky luggage lunch
machine mad magazine mail main make man manager many map march market married matter may maybe meal mean meat medicine medium meet meeting member menu message metal meter middle midnight might mile milk mind minute mirror miss mistake modern moment monday money month more morning most mother motorcycle mountain mouse mouth move movie much museum music must my
name narrow nation nature near nearby nearly neck need neighbor nervous never new news newspaper next nice night no nobody noise noisy none noodle noon nor normal north nose not note nothing notice novel november now number nurse
o'clock object ocean october of off offer office often oil okay old on once one online only open opinion or orange order other our out outside oven over own
pack package page pain paint pair palace pants paper pardon parent park parking part party pass passenger passport past pasta pay payment peace pen pencil people pepper perfect perhaps person phone photo piano pick picnic picture pie piece pillow pink pizza place plan plane plant plate platform play please pleased pocket point police polite pool poor popular pork possible post postcard pot potato pound practice prefer prepare present pretty price print private prize probably problem program promise pull purple purse push put
quarter queen question quick quickly quiet quite
radio rain rainy raise rather read ready real really reason receipt receive recommend red refund refrigerator relax remember rent repair repeat reservation reserve rest restaurant restroom return rice rich ride right ring river road rock room round row rule run
sad safe salad sale salt same sand sandwich saturday sauce save say scarf school science sea season seat second see seem sell send september serious serve service set seven several shampoo share she ship shirt shoe shop shopping short should shoulder shout show shower shut shy sick side sign simple since sing single sink sir sister sit size skirt sky sleep slow small smell smile smoke snack snow so soap soccer sock sofa soft some somebody someone something sometimes somewhere son song soon sorry sound soup south space speak special spend spicy spoon sport spring square stairs stamp stand star start station stay steak still stomach stop store storm story straight strange street strong student study stuff style subway succeed such sugar suit suitcase summer sun sunday sunny supermarket supper sure surprise sweater sweet swim swimming
table take talk tall taste taxi tea teach teacher team teeth telephone television tell temperature tennis terminal terrible test than thank that the theater their them then there these they thick thin thing think thirsty this those though throat through thursday ticket tidy tie time tip tired to toast today together toilet tomato tomorrow tonight too tooth top total touch tour tourist towel tower town toy traffic train transfer travel tree trip trouble trousers true try tuesday turn twice type
umbrella uncle under understand unfortunately university until up upstairs us use useful usual usually
vacation various vegetable very view village visit voice
wait waiter waitress wake walk wall wallet want warm wash watch water way we wear weather wednesday week weekend weight welcome well west wet what wheel when where which while white who whole why wide wife will win wind window windy wine winter wish with without woman wonderful word work world worry would write wrong
yard year yellow yes yesterday yet you young your
zero zone zoo
`;

export const EN_WORDS: ReadonlySet<string> = new Set(LIST.split(/\s+/).filter(Boolean));

/** 흔한 낱말이거나 그 꼴이 바뀐 것인지 (stations · checked · checking · nearly · cities · driving · nicer …) */
export function isKnownWord(w: string, more?: ReadonlySet<string>): boolean {
  const x = w.toLowerCase();
  const has = (s: string) => EN_WORDS.has(s) || !!more?.has(s);
  if (has(x)) return true;
  const stems = [x.replace(/ies$/, 'y'), x.replace(/es$/, ''), x.replace(/s$/, ''), x.replace(/ed$/, ''), x.replace(/d$/, ''), x.replace(/ing$/, ''), x.replace(/ing$/, 'e'), x.replace(/ly$/, ''), x.replace(/er$/, ''), x.replace(/est$/, ''), x.replace(/ied$/, 'y'), x.replace(/(?<=e)r$/, ''), x.replace(/(?<=e)st$/, '')];
  // 겹친 끝 글자 (stopped · running · bigger)
  const dbl = x.match(/^(.*?)([b-df-hj-np-tv-z])\2(ed|ing|er|est)$/);
  if (dbl) stems.push(dbl[1] + dbl[2]);
  return stems.some((s) => s !== x && s.length >= 2 && has(s));
}
