// Realistic demo content for one-click seeding: a tech pack page for a
// technical shell jacket and two sample rounds with factory feedback.
// All companies, suppliers and codes are fictional.

import { doc, heading, paragraph, strong, table, text } from '../core/adf.js';

export const STYLE = {
  styleNo: 'HB-2611',
  styleName: 'Harbor Utility Jacket',
  season: 'SS27',
  factory: 'Lumen Garment Works (fictional)',
};

export const TECH_PACK_TITLE = `${STYLE.styleNo} ${STYLE.styleName} · Tech Pack`;

const SIZES = ['XS', 'S', 'M', 'L', 'XL'];

// code, point of measure, how to measure, tol-, tol+, specs by size (cm)
export const POMS = [
  ['A1', 'Chest width', '2.5 cm below armhole, edge to edge', 1.0, 1.0, [54, 57, 60, 63, 66]],
  ['A2', 'Waist width', 'At narrowest point, 42 cm from HPS', 1.0, 1.0, [51, 54, 57, 60, 63]],
  ['A3', 'Hem width', 'Relaxed, edge to edge', 1.0, 1.0, [53, 56, 59, 62, 65]],
  ['B1', 'Body length from HPS', 'HPS to hem, front', 1.0, 1.0, [68, 70, 72, 74, 76]],
  ['B2', 'Center back length', 'CB neck seam to hem', 1.0, 1.0, [66, 68, 70, 72, 74]],
  ['C1', 'Shoulder width', 'Shoulder point to shoulder point', 0.5, 0.5, [44, 45.5, 47, 48.5, 50]],
  ['C2', 'Sleeve length from CB', 'CB neck to cuff edge, arm relaxed', 0.5, 1.0, [82, 84, 86, 88, 90]],
  ['C3', 'Bicep width', '2.5 cm below armhole, parallel to cuff', 0.6, 0.6, [20.5, 21.5, 22.5, 23.5, 24.5]],
  ['C4', 'Cuff opening', 'Relaxed, edge to edge', 0.5, 0.5, [12, 12.5, 13, 13.5, 14]],
  ['D1', 'Neck width', 'Seam to seam, straight across', 0.5, 0.5, [19, 19.5, 20, 20.5, 21]],
  ['D2', 'Collar height at CB', 'Neck seam to collar edge', 0.3, 0.3, [7, 7, 7, 7, 7]],
  ['E1', 'Chest pocket width', 'Pocket bag opening, zipper closed', 0.3, 0.3, [13, 13, 14, 14, 14]],
];

export const BOM = [
  ['Shell fabric', '3-layer recycled nylon ripstop, 180 gsm, PFC-free DWR', 'Northmill Textiles', 'NM-RS180', 'Harbor Navy', '1.65 m'],
  ['Lining', 'Recycled polyester mesh, 90 gsm', 'Northmill Textiles', 'NM-MS90', 'Black', '0.80 m'],
  ['Center front zipper', '#5 water-resistant coil zipper, two-way', 'Vantor Zip Co.', 'VZ-5WR-2W', 'Navy', '1 pc'],
  ['Chest pocket zipper', '#3 water-resistant coil zipper', 'Vantor Zip Co.', 'VZ-3WR', 'Navy', '1 pc'],
  ['Snap buttons', '15 mm matte metal ring snap', 'Brightline Trims', 'BL-S15M', 'Gunmetal', '4 pcs'],
  ['Seam tape', '3-layer seam sealing tape, 22 mm', 'Sealwell', 'SW-22T', 'Clear', '9.0 m'],
  ['Hem drawcord', '3 mm recycled polyester drawcord with stoppers', 'Brightline Trims', 'BL-DC3', 'Navy', '1.40 m'],
  ['Main label', 'Woven damask label', 'Labelcraft', 'LC-ML-01', 'Navy / White', '1 pc'],
];

export const CONSTRUCTION = [
  ['Side seams', 'Single needle lockstitch, 12 SPI, 1 cm seam allowance, fully seam taped'],
  ['Armholes', 'Single needle lockstitch, 12 SPI, seam taped'],
  ['Shoulder seams', 'Double needle topstitch 6 mm, 12 SPI, seam taped'],
  ['Hem', 'Double needle coverstitch, 3 cm turn-back, drawcord channel'],
  ['Pocket corners', 'Bartack at both ends of each pocket opening'],
  ['CF zipper', 'Single needle edgestitch 2 mm from teeth, 12 SPI'],
  ['Collar', 'Single needle topstitch 6 mm, 12 SPI'],
];

export const REVISIONS = [
  ['v1', '2026-09-02', 'Initial spec', 'Product team'],
  ['v2', '2026-10-14', 'Sleeve length +1 cm all sizes after proto review', 'Product team'],
  ['v3', '2026-11-20', 'Seam taping added; chest pocket zipper changed to #3', 'Product team'],
];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const th = (cells) => `<tr>${cells.map((c) => `<th><p>${esc(c)}</p></th>`).join('')}</tr>`;
const td = (cells) => `<tr>${cells.map((c) => `<td><p>${esc(c)}</p></td>`).join('')}</tr>`;
const tbl = (head, rows) => `<table data-layout="full-width"><tbody>${th(head)}${rows.map(td).join('')}</tbody></table>`;

// Storage-format embed of this app's "Sample round tracker" Forge macro.
// Needs the app and environment IDs of the installation that renders it.
export function trackerMacroStorage({ appId, environmentId, environmentType }) {
  if (!/^[0-9a-f-]{36}$/i.test(String(appId)) || !/^[0-9a-f-]{36}$/i.test(String(environmentId))) return '';
  const key = `${appId}/${environmentId}/static/sample-round-tracker`;
  const attr = (k, v) => `<ac:adf-attribute key="${k}">${v}</ac:adf-attribute>`;
  const param = (k, v) => `<ac:adf-parameter key="${k}">${v}</ac:adf-parameter>`;
  const node =
    '<ac:adf-node type="extension">' +
    attr('extension-type', 'com.atlassian.ecosystem') +
    attr('extension-key', key) +
    `<ac:adf-attribute key="parameters">${param('local-id', 'tpg-tracker')}${param('extension-id', `ari:cloud:ecosystem::extension/${key}`)}${param('extension-title', 'Sample round tracker')}${environmentType ? param('forge-environment', String(environmentType).toUpperCase()) : ''}${param('render', 'native')}</ac:adf-attribute>` +
    attr('layout', 'default') +
    attr('local-id', 'tpg-tracker') +
    '</ac:adf-node>';
  return `<ac:adf-extension>${node}<ac:adf-fallback>${node}</ac:adf-fallback></ac:adf-extension>`;
}

export function techPackStorage({ trackerMacro } = {}) {
  return [
    '<ac:structured-macro ac:name="info" ac:schema-version="1"><ac:rich-text-body><p>This page is the source of truth for the style. Tech Pack Guardian checks every factory sample round against the tables below.</p></ac:rich-text-body></ac:structured-macro>',
    trackerMacro ? `<h2>Sample round tracker</h2>${trackerMacroStorage(trackerMacro)}` : '',
    '<h2>Style overview</h2>',
    tbl(
      ['Field', 'Value'],
      [
        ['Style no', STYLE.styleNo],
        ['Style name', STYLE.styleName],
        ['Season', STYLE.season],
        ['Category', 'Outerwear · technical shell'],
        ['Fit', 'Relaxed, unisex'],
        ['Base size', 'M'],
        ['Unit of measure', 'cm'],
        ['Factory', STYLE.factory],
        ['Spec version', 'v3'],
      ],
    ).replace(th(['Field', 'Value']), ''),
    '<h2>Points of measure (cm)</h2>',
    tbl(
      ['POM', 'Point of measure', 'How to measure', 'Tol −', 'Tol +', ...SIZES],
      POMS.map(([code, name, how, tm, tp, specs]) => [code, name, how, tm, tp, ...specs]),
    ),
    '<h2>Bill of materials</h2>',
    tbl(['Component', 'Material / description', 'Supplier', 'Ref code', 'Color', 'Qty'], BOM),
    '<h2>Construction</h2>',
    tbl(['Area', 'Requirement'], CONSTRUCTION),
    '<h2>Revision log</h2>',
    tbl(['Rev', 'Date', 'Change', 'By'], REVISIONS),
  ].join('\n');
}

const factory = (...content) => doc(paragraph(strong('Lumen Garment Works QC: '), ...content));

export function sampleRounds(pageUrl) {
  const pageRef = pageUrl ? [paragraph('Tech pack: ', text(pageUrl, [{ type: 'link', attrs: { href: pageUrl } }]))] : [];
  return [
    {
      round: 1,
      summary: `${STYLE.styleNo} ${STYLE.styleName} · Proto sample · Round 1`,
      description: doc(
        paragraph(`Proto sample for ${STYLE.styleNo}. Sample size: M. Factory: ${STYLE.factory}.`),
        ...pageRef,
        heading(3, 'Factory measurement report (cm)'),
        table([
          ['POM', 'Point of measure', 'Measured (cm)'],
          ['A1', 'Chest width', '60.4'],
          ['A2', 'Waist width', '57.2'],
          ['A3', 'Hem width', '58.6'],
          ['B1', 'Body length from HPS', '72.3'],
          ['B2', 'Center back length', '70.1'],
          ['C1', 'Shoulder width', '47.2'],
          ['C2', 'Sleeve length from CB', '85.0'],
          ['C3', 'Bicep width', '22.4'],
          ['C4', 'Cuff opening', '13.1'],
          ['D1', 'Neck width', '20.2'],
          ['D2', 'Collar height at CB', '7.0'],
          ['E1', 'Chest pocket width', '14.1'],
        ]),
      ),
      comments: [
        factory('Proto shipped. Shell fabric is a stock substitute of the same weight because bulk NM-RS180 is not yet available.'),
      ],
    },
    {
      round: 2,
      summary: `${STYLE.styleNo} ${STYLE.styleName} · Fit sample · Round 2`,
      description: doc(
        paragraph(`Fit sample for ${STYLE.styleNo}, built to spec v3. Sample size: M (S and L graded samples included). Factory: ${STYLE.factory}.`),
        ...pageRef,
        heading(3, 'Factory measurement report (cm)'),
        table([
          ['POM', 'Point of measure', 'S', 'M', 'L'],
          ['A1', 'Chest width', '57.4', '61.6', '63.8'],
          ['A2', 'Waist width', '54.2', '57.3', '60.4'],
          ['A3', 'Hem width', '56.0', '59.5', '62.3'],
          ['B1', 'Body length from HPS', '69.6', '71.2', '73.9'],
          ['B2', 'Center back length', '68.1', '70.2', '72.0'],
          ['C1', 'Shoulder width', '45.6', '47.8', '48.7'],
          ['C2', 'Sleeve length from CB', '83.8', '85.2', '87.9'],
          ['C3', 'Bicep width', '21.6', '22.6', '23.6'],
          ['C4', 'Cuff opening', '12.5', '13.1', '13.5'],
          ['D1', 'Neck width', '19.6', '20.1', '20.6'],
          ['D2', 'Collar height at CB', '7.0', '7.2', '7.1'],
        ]),
      ),
      comments: [
        factory('Fit sample shipped today. Note: CF zipper used a generic #5 coil zipper from a local supplier instead of VZ-5WR-2W due to lead time on the Vantor order.'),
        factory('Side seams were sewn at 10 SPI on this sample because of the thicker 3-layer fabric. Hem finished with single needle instead of coverstitch to save time.'),
        factory('Re-measured A1 chest width M after pressing: 61.4 cm.'),
        factory('Can we keep the local snap buttons for bulk production? Please confirm.'),
      ],
    },
  ];
}
