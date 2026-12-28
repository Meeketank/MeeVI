/**
 * The MeeApps family, in one list. The home page footer and the account menu read this.
 * `live: false` marks an app that is not published yet: its link is shown as "Soon".
 * When an app goes live, set live to true and check the url. Nothing else needs to change.
 */
export interface MeeApp { id: string; name: string; url: string; live: boolean; blurb: string }

export const MEE_APPS: MeeApp[] = [
  { id: 'meebi', name: 'MeeBI', url: 'https://meebi.meeket.in', live: true, blurb: 'Spreadsheets and business intelligence' },
  { id: 'meeforms', name: 'MeeForms', url: 'https://meeforms.meeket.in', live: true, blurb: 'Forms, surveys and cards' },
  { id: 'meesite', name: 'MeeSite', url: 'https://meesite.meeket.in', live: true, blurb: 'Websites' },
  { id: 'meecut', name: 'MeeCut', url: 'https://meecut.meeket.in', live: true, blurb: 'Video editor and reels maker' },
  { id: 'meepdf', name: 'MeePDF', url: 'https://meepdf.meeket.in', live: true, blurb: 'PDF tools' },
  { id: 'meebg', name: 'MeeBG', url: 'https://meebg.meeket.in', live: true, blurb: 'Background remover' },
  { id: 'meedwell', name: 'MeeDwell', url: 'https://meedwell.meeket.in', live: true, blurb: 'Home design studio' },
  { id: 'meepic', name: 'MeePic', url: 'https://meepic.meeket.in', live: true, blurb: 'Photo editor' },
  { id: 'meedoc', name: 'MeeDoc', url: 'https://meedoc.meeket.in', live: true, blurb: 'Documents' },
  { id: 'meeslide', name: 'MeeSlide', url: 'https://meeslide.meeket.in', live: true, blurb: 'Presentations' },
  { id: 'meedraw', name: 'MeeDraw', url: 'https://meedraw.meeket.in', live: true, blurb: 'Diagrams and 3D' },
];
export const THIS_APP = 'meecut';
