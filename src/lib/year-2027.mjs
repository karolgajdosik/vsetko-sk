// Data for the 3D year ring on the homepage. Fixed dates must match data/tax-deadlines-2027.json (checked in tests).
export const MONTHS = Object.freeze(['Január', 'Február', 'Marec', 'Apríl', 'Máj', 'Jún', 'Júl', 'August', 'September', 'Október', 'November', 'December']);

// Minimum monthly wage: 60 % of the average wage two years earlier (MPSVR SR, checked 30. 12. 2026).
export const MINIMUM_WAGE = Object.freeze({ 2026: 915, 2027: 972 });

const t = (text, href) => ({ text, href });
export const YEAR_2027 = Object.freeze([
  { due: null, tasks: [t('Platia nové sumy: minimálna mzda, rodičovský príspevok aj odvody živnostníkov.', '/cisla-2027/'), t('Rozhodnite sa, či vám ročné zúčtovanie urobí zamestnávateľ, alebo podáte priznanie sami.', '/navody/rocne-zuctovanie-dane/'), t('Spočítajte si daňový bonus na deti za rok 2026.', '/kalkulacky/danovy-bonus/')] },
  { due: { date: '2027-02-15', label: '15. februára', text: 'Do 15. februára požiadajte zamestnávateľa o ročné zúčtovanie', href: '/navody/rocne-zuctovanie-dane/' }, tasks: [t('Potvrdenia o príjmoch od bývalých zamestnávateľov si vyžiadajte do 5. februára.', '/navody/rocne-zuctovanie-dane/'), t('Ak chcete darovať 2 % dane, vypýtajte si aj potvrdenie o jej zaplatení.', '/navody/poukazanie-2-percent-dane/')] },
  { due: { date: '2027-03-31', label: '31. marca', text: 'Do 31. marca podajte daňové priznanie za rok 2026', href: '/navody/danove-priznanie-zamestnanca/' }, tasks: [t('V rovnakej lehote zaplaťte prípadnú daň.', '/navody/danove-priznanie-zamestnanca/'), t('Dve percentá z dane poukážete priamo v priznaní.', '/navody/poukazanie-2-percent-dane/')] },
  { due: { date: '2027-04-30', label: '30. apríla', text: 'Do 30. apríla poukážte 2 % z dane', href: '/navody/poukazanie-2-percent-dane/' }, tasks: [t('Platí, ak vám zúčtovanie robil zamestnávateľ.', '/navody/poukazanie-2-percent-dane/'), t('Preplatok z ročného zúčtovania dostanete pri výplate za apríl.', '/navody/rocne-zuctovanie-dane/')] },
  { due: null, tasks: [t('Skontrolujte, kedy sa končí viazanosť energií, poistenia a telefónu.', '/moje-centrum/zmluvy/'), t('Porovnajte ponuky elektriny a plynu pri vašej ročnej spotrebe.', '/navody/zmena-dodavatela-energii/')] },
  { due: null, tasks: [t('Pred letom skontrolujte platnosť pasu a občianskeho preukazu.', '/navody/vymena-cestovneho-pasu/'), t('Pred dlhšou cestou overte diaľničnú známku a STK.', '/navody/dialnicna-znamka/')] },
  { due: null, tasks: [t('Živnostníci: Sociálna poisťovňa posudzuje poistenie podľa priznania. Skontrolujte výšku odvodov.', '/kalkulacky/odvody-szco/'), t('V polovici roka si upravte rodinný rozpočet a rezervu.', '/navody/rodinny-financny-plan/')] },
  { due: null, tasks: [t('Porovnajte zdravotné poisťovne podľa lekárov a príspevkov.', '/navody/zmena-zdravotnej-poistovne/'), t('Pred školou skontrolujte doklady detí, napríklad cestovný pas.', '/navody/cestovny-pas-pre-dieta/')] },
  { due: { date: '2027-09-30', label: '30. septembra', text: 'Do 30. septembra podajte prihlášku do inej zdravotnej poisťovne', href: '/navody/zmena-zdravotnej-poistovne/' }, tasks: [t('Zmena platí od 1. januára 2028.', '/navody/zmena-zdravotnej-poistovne/'), t('Ak sa blíži koniec fixácie hypotéky, porovnajte ponuky včas.', '/navody/fixacia-hypoteky/')] },
  { due: null, tasks: [t('Prihlášku do novej poisťovne môžete do 31. októbra písomne vziať späť.', '/navody/zmena-zdravotnej-poistovne/'), t('Pripravte auto na zimu.', '/navody/zimne-pneumatiky/')] },
  { due: null, tasks: [t('Skontrolujte zimné pneumatiky a povinnosti pri snehu a ľade.', '/navody/zimne-pneumatiky/'), t('Naplánujte si ročné výdavky na ďalší rok.', '/moje-centrum/rocne-vydavky/')] },
  { due: null, tasks: [t('Pred cestou v novom roku si overte platnosť diaľničnej známky.', '/navody/dialnicna-znamka-kupa/'), t('Zálohujte si údaje z Mojho centra.', '/moje-centrum/zaloha/')] }
]);

/** Month to open first: the nearest fixed deadline in 2027, otherwise the current month. */
export function startMonth(now = new Date()) {
  if (now.getFullYear() < 2027) return 1;
  if (now.getFullYear() > 2027) return 0;
  const pad = n => String(n).padStart(2, '0');
  const today = `2027-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const next = YEAR_2027.findIndex(m => m.due && m.due.date >= today);
  return next < 0 ? now.getMonth() : next;
}
