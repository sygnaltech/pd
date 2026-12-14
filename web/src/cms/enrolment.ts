/**
 * /enrol/start: the enrolment form, or a message in its place.
 *
 * THIS IS A DELIBERATE DEPARTURE FROM THE LIVE SITE.
 *
 * The page ends in an embedded enrolment form, hosted by a third party. The
 * practice needs to be able to take enrolment offline — while it changes
 * systems, say — without the page being edited or removed.
 *
 * So the form follows a switch in Sanity: the Site settings document's
 * "Online enrolment open?" (`siteSettings.enrolmentOpen`, see NATIVE in
 * schema/model.mjs).
 *
 *   open     the page is the ported fragment, untouched
 *   closed   the form's embed is removed and a message takes its place
 *
 * ── OPEN IS THE DEFAULT, THREE WAYS ───────────────────────────────────────
 *
 * No Site settings document, a document that has never set the switch, and
 * the switch on: all three leave the form in. Only an explicit OFF closes it,
 * so a dataset that knows nothing of this setting builds the page it always
 * did.
 *
 * TWO SETTINGS DOCUMENTS FAIL THE BUILD. Nothing could say which is in force,
 * and picking one would let the form be open on the site while an editor
 * looks at a document that says closed.
 *
 * ── CLOSED REMOVES THE FORM, IT DOES NOT HIDE IT ──────────────────────────
 *
 * The iframe and both of its scripts are taken out of the page. A hidden form
 * is still a form: it loads, it can be reached, and it can be submitted.
 * Enrolments must not arrive while the practice cannot process them.
 *
 * The `#form` anchor is kept, because the page's "Let's begin" button scrolls
 * to it. It now arrives at the message.
 *
 * ── CLOSED ALSO REMOVES THE PAGE'S OWN NOTICE ─────────────────────────────
 *
 * A second after it loads, the page opens a modal telling a new patient what
 * enrolling involves: a mandatory first consultation and its fee, with a
 * "Continue" button into the form. With no form to continue to it is wrong,
 * and it sat on top of the closed message. It is taken out with the form.
 *
 * The eligibility modal, opened from a link in the page's copy, is left: it
 * is reference material a visitor asks for, not a step in enrolling.
 *
 * ── THE MESSAGE ───────────────────────────────────────────────────────────
 *
 * The setting's own rich text, where it has any; a plain line otherwise, so
 * switching enrolment off never leaves a blank where the form was.
 *
 * ── THIS IS A BUILD-TIME SWITCH ───────────────────────────────────────────
 *
 * The page is static. Changing the setting does nothing on the site until the
 * next build and deploy.
 *
 * The pattern throws when it stops matching, because a re-extract that
 * reworded the embed would otherwise leave the form in with enrolment closed
 * and nothing failing.
 */
import { ENROL_FORM_URL } from '../../../migration-scripts/redirects.config.mjs';
import { rich, type Doc, type Store } from '../lib/cms';
import { Tpl } from '../lib/tpl';

const FORM =
  /(<div id="form">)<div class="w-embed w-iframe w-script"><iframe\b[\s\S]*?<\/iframe>[\s\S]*?<\/script><\/div>(<\/div>)(?=<div class="section-clinics">)/;

/** The page's "before you enrol" notice, shown by the Webflow modal library on a timer. */
const NOTICE_MODAL = '[wfu-modal="notice"][wfu-modal-trigger-timer]';

const DEFAULT_MESSAGE = '<p>Online enrolment is currently unavailable.</p>';

const STYLE =
  `<style>` +
  `.enrol-closed{padding:60px 20px;background-color:var(--light-background)}` +
  `.enrol-closed_card{max-width:720px;margin:0 auto;padding:40px;border-radius:20px;` +
  `background-color:var(--white);color:var(--heading-black);text-align:center;box-shadow:1px 0 18px #0000001a}` +
  `.enrol-closed_card>:first-child{margin-top:0}` +
  `.enrol-closed_card>:last-child{margin-bottom:0}` +
  `@media screen and (max-width:767px){.enrol-closed{padding:40px 16px}.enrol-closed_card{padding:28px 20px}}` +
  `</style>`;

/**
 * ── /enrol: "ENROL TODAY!" GOES STRAIGHT TO THE ENROLMENT FORM ────────────
 *
 * ALSO A DELIBERATE DEPARTURE FROM THE LIVE SITE. Both of the page's "ENROL
 * TODAY!" buttons pointed at /enrol/start. They now open the practice's
 * hosted enrolment form itself, in a new tab.
 *
 * THESE BUTTONS DO NOT FOLLOW THE SWITCH ABOVE. They leave the site, so
 * closing enrolment in Sanity changes /enrol/start and nothing here.
 *
 * /enrol/start ITSELF NOW REDIRECTS TO THE SAME FORM (redirects.config.mjs,
 * which also holds the URL). While that entry stands the page is not built,
 * `enrolmentBody` below is not called, and the switch does nothing at all.
 * Remove the redirect and both come back as they were.
 *
 * Rewritten here rather than in `main.enrol.html` so the fragment stays the
 * verbatim Webflow body and a re-extract cannot put the old link back. It
 * throws unless it finds exactly the two buttons, for the same reason.
 */
const ENROL_FORM_HREF = (ENROL_FORM_URL as string).replaceAll('&', '&amp;');

const ENROL_BUTTON = /<a href="\/enrol\/start"( class="button-large is-enrol w-button">ENROL TODAY!<\/a>)/g;
const ENROL_BUTTONS = 2;

/** The /enrol body, with its "ENROL TODAY!" buttons opening the hosted form in a new tab. */
export function enrolButtons(main: string): string {
  const found = main.match(ENROL_BUTTON)?.length ?? 0;
  if (found !== ENROL_BUTTONS) {
    throw new Error(
      `main.enrol.html: expected ${ENROL_BUTTONS} "ENROL TODAY!" buttons linking to /enrol/start, found ${found}`,
    );
  }
  return main.replace(
    ENROL_BUTTON,
    (_m, rest: string) => `<a href="${ENROL_FORM_HREF}" target="_blank" rel="noopener"${rest}`,
  );
}

/**
 * ── /casual: THE SAME BUTTON, AND NO EMBEDDED FORM ────────────────────────
 *
 * ALSO A DELIBERATE DEPARTURE FROM THE LIVE SITE. Casual registration moved
 * to the same hosted form as enrolment, so the page changes in two places:
 *
 *   the button   the "ENROL TODAY!" button /enrol carries, same markup and
 *                same address, placed directly under the intro copy
 *   the form     the whole `#form` section below the intro, which held the
 *                old embedded form, is removed: the iframe, both of its
 *                scripts and the section's wrapper
 *
 * The form is REMOVED, NOT HIDDEN, for the reason given at the top of this
 * file: a hidden form still loads and can still be submitted.
 *
 * To bring the embedded form back, stop calling `casualBody` for the page in
 * [...slug].astro. The fragment still holds it.
 *
 * Like the /enrol buttons, this one does not follow the Sanity switch.
 *
 * Both patterns throw when they stop matching, so a re-extract cannot ship
 * the page without its button or with the old form back in.
 */
const CASUAL_INTRO_END =
  /(<div class="about-intro-content"><div class="rtb-white w-richtext">(?:(?!<div\b)[\s\S])*?<\/div>)(?=<\/div><\/div><\/div><\/article>)/;

const CASUAL_FORM =
  /<div id="form"><div class="w-embed w-iframe w-script"><iframe\b[\s\S]*?<\/iframe>[\s\S]*?<\/script><\/div><\/div>(?=<div class="section-clinics">)/;

const CASUAL_BUTTON =
  `<a href="${ENROL_FORM_HREF}" target="_blank" rel="noopener" ` +
  `class="button-large is-enrol w-button">ENROL TODAY!</a>`;

/** The /casual body: the hosted-form button under the intro copy, and no embedded form. */
export function casualBody(main: string): string {
  if (!CASUAL_INTRO_END.test(main)) {
    throw new Error('main.casual.html: the intro copy the button goes under was not found');
  }
  if (!CASUAL_FORM.test(main)) {
    throw new Error('main.casual.html: the embedded form section was not found');
  }
  return main
    .replace(CASUAL_INTRO_END, (_m, intro: string) => intro + CASUAL_BUTTON)
    .replace(CASUAL_FORM, '');
}

/** The one Site settings document, if there is one. */
export function siteSettings(cms: Store): Doc | undefined {
  const all = cms.of('siteSettings');
  if (all.length > 1) {
    throw new Error(
      `Site settings: there are ${all.length} documents (${all.map((d) => `"${d.name}"`).join(', ')}) ` +
        `and there must be one. Delete the others in the Studio.`,
    );
  }
  return all[0];
}

/** Open unless a Site settings document says otherwise. */
export const enrolmentOpen = (cms: Store): boolean => siteSettings(cms)?.enrolmentOpen !== false;

/** The /enrol/start body: untouched while enrolment is open, the message when not. */
export function enrolmentBody(main: string, cms: Store): string {
  if (!FORM.test(main)) {
    throw new Error('main.enrol__start.html: the enrolment form embed was not found');
  }
  if (enrolmentOpen(cms)) return main;

  const message = rich(siteSettings(cms)?.enrolmentClosedMessage).trim() || DEFAULT_MESSAGE;
  const closed = main.replace(
    FORM,
    (_m, open: string, close: string) =>
      `${open}<div class="enrol-closed"><div class="enrol-closed_card w-richtext">${message}</div></div>` +
      `${STYLE}${close}`,
  );

  // The page's own notice, which opens a second after it loads. `one` throws
  // if it is not there, or if there is more than one.
  const t = new Tpl('enrol__start', closed);
  t.one(NOTICE_MODAL).remove();
  return t.toString();
}
