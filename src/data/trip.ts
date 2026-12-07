// Содержимое плана поездки. Координаты и дороги лежат в route.generated.json.

export type StopKind = 'airport' | 'city' | 'park' | 'nature' | 'landmark' | 'beach';
export type ParkId = 'grand-canyon' | 'sequoia' | 'yosemite' | 'death-valley';
export type StateCode = 'NV' | 'AZ' | 'CA';

export interface Stop {
  id: string; // совпадает с ключом в route.generated.json
  name: string;
  kind: StopKind;
  state: StateCode;
  note: string;
  wiki?: string; // статья английской Википедии для фото
  park?: ParkId;
  sunset?: boolean;
}

export interface Day {
  n: number;
  title: string;
  date: string; // ISO
  stops: string[];
  planMiles?: string;
  planHours?: string;
  tasks: string[];
  tip?: string;
  warning?: string;
  night?: string;
  nightAt?: string; // остановка, у которой ставится щит ночёвки
}

const stop = (
  id: string,
  name: string,
  kind: StopKind,
  state: StateCode,
  note: string,
  extra: Partial<Stop> = {},
): Stop => ({ id, name, kind, state, note, ...extra });

const GC = { park: 'grand-canyon' as const };
const SQ = { park: 'sequoia' as const };
const YO = { park: 'yosemite' as const };
const DV = { park: 'death-valley' as const };

export const STOPS: Record<string, Stop> = Object.fromEntries(
  [
    stop('las', 'Harry Reid Airport', 'airport', 'NV', 'Получение и возврат машины.', { wiki: 'Harry Reid International Airport' }),
    stop('strip', 'Las Vegas Strip', 'city', 'NV', 'Старт и финиш поездки.', { wiki: 'Las Vegas Strip' }),
    stop('hoover', 'Hoover Dam', 'landmark', 'NV', 'Остановка для фотографий на границе Невады и Аризоны.', { wiki: 'Hoover Dam' }),
    stop('kingman', 'Kingman', 'city', 'AZ', 'Короткий перерыв и заправка на Route 66.', { wiki: 'Kingman, Arizona' }),
    stop('mather', 'Mather Point', 'park', 'AZ', 'Первый взгляд на Grand Canyon, лучшее место на закате.', { wiki: 'Mather Point', ...GC, sunset: true }),
    stop('yavapai', 'Yavapai Point', 'park', 'AZ', 'Панорама каньона и геологический музей.', { wiki: 'Yavapai Point', ...GC, sunset: true }),
    stop('tusayan', 'Tusayan', 'city', 'AZ', 'Ночёвка у входа в South Rim.', { wiki: 'Tusayan, Arizona' }),
    stop('williams', 'Williams', 'city', 'AZ', 'Городок на Route 66.', { wiki: 'Williams, Arizona' }),
    stop('seligman', 'Seligman', 'city', 'AZ', 'Классическая остановка старой Route 66.', { wiki: 'Seligman, Arizona' }),
    stop('hollywood', 'Hollywood', 'city', 'CA', 'База в Лос-Анджелесе.', { wiki: 'Hollywood, Los Angeles' }),
    stop('walkoffame', 'Hollywood Walk of Fame', 'landmark', 'CA', 'Звёзды на тротуарах Hollywood Boulevard.', { wiki: 'Hollywood Walk of Fame' }),
    stop('chinese', 'TCL Chinese Theatre', 'landmark', 'CA', 'Отпечатки рук и ног кинозвёзд.', { wiki: 'TCL Chinese Theatre' }),
    stop('signview', 'Hollywood Sign View', 'landmark', 'CA', 'Вид на надпись из Lake Hollywood Park.', { wiki: 'Hollywood Sign' }),
    stop('griffith', 'Griffith Observatory', 'landmark', 'CA', 'Вид на весь город, особенно на закате.', { wiki: 'Griffith Observatory', sunset: true }),
    stop('sunset', 'Sunset Boulevard', 'landmark', 'CA', 'Участок Sunset Strip.', { wiki: 'Sunset Strip' }),
    stop('smpier', 'Santa Monica Pier', 'beach', 'CA', 'Пирс и конец Route 66.', { wiki: 'Santa Monica Pier', sunset: true }),
    stop('smbeach', 'Santa Monica Beach', 'beach', 'CA', 'Пляж Тихого океана.', { wiki: 'Santa Monica State Beach' }),
    stop('venice', 'Venice Beach', 'beach', 'CA', 'Набережная и уличные артисты.', { wiki: 'Venice Beach', sunset: true }),
    stop('muscle', 'Muscle Beach', 'beach', 'CA', 'Уличный спортзал у океана.', { wiki: 'Muscle Beach' }),
    stop('beverly', 'Beverly Hills', 'city', 'CA', 'Прогулка по Beverly Hills.', { wiki: 'Beverly Hills, California' }),
    stop('rodeo', 'Rodeo Drive', 'landmark', 'CA', 'Витрины дорогих магазинов.', { wiki: 'Rodeo Drive' }),
    stop('grove', 'The Grove', 'landmark', 'CA', 'Торговый квартал и Farmers Market.', { wiki: 'The Grove at Farmers Market' }),
    stop('dtla', 'Downtown LA', 'city', 'CA', 'Grand Central Market и исторический центр.', { wiki: 'Downtown Los Angeles' }),
    stop('bakersfield', 'Bakersfield', 'city', 'CA', 'Продукты и вода перед горами.', { wiki: 'Bakersfield, California' }),
    stop('threerivers', 'Three Rivers', 'city', 'CA', 'База перед Sequoia.', { wiki: 'Three Rivers, California' }),
    stop('tunnellog', 'Tunnel Log', 'park', 'CA', 'Проезд сквозь упавшую секвойю.', { wiki: 'Tunnel Log', ...SQ }),
    stop('moro', 'Moro Rock', 'park', 'CA', 'Лестница на гранитный купол. Только если открыто.', { wiki: 'Moro Rock', ...SQ, sunset: true }),
    stop('giantforest', 'Giant Forest', 'park', 'CA', 'Роща гигантских секвой.', { wiki: 'Giant Forest', ...SQ }),
    stop('sherman', 'General Sherman Tree', 'park', 'CA', 'Самое большое дерево мира по объёму. Рядом Congress Trail.', { wiki: 'General Sherman (tree)', ...SQ }),
    stop('fresno', 'Fresno', 'city', 'CA', 'Транзит и припасы.', { wiki: 'Fresno, California' }),
    stop('oakhurst', 'Oakhurst', 'city', 'CA', 'Южные ворота Yosemite.', { wiki: 'Oakhurst, California' }),
    stop('tunnelview', 'Tunnel View', 'park', 'CA', 'Главная открытка Yosemite Valley.', { wiki: 'Tunnel View', ...YO, sunset: true }),
    stop('valley', 'Yosemite Valley', 'park', 'CA', 'Вечерняя прогулка по долине.', { wiki: 'Yosemite Valley', ...YO }),
    stop('elportal', 'El Portal', 'city', 'CA', 'Ночёвка у западного въезда.', { wiki: 'El Portal, California' }),
    stop('bridalveil', 'Bridalveil Fall', 'park', 'CA', 'Короткая тропа к водопаду.', { wiki: 'Bridalveil Fall', ...YO }),
    stop('elcapitan', 'El Capitan', 'park', 'CA', 'Вид на скалу с луга.', { wiki: 'El Capitan', ...YO }),
    stop('yfalls', 'Yosemite Falls', 'park', 'CA', 'В сентябре водопад часто пересыхает.', { wiki: 'Yosemite Falls', ...YO }),
    stop('mirror', 'Mirror Lake', 'park', 'CA', 'Пешком от долины. К осени озеро мелеет.', { wiki: 'Mirror Lake (California)', ...YO }),
    stop('glacier', 'Glacier Point', 'park', 'CA', 'Панорама Half Dome, если дорога открыта.', { wiki: 'Glacier Point', ...YO, sunset: true }),
    stop('tenaya', 'Tenaya Lake', 'nature', 'CA', 'Горное озеро на Tioga Road.', { wiki: 'Tenaya Lake', ...YO }),
    stop('leevining', 'Lee Vining', 'city', 'CA', 'Спуск с Tioga Pass к Mono Lake.', { wiki: 'Lee Vining, California' }),
    stop('bishop', 'Bishop', 'city', 'CA', 'Отдых и заправка.', { wiki: 'Bishop, California' }),
    stop('lonepine', 'Lone Pine', 'city', 'CA', 'Ночёвка под Mount Whitney.', { wiki: 'Lone Pine, California' }),
    stop('furnace', 'Furnace Creek', 'park', 'CA', 'Визит-центр: проверить предупреждения о жаре.', { wiki: 'Furnace Creek, California', ...DV }),
    stop('badwater', 'Badwater Basin', 'park', 'CA', 'Самая низкая точка Северной Америки.', { wiki: 'Badwater Basin', ...DV }),
    stop('artist', "Artist's Palette", 'park', 'CA', 'Разноцветные склоны. Дорога односторонняя, на обратном пути от Badwater.', { wiki: "Artist's Palette", ...DV }),
    stop('zabriskie', 'Zabriskie Point', 'park', 'CA', 'Рельеф бэдлендов, лучший свет утром и вечером.', { wiki: 'Zabriskie Point', ...DV, sunset: true }),
    stop('pahrump', 'Pahrump', 'city', 'NV', 'Заправка перед Лас-Вегасом.', { wiki: 'Pahrump, Nevada' }),
    stop('mariposa', 'Mariposa', 'city', 'CA', 'Объезд при закрытом Tioga Pass.', { wiki: 'Mariposa, California' }),
    stop('tehachapi', 'Tehachapi', 'city', 'CA', 'Перевал на объезде.', { wiki: 'Tehachapi, California' }),
    stop('mojave', 'Mojave', 'city', 'CA', 'Поворот на US-395.', { wiki: 'Mojave, California' }),
    stop('bellagio', 'Bellagio Fountains', 'landmark', 'NV', 'Шоу фонтанов вечером.', { wiki: 'Fountains of Bellagio' }),
    stop('sphere', 'The Sphere', 'landmark', 'NV', 'Посмотреть снаружи.', { wiki: 'Sphere (venue)' }),
    stop('fremont', 'Fremont Street', 'landmark', 'NV', 'Старый центр Лас-Вегаса.', { wiki: 'Fremont Street Experience' }),
  ].map((s) => [s.id, s]),
);

export const DAYS: Day[] = [
  {
    n: 1, date: '2027-09-02', title: 'Прилёт в Лас-Вегас', stops: ['las', 'strip'],
    tasks: ['Перелёт Washington → Las Vegas', 'Получить машину и сфотографировать повреждения', 'Продукты в Walmart', 'Заселение', 'Вечер на Strip'],
    tip: 'Никаких длинных поездок после перелёта: нужно выспаться.', night: 'Las Vegas', nightAt: 'strip',
  },
  {
    n: 2, date: '2027-09-03', title: 'К Grand Canyon', stops: ['strip', 'hoover', 'kingman', 'mather', 'yavapai', 'tusayan'],
    planMiles: '280–300', planHours: '4,5–5', tasks: ['Утренний выезд', 'Фото на Hoover Dam', 'Перерыв в Kingman', 'Закат над каньоном'],
    night: 'Tusayan или Williams', nightAt: 'tusayan',
  },
  {
    n: 3, date: '2027-09-04', title: 'Дорога в Лос-Анджелес', stops: ['tusayan', 'williams', 'seligman', 'kingman', 'hollywood'],
    planMiles: '450–480', planHours: '7–8', tasks: ['Ранний завтрак', 'Route 66 в Seligman', 'Остановки на отдых и заправку', 'Вечером быть в LA'],
    warning: 'Самый тяжёлый день: по дорогам это около 9 часов чистого времени без остановок. Водитель один.', night: 'Los Angeles', nightAt: 'hollywood',
  },
  {
    n: 4, date: '2027-09-05', title: 'Hollywood', stops: ['hollywood', 'walkoffame', 'chinese', 'signview', 'griffith', 'sunset'],
    tasks: ['Walk of Fame и TCL Chinese Theatre', 'Смотровые на Hollywood Sign', 'Griffith Observatory', 'Ужин в Hollywood или Koreatown'],
    night: 'Los Angeles', nightAt: 'hollywood',
  },
  {
    n: 5, date: '2027-09-06', title: 'Тихий океан', stops: ['hollywood', 'smpier', 'smbeach', 'venice', 'muscle'],
    tasks: ['Santa Monica Pier и пляж', 'Venice Beach и Muscle Beach', 'Закат на побережье'],
    tip: 'Свободный день без больших переездов.', night: 'Los Angeles', nightAt: 'hollywood',
  },
  {
    n: 6, date: '2027-09-07', title: 'Beverly Hills и центр', stops: ['hollywood', 'beverly', 'rodeo', 'grove', 'dtla'],
    tasks: ['Rodeo Drive', 'The Grove', 'Downtown LA', 'По желанию Universal Studios'],
    tip: 'Universal Studios только как опция: билеты сильно увеличат бюджет.', night: 'Los Angeles', nightAt: 'hollywood',
  },
  {
    n: 7, date: '2027-09-08', title: 'К секвойям', stops: ['hollywood', 'bakersfield', 'threerivers'],
    planMiles: '220–230', planHours: '4–5', tasks: ['Выезд из LA', 'Продукты и вода в Bakersfield', 'Заселение и отдых'], night: 'Three Rivers', nightAt: 'threerivers',
  },
  {
    n: 8, date: '2027-09-09', title: 'Sequoia National Park', stops: ['threerivers', 'tunnellog', 'moro', 'giantforest', 'sherman'],
    tasks: ['General Sherman и Congress Trail', 'Giant Forest', 'Tunnel Log', 'Moro Rock, если доступен'],
    tip: 'Выделите почти весь день и не торопитесь.', warning: 'Generals Highway узкая и извилистая, есть ограничения для машин длиннее 22 футов.', night: 'Three Rivers', nightAt: 'threerivers',
  },
  {
    n: 9, date: '2027-09-10', title: 'Прибытие в Yosemite', stops: ['threerivers', 'fresno', 'oakhurst', 'tunnelview', 'valley', 'elportal'],
    planMiles: '190–230', planHours: '4–5', tasks: ['Дорога через Fresno', 'Tunnel View', 'Вечер в Yosemite Valley'], night: 'El Portal или Oakhurst', nightAt: 'elportal',
  },
  {
    n: 10, date: '2027-09-11', title: 'День в Yosemite', stops: ['elportal', 'bridalveil', 'elcapitan', 'yfalls', 'mirror', 'glacier'],
    tasks: ['Bridalveil Fall и El Capitan', 'Yosemite Falls и Mirror Lake', 'Glacier Point, если дорога открыта'],
    tip: 'Несколько коротких прогулок вместо одного длинного похода.', night: 'El Portal или Oakhurst', nightAt: 'elportal',
  },
  {
    n: 11, date: '2027-09-12', title: 'Через Tioga Pass', stops: ['elportal', 'tenaya', 'leevining', 'bishop', 'lonepine'],
    planMiles: '170–200', planHours: '4–5', tasks: ['Tioga Road', 'Tenaya Lake', 'Смотровые Sierra Nevada', 'Отдых в Lone Pine'],
    warning: 'Участок зависит от того, открыт ли Tioga Pass.', night: 'Lone Pine', nightAt: 'lonepine',
  },
  {
    n: 12, date: '2027-09-13', title: 'Death Valley', stops: ['lonepine', 'furnace', 'badwater', 'artist', 'zabriskie', 'pahrump', 'strip'],
    planMiles: '200–230', planHours: '4–5', tasks: ['Ранний выезд', 'Badwater Basin', "Artist's Palette", 'Zabriskie Point', 'Вечером в Лас-Вегасе'],
    warning: 'В сентябре бывает опасно жарко. Проверьте предупреждения NPS, берите много воды. При экстремальной жаре пропустите парк.', night: 'Las Vegas', nightAt: 'strip',
  },
  {
    n: 13, date: '2027-09-14', title: 'Лас-Вегас', stops: ['strip', 'bellagio', 'sphere', 'fremont'],
    tasks: ['Фонтаны Bellagio', 'The Sphere снаружи', 'Fremont Street', 'Последний общий ужин'], tip: 'Если хотите шоу, отложите на него отдельную сумму.', night: 'Las Vegas', nightAt: 'strip',
  },
  {
    n: 14, date: '2027-09-15', title: 'Домой', stops: ['strip', 'las'],
    tasks: ['Завтрак', 'Заправить бак', 'Проверить салон и багажник', 'Вернуть машину в LAS', 'Перелёт в Washington'],
    tip: 'Никаких других поездок в этот день.',
  },
];

// Замены на случай закрытого перевала или жары.
export const ALTERNATIVES = {
  d11: {
    flag: 'tiogaClosed' as const,
    label: 'Tioga Pass закрыт',
    title: 'Объезд через Bakersfield',
    task: 'Длинный объезд: выехать как можно раньше и делать перерывы',
    warning: 'Объезд намного длиннее обычной дороги, а водитель один. Подумайте о дополнительной ночёвке по пути.',
    stops: ['elportal', 'mariposa', 'fresno', 'bakersfield', 'tehachapi', 'mojave', 'lonepine'],
  },
  d12: {
    flag: 'skipDeathValley' as const,
    label: 'Death Valley без остановок',
    title: 'Прямо в Лас-Вегас',
    stops: ['lonepine', 'pahrump', 'strip'],
    task: 'Ехать напрямую, без прогулок и остановок в парке',
    warning: 'Эта дорога всё равно пересекает Death Valley (CA-190). Проверьте предупреждения NPS и состояние дороги, берите воду и полный бак.',
  },
};

export const PARKS: { id: ParkId; name: string; state: StateCode }[] = [
  { id: 'grand-canyon', name: 'Grand Canyon', state: 'AZ' },
  { id: 'sequoia', name: 'Sequoia', state: 'CA' },
  { id: 'yosemite', name: 'Yosemite', state: 'CA' },
  { id: 'death-valley', name: 'Death Valley', state: 'CA' },
];

export const STATE_NAMES: Record<StateCode, string> = { NV: 'Nevada', AZ: 'Arizona', CA: 'California' };

export const TRIP = { people: 4, nights: 13, planMiles: 2400, budgetPerPerson: 1500, mpg: 25, gasPrice: 4.17 };

export const BUDGET: { id: string; label: string; plan: number }[] = [
  { id: 'flights', label: 'Перелёт туда и обратно', plan: 250 },
  { id: 'car', label: 'Аренда машины', plan: 300 },
  { id: 'gas', label: 'Бензин', plan: 100 },
  { id: 'lodging', label: 'Жильё', plan: 375 },
  { id: 'food', label: 'Питание', plan: 250 },
  { id: 'parks', label: 'Национальные парки', plan: 62.5 },
  { id: 'other', label: 'Парковки и прочее', plan: 62.5 },
  { id: 'reserve', label: 'Резерв', plan: 100 },
];

export const CHECKLIST: { id: string; text: string; when: string }[] = [
  { id: 'rental', text: 'Подтвердить, что прокат в LAS выдаст машину водителю', when: 'До покупки билетов' },
  { id: 'license', text: 'Проверить права и требования к международному удостоверению', when: 'До бронирования' },
  { id: 'dates', text: 'Выбрать даты Washington → Las Vegas', when: 'За 3–5 месяцев' },
  { id: 'car', text: 'Забронировать машину с unlimited mileage', when: 'После подтверждения условий' },
  { id: 'stay', text: 'Забронировать жильё на 13 ночей', when: 'За 3–5 месяцев' },
  { id: 'camp', text: 'Проверить бронирование кемпингов и парков', when: 'После открытия дат' },
  { id: 'pass', text: 'Купить годовой пропуск для национальных парков', when: 'Перед поездкой' },
  { id: 'tioga', text: 'Проверить Tioga Pass и дорожные условия', when: 'За 1–2 недели' },
  { id: 'offline', text: 'Скачать офлайн-карты и сохранить брони', when: 'Перед выездом' },
  { id: 'inspect', text: 'Проверить машину, страховку и аптечку', when: 'В день получения' },
];

export const PACKING = [
  'Паспорт и водительские права',
  'Международное удостоверение, если потребуется',
  'Кредитная карта для аренды',
  'Power bank и автомобильная зарядка',
  'Солнцезащитные очки',
  'Удобная обувь',
  'Многоразовые бутылки для воды',
  'Небольшая аптечка',
  'Рюкзак для парков',
  'Тёплая одежда для вечеров в горах',
];

export const NIGHTS = [
  { when: '1', where: 'Las Vegas', count: 1 },
  { when: '2', where: 'Tusayan / Williams', count: 1 },
  { when: '3–6', where: 'Los Angeles', count: 4 },
  { when: '7–8', where: 'Three Rivers', count: 2 },
  { when: '9–10', where: 'Oakhurst / El Portal', count: 2 },
  { when: '11', where: 'Lone Pine', count: 1 },
  { when: '12–13', where: 'Las Vegas', count: 2 },
];

export const LINKS = [
  { label: 'Booking.com', url: 'https://www.booking.com' },
  { label: 'Airbnb', url: 'https://www.airbnb.com' },
  { label: 'Google Hotels', url: 'https://www.google.com/travel/hotels' },
  { label: 'Recreation.gov', url: 'https://www.recreation.gov' },
  { label: 'NPS: условия в парках', url: 'https://www.nps.gov' },
  { label: 'USGS Store: пропуск в парки', url: 'https://store.usgs.gov' },
];
