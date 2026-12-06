/**
 * /doctor/<slug> — the Doctors collection template.
 */
import { img, rich, shortDate, type Doc } from '../lib/cms';
import { Tpl } from '../lib/tpl';
import { head, template, type Bound } from './shared';

export const BASE = '/doctor';

export function renderDoctor(doc: Doc): Bound {
  const src = template('tpl-doctor');
  const path = `${BASE}/${doc.slug.current}`;
  const t = new Tpl('tpl-doctor', src.main);

  t.image(t.one('img.profile-photo'), img(doc.photo));
  t.text(t.one('h1.doctor-single-name'), doc.name);
  t.text(t.one('.doctor-member-job'), doc.department);

  t.show(t.one('.profile-languages-wrapper'), doc.languages);
  t.text(t.one('.profile-languages'), doc.languages);
  t.html(t.one('.info-text.w-richtext'), rich(doc.info));

  const [, mail] = t.all('.doctor-single-links a.contact-link-wrap', 2);
  t.attr(mail, 'href', doc.email ? `mailto:${doc.email}` : '#');

  const [specialty, degree, training] = t.all('.doctor-single-speciality-text', 3);
  t.text(specialty, doc.specialty);
  t.text(degree, doc.degree);
  t.text(training, doc.training);
  // Only the Degrees row is conditional in Webflow; its label hides with it.
  const [, degreeLabel] = t.all('.doctor-single-feature li', 3);
  t.show(degreeLabel, doc.degree);
  t.show(degree, doc.degree);

  // The "Experience" figure is computed in the browser from the registration
  // date, which the template writes into its last inline script — twice.
  const script = [...t.document.querySelectorAll('script')].find((s) =>
    (s.textContent ?? '').includes('#years'),
  );
  if (!script) throw new Error('template "tpl-doctor": the experience script is missing');
  const date = shortDate(doc.registrationDate);
  script.textContent = (script.textContent ?? '')
    .replace(/\/\/ [A-Z][a-z]{2} \d{1,2}, \d{4}/, `// ${date}`)
    .replace(/new Date\("[^"]*"\)/, `new Date("${date}")`);

  t.current(path);

  return {
    path,
    main: t.toString(),
    // The share image is the Profile Picture field, not the page's photo.
    headExtra: head(src.head, src.samplePath, path, img(doc.profilePicture)),
    title: `${doc.name} | Ponsonby Doctors`,
    description: doc.bioSummary ?? '',
  };
}
