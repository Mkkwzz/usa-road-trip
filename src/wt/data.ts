// Справка по Work and Travel. Каждый пункт с источником и датой проверки.
// verified: true — подтверждено официальной страницей 10.12.2026; false — общий совет или пункт, который надо уточнить у спонсора.
// Правила и суммы меняются: перед действием откройте ссылку и сверьте.

export const CHECKED_ON = '2026-12-10';

export type Anchor = 'departure' | 'start' | 'end';

export interface Step {
  id: string;
  phase: 'before' | 'arrival' | 'during' | 'after';
  title: string;
  detail: string;
  anchor: Anchor;
  /** Дней от якорной даты: минус — до неё, плюс — после. */
  offset: number;
  /** true — срок задан официальным правилом, false — это моя рекомендация. */
  official: boolean;
  verified: boolean;
  source?: { label: string; url: string };
}

export const PHASES: Record<Step['phase'], string> = {
  before: 'До вылета',
  arrival: 'Первые дни в США',
  during: 'Во время программы',
  after: 'Конец программы и после',
};

export const STEPS: Step[] = [
  {
    id: 'sponsor', phase: 'before', anchor: 'departure', offset: -120, official: false, verified: false,
    title: 'Выбрать спонсора и прочитать договор',
    detail: 'Спонсор выдаёт форму DS-2019. Проверьте, какие сборы он берёт и что входит в цену. Не платите никому, кто обещает «гарантированную» работу за отдельные деньги.',
    source: { label: 'Госдепартамент: программы J-1', url: 'https://j1visa.state.gov' },
  },
  {
    id: 'ds2019', phase: 'before', anchor: 'departure', offset: -90, official: false, verified: false,
    title: 'Получить DS-2019 и сверить данные',
    detail: 'Имя как в паспорте, даты программы, категория Summer Work Travel. Ошибку проще исправить сразу, чем перед собеседованием.',
  },
  {
    id: 'sevis', phase: 'before', anchor: 'departure', offset: -75, official: false, verified: true,
    title: 'Оплатить сбор SEVIS I-901: $35',
    detail: 'Для Summer Work Travel сбор $35. Платится на официальном сайте fmjfee.com, распечатайте подтверждение для собеседования.',
    source: { label: 'ICE: вопросы по сбору I-901', url: 'https://www.ice.gov/sevis/i901/faq' },
  },
  {
    id: 'ds160', phase: 'before', anchor: 'departure', offset: -70, official: false, verified: false,
    title: 'Заполнить анкету DS-160',
    detail: 'Онлайн-анкета на официальном сайте консульских служб. Сохраните страницу подтверждения с штрихкодом.',
    source: { label: 'DS-160 (официальный сайт)', url: 'https://ceac.state.gov/genniv/' },
  },
  {
    id: 'interview', phase: 'before', anchor: 'departure', offset: -60, official: false, verified: true,
    title: 'Записаться на собеседование и оплатить визовый сбор',
    detail: 'Обычно $185, но для участников программ, спонсируемых правительством США, сбор не взимается. Уточните у спонсора, относится ли это к вам. Летом записи на собеседование расходятся быстро.',
    source: { label: 'Госдепартамент: сборы за визы', url: 'https://travel.state.gov/content/travel/en/us-visas/visa-information-resources/fees/fees-visa-services.html' },
  },
  {
    id: 'insurance', phase: 'before', anchor: 'departure', offset: -30, official: false, verified: false,
    title: 'Оформить медицинскую страховку',
    detail: 'Участникам J-1 нужна страховка с минимальным покрытием, которое задаёт программа. Спросите у спонсора точные требования до покупки.',
  },
  {
    id: 'job', phase: 'before', anchor: 'departure', offset: -45, official: true, verified: true,
    title: 'Согласовать работу со спонсором',
    detail: 'Начинать работу можно только после того, как спонсор проверил условия и работодателя. Позиции, где оплата только с комиссии и не гарантирован минимум зарплаты, запрещены.',
    source: { label: '22 CFR 62.32, Summer Work Travel', url: 'https://www.ecfr.gov/current/title-22/section-62.32' },
  },
  {
    id: 'tickets', phase: 'before', anchor: 'departure', offset: -21, official: false, verified: false,
    title: 'Купить билеты и забронировать первые ночи',
    detail: 'Покупайте после получения визы. Въезд в США разрешён не раньше чем за 30 дней до начала программы.',
  },
  {
    id: 'arrive', phase: 'arrival', anchor: 'start', offset: -30, official: true, verified: true,
    title: 'Не прилетать раньше чем за 30 дней до начала программы',
    detail: 'Это правило Госдепартамента для участников J-1. Пограничник смотрит на даты в DS-2019.',
    source: { label: 'SSA POMS: проверка DS-2019', url: 'https://secure.ssa.gov/poms.nsf/lnx/0110211355' },
  },
  {
    id: 'address', phase: 'arrival', anchor: 'start', offset: 10, official: true, verified: true,
    title: 'Сообщить спонсору адрес проживания',
    detail: 'Не позже десяти дней после того, как вы нашли жильё, и после каждой смены адреса.',
    source: { label: '22 CFR 62.32', url: 'https://www.ecfr.gov/current/title-22/section-62.32' },
  },
  {
    id: 'ssn', phase: 'arrival', anchor: 'start', offset: 3, official: false, verified: true,
    title: 'Подать заявку на Social Security number',
    detail: 'Начните онлайн, затем лично в офисе SSA в течение 45 дней. Нужны: паспорт, DS-2019, I-94 и письмо спонсора о праве работать. Карта приходит по почте примерно через 14 дней. Работать можно и до получения SSN, работодатель использует письмо SSA.',
    source: { label: 'SSA: международные студенты и SSN', url: 'https://www.ssa.gov/pubs/EN-05-10181.pdf' },
  },
  {
    id: 'bank', phase: 'arrival', anchor: 'start', offset: 7, official: false, verified: false,
    title: 'Открыть банковский счёт',
    detail: 'Спросите работодателя, как он платит: чеком или на карту. Не передавайте данные карты и пароли посторонним.',
  },
  {
    id: 'paystubs', phase: 'during', anchor: 'start', offset: 14, official: false, verified: false,
    title: 'Сохранять расчётные листки',
    detail: 'Они нужны для проверки зарплаты и для налоговой декларации. Сверяйте часы и ставку с тем, что показывает вкладка «Деньги».',
  },
  {
    id: 'fica', phase: 'during', anchor: 'start', offset: 21, official: true, verified: true,
    title: 'Проверить удержания Social Security и Medicare',
    detail: 'IRS: нерезиденты-студенты по визе J-1 освобождены от этих налогов на заработок в США. Если их удерживают, спросите в бухгалтерии работодателя.',
    source: { label: 'IRS: налоги Social Security для иностранных студентов', url: 'https://www.irs.gov/individuals/international-taxpayers/foreign-student-liability-for-social-security-and-medicare-taxes' },
  },
  {
    id: 'leave', phase: 'after', anchor: 'end', offset: 30, official: true, verified: true,
    title: 'Покинуть США или завершить путешествие',
    detail: 'После окончания программы даётся до 30 дней. Программа Summer Work Travel длится не больше четырёх месяцев, продление не разрешено.',
    source: { label: '22 CFR 62.32', url: 'https://www.ecfr.gov/current/title-22/section-62.32' },
  },
  {
    id: 'form8843', phase: 'after', anchor: 'end', offset: 30, official: false, verified: true,
    title: 'Подготовить налоговые формы',
    detail: 'Если был доход в США, подаётся форма 1040-NR до 15 апреля следующего года. Если дохода не было и нужна только форма 8843, срок 15 июня. Для декларации нужны расчётные листки и форма W-2 от работодателя.',
    source: { label: 'IRS: налогообложение нерезидентов', url: 'https://www.irs.gov/individuals/international-taxpayers/taxation-of-nonresident-aliens' },
  },
];

export interface Faq {
  q: string;
  a: string;
  source?: { label: string; url: string };
  verified: boolean;
}

export const FAQ: Faq[] = [
  {
    q: 'Сколько стоит сбор SEVIS?', verified: true,
    a: 'Для программы Summer Work Travel сбор I-901 составляет $35.',
    source: { label: 'ICE', url: 'https://www.ice.gov/sevis/i901/faq' },
  },
  {
    q: 'Нужно ли платить визовый сбор $185?', verified: true,
    a: 'Базовый сбор для виз без петиции $185. Для участников J, которые едут по официальным программам, спонсируемым правительством США, сбор не берут. Частные спонсоры к ним обычно не относятся, но это нужно уточнить у спонсора.',
    source: { label: 'Госдепартамент: сборы', url: 'https://travel.state.gov/content/travel/en/us-visas/visa-information-resources/fees/fees-visa-services.html' },
  },
  {
    q: 'Сколько длится программа?', verified: true,
    a: 'Не больше четырёх месяцев в период длинных каникул, продлить нельзя. После конца программы даётся до 30 дней.',
    source: { label: '22 CFR 62.32', url: 'https://www.ecfr.gov/current/title-22/section-62.32' },
  },
  {
    q: 'Можно ли начать работать, пока спонсор не проверил работодателя?', verified: true,
    a: 'Нет. Приступать к первой, заменяющей или дополнительной работе можно только после того, как спонсор проверил условия и работодателя.',
    source: { label: '22 CFR 62.32', url: 'https://www.ecfr.gov/current/title-22/section-62.32' },
  },
  {
    q: 'Может ли спонсор или агент брать деньги с работодателя за моё место?', verified: true,
    a: 'Нет. Спонсоры и те, кто действует от их имени, не вправе платить работодателям за то, чтобы те взяли участников. Если вам предлагают заплатить за конкретный оффер, это тревожный знак.',
    source: { label: '22 CFR 62.32', url: 'https://www.ecfr.gov/current/title-22/section-62.32' },
  },
  {
    q: 'Какие работы запрещены?', verified: true,
    a: 'Среди запрещённых позиций: работа только с комиссии без гарантированного минимума, участие в азартных играх и ставках. Полный список в тексте правила.',
    source: { label: '22 CFR 62.32', url: 'https://www.ecfr.gov/current/title-22/section-62.32' },
  },
  {
    q: 'Что нужно для Social Security number?', verified: true,
    a: 'Паспорт с отметкой о въезде, DS-2019, форма I-94 и письмо спонсора на бланке с разрешением на работу. Начинается онлайн, оформляется лично в течение 45 дней. SSN не обязателен, чтобы начать работу.',
    source: { label: 'SSA', url: 'https://www.ssa.gov/pubs/EN-05-10181.pdf' },
  },
  {
    q: 'Удерживают ли с меня Social Security и Medicare?', verified: true,
    a: 'IRS указывает, что нерезиденты-студенты по визе J-1 от этих налогов освобождены. Подоходный налог удерживается как обычно.',
    source: { label: 'IRS', url: 'https://www.irs.gov/individuals/international-taxpayers/foreign-student-liability-for-social-security-and-medicare-taxes' },
  },
  {
    q: 'Какую налоговую форму подавать и когда?', verified: true,
    a: 'С доходом в США: форма 1040-NR до 15 апреля следующего года. Только форма 8843 (без дохода): до 15 июня. Бесплатной подачей занимаются некоторые налоговые сервисы для нерезидентов, но выбирайте проверенные.',
    source: { label: 'IRS', url: 'https://www.irs.gov/individuals/international-taxpayers/taxation-of-nonresident-aliens' },
  },
  {
    q: 'Как считаются сверхурочные?', verified: true,
    a: 'По федеральному закону после 40 часов в неделю оплата не меньше 1,5 от обычной ставки, если вы не освобождены от этого. В штате могут действовать более строгие правила.',
    source: { label: 'Министерство труда: сверхурочные', url: 'https://www.dol.gov/agencies/whd/overtime' },
  },
  {
    q: 'Сколько платят работникам с чаевыми?', verified: true,
    a: 'Федеральный минимум наличной ставки для работника с чаевыми $2,13 в час, а чаевые должны довести заработок до обычного минимума. Во многих штатах ставка выше.',
    source: { label: 'Министерство труда: Fact Sheet 15', url: 'https://www.dol.gov/agencies/whd/fact-sheets/15-tipped-employees-flsa' },
  },
  {
    q: 'Куда жаловаться, если спонсор или работодатель нарушает правила?', verified: false,
    a: 'Сначала письменно спонсору и сохраните переписку. Если не помогло, у Госдепартамента есть линия для участников программ. Актуальный телефон и почту смотрите на официальном сайте j1visa.state.gov, а не в чатах.',
    source: { label: 'j1visa.state.gov', url: 'https://j1visa.state.gov' },
  },
];

export const RED_FLAGS = [
  'Просят деньги лично за оффер или «бронь места», не через вашего спонсора.',
  'Работодатель не называет адрес и сайт или общается только в мессенджере.',
  'Обещают заработок сильно выше обычного рынка без объяснений.',
  'Оплата только с комиссии или «процента с продаж» без гарантированного минимума.',
  'Отказываются дать письменный оффер или просят начать работу до проверки спонсором.',
  'Просят оригинал паспорта или DS-2019 «на хранение».',
  'Жильё предлагают только через работодателя, цену не называют до прилёта.',
];

export const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86400000);

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function dueDate(step: Step, dates: { departure: string; start: string; end: string }): string | null {
  const base = dates[step.anchor];
  return base ? addDays(base, step.offset) : null;
}
