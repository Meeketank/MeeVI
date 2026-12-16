/**
 * The MeeApps family, in one list. The home page footer reads this.
 * `live: false` marks an app that is not published yet: its link is shown as "Soon".
 * When an app goes live, set live to true and check the url. Nothing else needs to change.
 */
export interface MeeApp { id: string; name: string; url: string; live: boolean; blurb: string }

export const MEE_APPS: MeeApp[] = [
  { id: 'meebi', name: 'MeeBI', url: 'https://meebi.meeket.in', live: true, blurb: 'Spreadsheets and business intelligence' },
  { id: 'meeforms', name: 'MeeForms', url: 'https://meeforms.meeket.in', live: true, blurb: 'Forms, surveys and cards' },
  { id: 'meesite', name: 'MeeSite', url: 'https://meesite.meeket.in', live: true, blurb: 'Websites' },
  { id: 'meeve', name: 'MeeVE', url: 'https://meeve.meeket.in', live: false, blurb: 'Video editor and reels maker' }, // placeholder address until published
  { id: 'meepdf', name: 'MeePDF', url: 'https://meepdf.meeket.in', live: false, blurb: 'PDF tools' }, // placeholder address until published
  { id: 'meebg', name: 'MeeBG', url: 'https://meebg.meeket.in', live: false, blurb: 'Background remover' }, // placeholder address until published
];
export const THIS_APP = 'meeve';
