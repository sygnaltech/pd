/**
 * The Sanity schema, shared between the Studio and the migration scripts.
 *
 * It lives at the repo ROOT rather than inside `studio/` so that the converter
 * and the verifier describe the same documents the Studio renders. The field
 * list itself is in `./model.mjs`, as data, and this file only turns those rows
 * into Sanity type definitions — see the header there for why.
 *
 * AUTHORED AFTER READING THE CMS (2026-12-06), not inferred from rendered
 * pages. Sixteen collections, sixteen document types; only seven have a detail
 * route of their own (`path` in the model) and the other nine render inside
 * lists on other pages, which is exactly the set a manifest-driven migration
 * loses.
 *
 * LOCALE-READY, SINGLE-LOCALE-SEEDED. Every document carries `language`, and
 * phase 1 seeds `en` only. Phase 2 adds zh and ko as sibling documents with
 * their own `language` rather than as extra fields on these, so nothing here
 * has to be reshaped when the 329 locale URLs come back into scope.
 *
 * This module is bundled into the Studio. Keep it free of node: imports.
 */
import { DEFAULT_LANGUAGE, LANGUAGES, MODEL, NATIVE, NATIVE_FIELDS } from './model.mjs';

// ---------------------------------------------------------------------------
// Shared object types
// ---------------------------------------------------------------------------

const imageFields = [{ name: 'alt', title: 'Alternative text', type: 'string' }];

/**
 * An image placed inside rich text. Webflow records an alignment and an
 * optional max-width on the figure, and the ported stylesheet styles both, so
 * they are carried rather than normalised away.
 */
const figure = {
  name: 'figure',
  title: 'Image',
  type: 'object',
  fields: [
    { name: 'image', title: 'Image', type: 'image', fields: imageFields },
    { name: 'caption', title: 'Caption', type: 'string' },
    {
      name: 'align',
      title: 'Alignment',
      type: 'string',
      options: { list: ['center', 'fullwidth', 'normal', 'floatleft', 'floatright'] },
    },
    { name: 'maxWidth', title: 'Max width', type: 'string' },
  ],
};

/**
 * A Webflow rich-text embed, kept as the HTML the editor typed.
 *
 * The site uses these for two things an editor cannot express in rich text:
 * pipe tables written inside a `<markdown>` element, which the site's own
 * script renders in the browser, and layout hooks for that same script. Both
 * only work if the markup reaches the page untouched.
 */
const htmlEmbed = {
  name: 'htmlEmbed',
  title: 'HTML embed',
  type: 'object',
  fields: [{ name: 'html', title: 'HTML', type: 'text', rows: 8 }],
};

const divider = {
  name: 'divider',
  title: 'Divider',
  type: 'object',
  fields: [{ name: 'style', title: 'Style', type: 'string', hidden: true }],
};

const richText = {
  name: 'richText',
  title: 'Rich text',
  type: 'array',
  of: [
    {
      type: 'block',
      styles: [
        { title: 'Normal', value: 'normal' },
        { title: 'Heading 1', value: 'h1' },
        { title: 'Heading 2', value: 'h2' },
        { title: 'Heading 3', value: 'h3' },
        { title: 'Heading 4', value: 'h4' },
        { title: 'Heading 5', value: 'h5' },
        { title: 'Heading 6', value: 'h6' },
        { title: 'Quote', value: 'blockquote' },
      ],
      lists: [
        { title: 'Bullet', value: 'bullet' },
        { title: 'Numbered', value: 'number' },
      ],
      marks: {
        decorators: [
          { title: 'Strong', value: 'strong' },
          { title: 'Emphasis', value: 'em' },
          { title: 'Underline', value: 'underline' },
          { title: 'Strike', value: 'strike-through' },
          { title: 'Code', value: 'code' },
          { title: 'Superscript', value: 'sup' },
          { title: 'Subscript', value: 'sub' },
        ],
        annotations: [
          {
            name: 'link',
            title: 'Link',
            type: 'object',
            fields: [
              { name: 'href', title: 'URL or path', type: 'string' },
              { name: 'blank', title: 'Open in a new tab', type: 'boolean' },
            ],
          },
        ],
      },
    },
    { type: 'figure' },
    { type: 'htmlEmbed' },
    { type: 'divider' },
  ],
};

/**
 * A linked video. Only `url` is an editorial value; the rest is what Webflow's
 * embed lookup returned for that URL, kept because the page's lightbox needs
 * the player markup and dimensions and there is no lookup at build time.
 */
const videoEmbed = {
  name: 'videoEmbed',
  title: 'Video',
  type: 'object',
  fields: [
    { name: 'url', title: 'Video URL', type: 'string' },
    { name: 'html', title: 'Player markup', type: 'text', rows: 4 },
    { name: 'width', title: 'Width', type: 'number' },
    { name: 'height', title: 'Height', type: 'number' },
    { name: 'thumbnailUrl', title: 'Poster image URL', type: 'string' },
  ],
};

/** Where a document came from. Read-only: it is provenance, not content. */
const legacyRef = {
  name: 'legacyRef',
  title: 'Webflow source',
  type: 'object',
  readOnly: true,
  fields: [
    { name: 'webflowId', title: 'Webflow item ID', type: 'string' },
    { name: 'webflowSlug', title: 'Webflow slug', type: 'string' },
    { name: 'createdOn', title: 'Created in Webflow', type: 'datetime' },
    { name: 'lastPublished', title: 'Last published in Webflow', type: 'datetime' },
  ],
};

// ---------------------------------------------------------------------------
// Documents, generated from the model
// ---------------------------------------------------------------------------

/**
 * Reference options that offer only the targets sharing one field with the
 * document being edited — a service's tag picker lists the tags of that
 * service's clinic and no others.
 *
 * With the field still empty on the document, the picker offers NOTHING rather
 * than everything: an unscoped list is how a tag from the wrong clinic gets
 * picked, and the site's build refuses one.
 */
const scopedTo = (field) => ({
  disableNew: true,
  filter: ({ document }) => {
    const scope = document?.[field]?._ref;
    return scope
      ? { filter: `${field}._ref == $scope`, params: { scope } }
      : { filter: 'false' };
  },
});

function fieldFor([, name, kind, title, extra = {}]) {
  const base = { name, title };
  switch (kind) {
    case 'string':
    case 'link':
    case 'color':
      return { ...base, type: 'string' };
    case 'video':
      return { ...base, type: 'videoEmbed' };
    case 'text':
      return { ...base, type: 'text', rows: 3 };
    case 'rich':
      return { ...base, type: 'richText' };
    case 'image':
      return { ...base, type: 'image', fields: imageFields };
    case 'images':
      return { ...base, type: 'array', of: [{ type: 'image', fields: imageFields }] };
    case 'number':
      return { ...base, type: 'number' };
    case 'boolean':
      return {
        ...base,
        type: 'boolean',
        ...(extra.initial === undefined ? {} : { initialValue: extra.initial }),
      };
    case 'datetime':
      return { ...base, type: 'datetime' };
    case 'option':
      return { ...base, type: 'string', options: { list: Object.values(extra.options) } };
    case 'ref':
      return {
        ...base,
        type: 'reference',
        to: [{ type: extra.to }],
        ...(extra.required ? { validation: (Rule) => Rule.required() } : {}),
      };
    case 'refs':
      return {
        ...base,
        type: 'array',
        of: [
          {
            type: 'reference',
            to: [{ type: extra.to }],
            ...(extra.scopeBy ? { options: scopedTo(extra.scopeBy) } : {}),
          },
        ],
      };
    default:
      throw new Error(`schema/model.mjs: unknown field kind "${kind}" on ${name}`);
  }
}

const documents = Object.entries(MODEL).map(([name, def]) => ({
  name,
  title: def.title,
  type: 'document',
  fields: [
    { name: 'name', title: 'Name', type: 'string', validation: (Rule) => Rule.required() },
    {
      name: 'slug',
      title: 'Slug',
      type: 'slug',
      options: { source: 'name' },
      validation: (Rule) => Rule.required(),
    },
    {
      name: 'language',
      title: 'Language',
      type: 'string',
      options: { list: LANGUAGES },
      initialValue: DEFAULT_LANGUAGE,
    },
    ...def.fields.map(fieldFor),
    ...(NATIVE_FIELDS[name] ?? []).map(fieldFor),
    { name: 'legacy', title: 'Webflow source', type: 'legacyRef' },
  ],
  preview: { select: { title: 'name', subtitle: 'slug.current' } },
  ...(def.orderBy
    ? {
        orderings: [
          {
            title: 'Site order',
            name: 'siteOrder',
            by: [{ field: def.orderBy, direction: 'asc' }],
          },
        ],
      }
    : {}),
}));

/**
 * Document types that never existed in Webflow (see NATIVE in ./model.mjs).
 *
 * They get `name` and `language` like every other document, and NOT `slug` or
 * `legacy`. There is no Webflow source to record, and nothing routes to them.
 * Leaving `slug` out is also what lets two clinics each have a tag of the same
 * name: Sanity holds a slug unique across its type, and these are told apart
 * by their clinic, which the list preview shows beneath the name.
 */
const nativeDocuments = Object.entries(NATIVE).map(([name, def]) => ({
  name,
  title: def.title,
  type: 'document',
  fields: [
    { name: 'name', title: 'Name', type: 'string', validation: (Rule) => Rule.required() },
    {
      name: 'language',
      title: 'Language',
      type: 'string',
      options: { list: LANGUAGES },
      initialValue: DEFAULT_LANGUAGE,
    },
    ...def.fields.map(fieldFor),
  ],
  preview: { select: { title: 'name', subtitle: 'clinic.name' } },
  ...(def.orderBy
    ? {
        orderings: [
          {
            title: 'Site order',
            name: 'siteOrder',
            by: [{ field: def.orderBy, direction: 'asc' }],
          },
        ],
      }
    : {}),
}));

/** @type {unknown[]} */
export const types = [
  richText,
  figure,
  htmlEmbed,
  divider,
  videoEmbed,
  legacyRef,
  ...documents,
  ...nativeDocuments,
];

export default types;
