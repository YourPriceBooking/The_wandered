const legacyHeading = 'U.S. cannabis rules by state';
const legacyHeaders = ['State or district', 'Adult possession', 'Adult-use retail', 'Medical access'];
const scrollLabel = { en: 'Article table. Scroll horizontally if needed.', uk: 'Таблиця статті. За потреби гортайте горизонтально.', pl: 'Tabela artykułu. W razie potrzeby przewiń w poziomie.' };

// The published guide predates the table editor and stores one row per paragraph.
// Only upgrade this exact block, and leave every paragraph intact if its shape changed.
export function upgradeLegacyCannabisTable(doc: Document) {
  const heading = Array.from(doc.querySelectorAll('h2')).find(node => node.textContent?.trim() === legacyHeading);
  const header = heading?.nextElementSibling;
  const split = (node: Element | null | undefined) =>
    node?.tagName === 'P' && Array.from(node.children).every(child => child.tagName === 'STRONG')
      ? (node.textContent || '').split('|').map(cell => cell.trim()) : [];
  if (!header || split(header).join('|') !== legacyHeaders.join('|')) return;
  const nodes: Element[] = [header];
  const rows: string[][] = [];
  let next = header.nextElementSibling;
  while (next && split(next).length === legacyHeaders.length) {
    const row = split(next);
    if (row.some(cell => !cell)) return;
    nodes.push(next);
    rows.push(row);
    next = next.nextElementSibling;
  }
  const labels = rows.map(row => row[0]);
  if (rows.length !== 51 || new Set(labels).size !== 51 || labels[0] !== 'Alabama' ||
      labels[50] !== 'Wyoming' || !labels.includes('District of Columbia')) return;

  const table = doc.createElement('table');
  table.setAttribute('aria-label', legacyHeading);
  const head = table.createTHead().insertRow();
  legacyHeaders.forEach(value => {
    const cell = doc.createElement('th');
    cell.scope = 'col';
    cell.textContent = value;
    head.append(cell);
  });
  const body = table.createTBody();
  rows.forEach(([label, ...cells]) => {
    const row = body.insertRow();
    const key = doc.createElement('th');
    key.scope = 'row';
    key.textContent = label;
    row.append(key);
    cells.forEach(value => { row.insertCell().textContent = value; });
  });
  header.replaceWith(table);
  nodes.slice(1).forEach(node => node.remove());
}

export const cannabisGuideUrl = 'https://www.thewandered.com/usa/statebystate-guide-cannabis-legalization-across-the-usa-in-2024';

export function prepareArticleTables(doc: Document, language: keyof typeof scrollLabel, articleUrl?: string) {
  if (articleUrl === cannabisGuideUrl) upgradeLegacyCannabisTable(doc);
  doc.querySelectorAll('table').forEach(table => {
    if (table.parentElement?.closest('table')) return;
    const editorBlock = table.parentElement?.classList.contains('ql-article-table') ? table.parentElement : null;
    const shell = doc.createElement('div');
    shell.className = 'article-table-scroll';
    shell.setAttribute('role', 'region');
    shell.tabIndex = 0;
    const caption = table.caption?.textContent?.trim();
    shell.setAttribute('aria-label', caption ? `${caption}. ${scrollLabel[language]}` : scrollLabel[language]);
    if (editorBlock && editorBlock.children.length === 1) editorBlock.replaceWith(shell);
    else table.replaceWith(shell);
    shell.append(table);
  });
}
