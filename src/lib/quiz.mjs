// Homepage quiz. Amounts that change every year are computed from the calculator modules; the rest is stated in the linked guide.
import { netWage, NET_WAGE_2026, NET_WAGE_2027 } from './net-wage-2026.mjs';
import { maternityBenefit, MATERNITY_2026, MATERNITY_2027 } from './maternity-2026.mjs';
import { PARENTAL, SZCO, socialFromBase } from './work-benefits.mjs';
import { MINIMUM_WAGE } from './year-2027.mjs';

const eur = n => new Intl.NumberFormat('sk-SK', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n) + ' €';
const net = (gross, p) => netWage({ gross }, p).net;
const max = p => maternityBenefit({ monthlyGross: 1e5 }, p).month30;
const q = (question, options, answer, why, href) => ({ question, options, answer, why, href });

export const QUIZ_LENGTH = 8;
export const QUIZ = Object.freeze([
  q('O koľko viac dostanete v roku 2027 z rovnakej hrubej mzdy 1 500 €?', [`${eur(net(1500, NET_WAGE_2027) - net(1500, NET_WAGE_2026))} mesačne`, `${eur(NET_WAGE_2027.monthlyAllowance - NET_WAGE_2026.monthlyAllowance)} mesačne`, '37,00 € mesačne'], 0, 'Rastie len nezdaniteľná časť, a to o 19,41 €. V čistom z toho cítite 19 %.', '/kalkulacky/cista-mzda/'),
  q('Koľko dostane na účet človek s minimálnou mzdou v roku 2027?', [eur(MINIMUM_WAGE[2027]), eur(net(MINIMUM_WAGE[2027], NET_WAGE_2027)), eur(net(MINIMUM_WAGE[2026], NET_WAGE_2026))], 1, 'Hrubá minimálna mzda je 972 €. Suma 728,90 € platila v roku 2026.', '/kalkulacky/cista-mzda/'),
  q('Aká je hrubá minimálna mzda v roku 2027?', ['915 €', '972 €', '1 050 €'], 1, 'Oproti roku 2026 stúpla o 57 €.', '/cisla-2027/'),
  q('Koľko stojí nový občiansky po strate?', ['7 €', '14 €', '25 €'], 2, 'Nad 60 rokov a s preukazom ŤZP je zadarmo.', '/navody/strata-obcianskeho-preukazu/'),
  q('Koľko dní máte po nahlásení straty na žiadosť o nový občiansky?', ['7 dní', '30 dní', '90 dní'], 1, 'Potom hrozí pokuta do 33 €.', '/navody/strata-obcianskeho-preukazu/'),
  q('Dokedy treba požiadať zamestnávateľa o ročné zúčtovanie za rok 2026?', ['31. januára', '15. februára', '31. marca'], 1, 'Kto termín zmešká, podá si do 31. marca priznanie sám.', '/navody/rocne-zuctovanie-dane/'),
  q('Aké je najvyššie materské za 30 dní v roku 2027?', ['1 757,60 €', eur(max(MATERNITY_2026)), eur(max(MATERNITY_2027))], 2, 'Suma 2 254,70 € platila v roku 2026.', '/kalkulacky/materska/'),
  q('Koľko je v roku 2027 rodičovský príspevok po materskom?', [eur(PARENTAL[2027].lower), eur(PARENTAL[2026].higher), eur(PARENTAL[2027].higher)], 2, 'Kto materské nepoberal, dostane 379,00 €.', '/kalkulacky/rodicovsky-prispevok/'),
  q('Do akej sumy je v jednej banke chránený váš vklad?', ['50 000 €', '100 000 €', '250 000 €'], 1, 'Platí spolu za všetky vaše účty v tej istej banke.', '/navody/bezpecne-sporenie/'),
  q('Koľko percent príjmu domácnosti môžu najviac tvoriť splátky úverov?', ['40 %', '60 %', '80 %'], 1, 'Do limitu sa počítajú splátky všetkých dlhov.', '/navody/hypoteka-prva-ziadost/'),
  q('Dokedy si môžete podať prihlášku do inej zdravotnej poisťovne?', ['30. júna', '30. septembra', '31. decembra'], 1, 'Zmena potom platí od 1. januára.', '/navody/zmena-zdravotnej-poistovne/'),
  q('Koľko stojí cestovný pas pre dospelého do 30 dní?', ['33 €', '50 €', '100 €'], 1, 'Do 10 pracovných dní je to 100 €, do 2 pracovných dní 150 €.', '/navody/vymena-cestovneho-pasu/'),
  q('Aká pokuta hrozí, ak neskoro nahlásite stratu pasu?', ['Až 33 €', 'Až 165 €', 'Až 331 €'], 2, 'Nový pas po prvej strate navyše stojí dvojnásobok.', '/navody/strata-cestovneho-pasu/'),
  q('Koľko stojí ročná diaľničná známka?', ['60 €', '90 €', '120 €'], 1, 'Platí 365 dní odo dňa, ktorý si zvolíte.', '/navody/dialnicna-znamka/'),
  q('Koľko stojí jednodňová diaľničná známka?', ['5,40 €', '8,10 €', '10,80 €'], 1, 'Platí len vo zvolený deň do polnoci.', '/navody/dialnicna-znamka/'),
  q('Do koľkých dní treba po predaji auta oznámiť zmenu držiteľa?', ['Do 15 dní', 'Do 30 dní', 'Do 60 dní'], 1, 'Oznamuje ju predávajúci, na inšpektoráte alebo elektronicky.', '/navody/prepis-auta/'),
  q('Aká je pokuta za zmeškanú STK?', ['50 €', '165 €', '331 €'], 1, 'Ak ju zaplatíte do 15 dní, stačí tretina, teda 55 €.', '/navody/stk-priprava/'),
  q('Kedy musí mať osobné auto zimné pneumatiky?', ['Od 15. novembra do 31. marca', 'Keď je na ceste sneh, ľad alebo námraza', 'Vždy, keď je pod 7 °C'], 1, 'Pevné dátumy platia len pre autobusy a nákladné autá.', '/navody/zimne-pneumatiky/'),
  q('Koľko stojí elektronický návrh na vklad do katastra?', ['50 €', '100 €', '150 €'], 0, 'Na papieri je to 100 €.', '/navody/kupa-bytu/'),
  q('Koľko zaplatíte za založenie voľnej živnosti online?', ['Nič', '7 €', '11 €'], 0, 'Na papieri je to 7 €, za remeselnú online 11 €.', '/navody/zacatie-podnikania/'),
  q('Aké sú najnižšie mesačné sociálne odvody živnostníka v roku 2027?', [eur(socialFromBase(SZCO[2026].minBase)), eur(socialFromBase(SZCO[2027].minBase)), '410,50 €'], 1, 'Pri nízkych príjmoch stačí mikroodvod 139,61 €.', '/kalkulacky/odvody-szco/'),
  q('Koľko týždňov trvá materské pre matku jedného dieťaťa?', ['28 týždňov', '34 týždňov', '43 týždňov'], 1, 'Osamelá matka má 37 týždňov, pri dvojčatách je to 43.', '/navody/materska-davka/'),
  q('Koľko dní môžete odstúpiť od spotrebného úveru bez udania dôvodu?', ['7 dní', '14 dní', '30 dní'], 1, 'Lehota sa počíta v kalendárnych dňoch od podpisu.', '/navody/spotrebny-uver/'),
  q('Aký vysoký je štátny príspevok na pohreb?', ['79,67 €', '200 €', '500 €'], 1, 'Požiadate oň na úrade práce do roka od pohrebu.', '/navody/vybavenie-po-umrti/')
]);

/** Random selection without repetition; rnd is injectable for tests. */
export function pickQuiz(count = QUIZ_LENGTH, rnd = Math.random) {
  const pool = [...QUIZ];
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return pool.slice(0, count);
}
