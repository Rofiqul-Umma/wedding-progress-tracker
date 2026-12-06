export type NoteInline =
  | { type: 'text'; text: string }
  | {
      type: 'bold' | 'italic' | 'underline' | 'strike' | 'highlight';
      children: NoteInline[];
    }
  | { type: 'code'; text: string }
  | { type: 'link'; label: NoteInline[]; href: string };

export type NoteBlock =
  | { type: 'heading'; level: 1 | 2; inlines: NoteInline[]; lineIndex: number }
  | {
      type: 'checklist';
      items: { lineIndex: number; checked: boolean; inlines: NoteInline[] }[];
    }
  | {
      type: 'bullet-list';
      items: { lineIndex: number; inlines: NoteInline[] }[];
    }
  | {
      type: 'ordered-list';
      items: { lineIndex: number; order: number; inlines: NoteInline[] }[];
    }
  | { type: 'quote'; lines: { lineIndex: number; inlines: NoteInline[] }[] }
  | { type: 'divider'; lineIndex: number }
  | { type: 'paragraph'; lines: { lineIndex: number; inlines: NoteInline[] }[] };

export interface TextSelectionState {
  value: string;
  selectionStart: number;
  selectionEnd: number;
}

export type InlineFormatKind =
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strike'
  | 'highlight'
  | 'code';

export type BlockFormatKind =
  | 'heading'
  | 'bullet'
  | 'numbered'
  | 'checklist'
  | 'quote';

const INLINE_DELIMITERS: Record<InlineFormatKind, string> = {
  bold: '**',
  italic: '*',
  underline: '__',
  strike: '~~',
  highlight: '==',
  code: '`',
};

const TWO_CHAR_FORMAT_DEFS: ReadonlyArray<{
  delim: string;
  type: 'bold' | 'underline' | 'strike' | 'highlight';
}> = [
  { delim: '**', type: 'bold' },
  { delim: '__', type: 'underline' },
  { delim: '~~', type: 'strike' },
  { delim: '==', type: 'highlight' },
];

const RE_HEADING = /^\s*(#{1,3})\s+(.+)$/;
const RE_CHECKLIST = /^\s*(?:[-*•])\s+\[([ xX])\](?:\s+(.*))?$/;
const RE_BULLET = /^\s*(?:[-*•])\s+(.+)$/;
const RE_ORDERED = /^\s*(\d+)[.)]\s+(.+)$/;
const RE_QUOTE = /^\s*>\s?(.*)$/;
const RE_DIVIDER = /^\s*---+\s*$/;
const RE_ANY_BLOCK_PREFIX =
  /^(\s*)(?:#{1,3}\s+|>\s?|[-*•]\s+\[[ xX]\]\s*|[-*•]\s+|\d+[.)]\s+)/;

/**
 * Pure http/https URL sanitizer for rendered note links.
 * Rejects `javascript:`, `data:`, `file:`, and malformed URLs.
 */
export function safeNoteHref(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
    const target = hasScheme ? trimmed : `https://${trimmed}`;
    const parsed = new URL(target);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

function pushText(nodes: NoteInline[], chunk: string) {
  if (!chunk) return;
  const last = nodes[nodes.length - 1];
  if (last && last.type === 'text') {
    last.text += chunk;
  } else {
    nodes.push({ type: 'text', text: chunk });
  }
}

function findPairedClosing(
  text: string,
  fromIndex: number,
  delim: string,
): number {
  let cursor = fromIndex;
  while (cursor <= text.length - delim.length) {
    const idx = text.indexOf(delim, cursor);
    if (idx === -1) return -1;
    // Require non-empty span whose closing delimiter is not preceded by whitespace.
    if (idx > fromIndex && !/\s/.test(text[idx - 1])) {
      // Avoid mistaking `**` for single `*`.
      if (delim === '*' && text.startsWith('**', idx)) {
        cursor = idx + 2;
        continue;
      }
      // For `***` closing `**bold *italic***`, match the outer `**` so the inner `*` stays intact.
      if (delim === '**' && text[idx + 2] === '*') {
        return idx + 1;
      }
      return idx;
    }
    cursor = idx + 1;
  }
  return -1;
}

function parseMarkdownLinkAt(
  text: string,
  index: number,
): { label: string; href: string; endIndex: number } | null {
  if (text[index] !== '[') return null;
  const closeBracket = text.indexOf(']', index + 1);
  if (closeBracket === -1 || closeBracket === index + 1) return null;
  if (text[closeBracket + 1] !== '(') return null;
  const closeParen = text.indexOf(')', closeBracket + 2);
  if (closeParen === -1) return null;
  const label = text.slice(index + 1, closeBracket);
  const rawUrl = text.slice(closeBracket + 2, closeParen);
  if (/[\r\n]/.test(label) || /[\r\n]/.test(rawUrl)) return null;
  const href = safeNoteHref(rawUrl);
  if (!href) return null;
  return { label, href, endIndex: closeParen + 1 };
}

function trimBareUrlTrailing(raw: string): string {
  let url = raw;
  while (url.length > 0 && /[.,;:!?]/.test(url[url.length - 1])) {
    url = url.slice(0, -1);
  }
  while (url.endsWith(')')) {
    const opens = (url.match(/\(/g) ?? []).length;
    const closes = (url.match(/\)/g) ?? []).length;
    if (closes > opens) {
      url = url.slice(0, -1);
    } else {
      break;
    }
  }
  return url;
}

/** Parse inline formatting spans inside a single line of note text. */
export function parseNoteInlines(text: string): NoteInline[] {
  if (!text) return [];
  const nodes: NoteInline[] = [];
  let i = 0;

  while (i < text.length) {
    // 1. Inline code (`...`)
    if (text[i] === '`') {
      const end = text.indexOf('`', i + 1);
      if (end > i + 1) {
        nodes.push({ type: 'code', text: text.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    // 2. Markdown link ([label](url))
    if (text[i] === '[') {
      const link = parseMarkdownLinkAt(text, i);
      if (link) {
        nodes.push({
          type: 'link',
          label: parseNoteInlines(link.label),
          href: link.href,
        });
        i = link.endIndex;
        continue;
      }
    }

    // 3. Bare http/https URL
    if (
      (i === 0 || /[\s([<]/.test(text[i - 1])) &&
      (text.startsWith('https://', i) || text.startsWith('http://', i))
    ) {
      const match = /^https?:\/\/[^\s<>]+/.exec(text.slice(i));
      if (match) {
        const clean = trimBareUrlTrailing(match[0]);
        const href = safeNoteHref(clean);
        if (href && clean.length > 'https://'.length) {
          nodes.push({
            type: 'link',
            label: [{ type: 'text', text: clean }],
            href,
          });
          i += clean.length;
          continue;
        }
      }
    }

    // 4. Two-character paired inline delimiters (**bold**, __underline__, ~~strike~~, ==highlight==)
    let matchedTwo = false;
    for (const def of TWO_CHAR_FORMAT_DEFS) {
      if (
        text.startsWith(def.delim, i) &&
        i + 2 < text.length &&
        !/\s/.test(text[i + 2])
      ) {
        const end = findPairedClosing(text, i + 2, def.delim);
        if (end !== -1) {
          nodes.push({
            type: def.type,
            children: parseNoteInlines(text.slice(i + 2, end)),
          });
          i = end + 2;
          matchedTwo = true;
          break;
        }
      }
    }
    if (matchedTwo) continue;

    // 5. Italic (*text*)
    if (
      text[i] === '*' &&
      !text.startsWith('**', i) &&
      i + 1 < text.length &&
      !/\s/.test(text[i + 1])
    ) {
      const end = findPairedClosing(text, i + 1, '*');
      if (end !== -1) {
        nodes.push({
          type: 'italic',
          children: parseNoteInlines(text.slice(i + 1, end)),
        });
        i = end + 1;
        continue;
      }
    }

    // 6. Plain text character
    pushText(nodes, text[i]);
    i += 1;
  }

  return nodes;
}

/** Parse multiline note content into structured rich-text blocks. */
export function parseNoteBlocks(content: string): NoteBlock[] {
  if (!content) return [];
  const rawLines = content.split(/\r?\n/);
  const blocks: NoteBlock[] = [];

  for (let lineIndex = 0; lineIndex < rawLines.length; lineIndex += 1) {
    const line = rawLines[lineIndex];

    if (line.trim() === '') {
      // Blank line terminates adjacent grouped blocks so two lists/paragraphs don't merge.
      const prev = blocks[blocks.length - 1];
      if (
        prev &&
        (prev.type === 'paragraph' ||
          prev.type === 'bullet-list' ||
          prev.type === 'ordered-list' ||
          prev.type === 'checklist' ||
          prev.type === 'quote')
      ) {
        blocks.push({ type: 'paragraph', lines: [] });
      }
      continue;
    }

    // Strip any temporary paragraph separator sentinel after cleaning.
    const cleanTrailingEmpty = () => {
      const last = blocks[blocks.length - 1];
      if (last && last.type === 'paragraph' && last.lines.length === 0) {
        blocks.pop();
      }
    };

    if (RE_DIVIDER.test(line)) {
      cleanTrailingEmpty();
      blocks.push({ type: 'divider', lineIndex });
      continue;
    }

    const headingMatch = RE_HEADING.exec(line);
    if (headingMatch) {
      cleanTrailingEmpty();
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length === 1 ? 1 : 2,
        inlines: parseNoteInlines(headingMatch[2]),
        lineIndex,
      });
      continue;
    }

    const checklistMatch = RE_CHECKLIST.exec(line);
    if (checklistMatch) {
      const item = {
        lineIndex,
        checked: checklistMatch[1].toLowerCase() === 'x',
        inlines: parseNoteInlines((checklistMatch[2] ?? '').trim()),
      };
      const last = blocks[blocks.length - 1];
      if (last && last.type === 'checklist') {
        last.items.push(item);
      } else {
        cleanTrailingEmpty();
        blocks.push({ type: 'checklist', items: [item] });
      }
      continue;
    }

    const bulletMatch = RE_BULLET.exec(line);
    if (bulletMatch) {
      const item = {
        lineIndex,
        inlines: parseNoteInlines(bulletMatch[1]),
      };
      const last = blocks[blocks.length - 1];
      if (last && last.type === 'bullet-list') {
        last.items.push(item);
      } else {
        cleanTrailingEmpty();
        blocks.push({ type: 'bullet-list', items: [item] });
      }
      continue;
    }

    const orderedMatch = RE_ORDERED.exec(line);
    if (orderedMatch) {
      const item = {
        lineIndex,
        order: Number(orderedMatch[1]) || 1,
        inlines: parseNoteInlines(orderedMatch[2]),
      };
      const last = blocks[blocks.length - 1];
      if (last && last.type === 'ordered-list') {
        last.items.push(item);
      } else {
        cleanTrailingEmpty();
        blocks.push({ type: 'ordered-list', items: [item] });
      }
      continue;
    }

    const quoteMatch = RE_QUOTE.exec(line);
    if (quoteMatch) {
      const quoteLine = {
        lineIndex,
        inlines: parseNoteInlines(quoteMatch[1]),
      };
      const last = blocks[blocks.length - 1];
      if (last && last.type === 'quote') {
        last.lines.push(quoteLine);
      } else {
        cleanTrailingEmpty();
        blocks.push({ type: 'quote', lines: [quoteLine] });
      }
      continue;
    }

    const pLine = {
      lineIndex,
      inlines: parseNoteInlines(line),
    };
    const last = blocks[blocks.length - 1];
    if (last && last.type === 'paragraph') {
      last.lines.push(pLine);
    } else {
      blocks.push({ type: 'paragraph', lines: [pLine] });
    }
  }

  return blocks.filter((b) => !(b.type === 'paragraph' && b.lines.length === 0));
}

function flattenInlines(nodes: readonly NoteInline[]): string {
  let out = '';
  for (const node of nodes) {
    switch (node.type) {
      case 'text':
      case 'code':
        out += node.text;
        break;
      case 'link':
        out += flattenInlines(node.label);
        break;
      default:
        out += flattenInlines(node.children);
        break;
    }
  }
  return out;
}

/**
 * Strip markdown formatting tokens into readable plain text for mobile list
 * snippets and full-text search.
 */
export function stripNoteFormatting(content: string): string {
  if (!content) return '';
  const lines = content.split(/\r?\n/);
  const cleaned: string[] = [];

  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed || RE_DIVIDER.test(trimmed)) continue;

    const heading = RE_HEADING.exec(trimmed);
    if (heading) {
      cleaned.push(flattenInlines(parseNoteInlines(heading[2])).trim());
      continue;
    }

    const check = RE_CHECKLIST.exec(trimmed);
    if (check) {
      const glyph = check[1].toLowerCase() === 'x' ? '☑' : '☐';
      const label = flattenInlines(parseNoteInlines((check[2] ?? '').trim())).trim();
      cleaned.push(label ? `${glyph} ${label}` : glyph);
      continue;
    }

    const bullet = RE_BULLET.exec(trimmed);
    if (bullet) {
      cleaned.push(`• ${flattenInlines(parseNoteInlines(bullet[1])).trim()}`);
      continue;
    }

    const ordered = RE_ORDERED.exec(trimmed);
    if (ordered) {
      cleaned.push(
        `${ordered[1]}. ${flattenInlines(parseNoteInlines(ordered[2])).trim()}`,
      );
      continue;
    }

    const quote = RE_QUOTE.exec(trimmed);
    if (quote) {
      const body = flattenInlines(parseNoteInlines(quote[1])).trim();
      if (body) cleaned.push(body);
      continue;
    }

    cleaned.push(flattenInlines(parseNoteInlines(trimmed)).trim());
  }

  return cleaned.filter(Boolean).join('\n');
}

export interface ChecklistProgress {
  done: number;
  total: number;
  pct: number;
}

/**
 * Count completed vs. total `- [ ]` / `- [x]` checklist items inside formatted
 * note/description text, returning `null` when no checklist lines exist.
 */
export function taskChecklistProgress(content?: string): ChecklistProgress | null {
  if (!content) return null;
  const blocks = parseNoteBlocks(content);
  let total = 0;
  let done = 0;

  for (const block of blocks) {
    if (block.type !== 'checklist') continue;
    for (const item of block.items) {
      total += 1;
      if (item.checked) done += 1;
    }
  }

  if (total === 0) return null;
  return {
    done,
    total,
    pct: Math.round((done / total) * 100),
  };
}

/** Toggle a single `- [ ]` / `- [x]` checklist item on `lineIndex`. */
export function toggleNoteChecklistLine(
  content: string,
  lineIndex: number,
): string {
  if (!content || lineIndex < 0 || !Number.isInteger(lineIndex)) return content;
  const lineBreak = content.includes('\r\n') ? '\r\n' : '\n';
  const lines = content.split(/\r?\n/);
  if (lineIndex >= lines.length) return content;

  const line = lines[lineIndex];
  const match = /^(\s*(?:[-*•])\s+\[)([ xX])(\](?:.*))$/.exec(line);
  if (!match) return content;

  const nextMark = match[2] === ' ' ? 'x' : ' ';
  lines[lineIndex] = `${match[1]}${nextMark}${match[3]}`;
  return lines.join(lineBreak);
}

/** Wrap/unwrap the active selection in an inline delimiter (`**`, `*`, `__`, `~~`, `==`, `` ` ``). */
export function applyInlineFormat(
  state: TextSelectionState,
  kind: InlineFormatKind,
): TextSelectionState {
  const { value, selectionStart, selectionEnd } = state;
  const delim = INLINE_DELIMITERS[kind];
  const dLen = delim.length;
  const start = Math.max(0, Math.min(selectionStart, value.length));
  const end = Math.max(start, Math.min(selectionEnd, value.length));
  const selected = value.slice(start, end);

  // Case A: Surrounding characters immediately outside selection already match `delim` -> unwrap.
  if (
    start >= dLen &&
    value.slice(start - dLen, start) === delim &&
    value.slice(end, end + dLen) === delim &&
    (delim !== '*' ||
      (value.slice(Math.max(0, start - 2), start) !== '**' &&
        value.slice(end, end + 2) !== '**'))
  ) {
    const nextValue =
      value.slice(0, start - dLen) + selected + value.slice(end + dLen);
    return {
      value: nextValue,
      selectionStart: start - dLen,
      selectionEnd: end - dLen,
    };
  }

  // Case B: Selected text itself begins and ends with `delim` -> unwrap.
  if (
    selected.length >= dLen * 2 &&
    selected.startsWith(delim) &&
    selected.endsWith(delim)
  ) {
    const inner = selected.slice(dLen, selected.length - dLen);
    const nextValue = value.slice(0, start) + inner + value.slice(end);
    return {
      value: nextValue,
      selectionStart: start,
      selectionEnd: start + inner.length,
    };
  }

  // Case C: Collapsed cursor -> insert `delim + delim` and place cursor in the middle.
  if (start === end) {
    const nextValue = value.slice(0, start) + delim + delim + value.slice(end);
    return {
      value: nextValue,
      selectionStart: start + dLen,
      selectionEnd: start + dLen,
    };
  }

  // Case D: Non-empty selection -> wrap while keeping inner text selected.
  const nextValue = value.slice(0, start) + delim + selected + delim + value.slice(end);
  return {
    value: nextValue,
    selectionStart: start + dLen,
    selectionEnd: end + dLen,
  };
}

/** Insert or wrap a `[label](https://)` markdown link for the active selection. */
export function applyLinkFormat(state: TextSelectionState): TextSelectionState {
  const { value, selectionStart, selectionEnd } = state;
  const start = Math.max(0, Math.min(selectionStart, value.length));
  const end = Math.max(start, Math.min(selectionEnd, value.length));
  const selected = value.slice(start, end);

  if (/^https?:\/\/\S+$/i.test(selected.trim())) {
    const cleanUrl = selected.trim();
    const inserted = `[link](${cleanUrl})`;
    const nextValue = value.slice(0, start) + inserted + value.slice(end);
    return {
      value: nextValue,
      selectionStart: start + 1,
      selectionEnd: start + 5,
    };
  }

  const label = selected || 'link';
  const inserted = `[${label}](https://)`;
  const nextValue = value.slice(0, start) + inserted + value.slice(end);
  const urlStart = start + 1 + label.length + 2;
  return {
    value: nextValue,
    selectionStart: urlStart,
    selectionEnd: urlStart + 'https://'.length,
  };
}

function lineMatchesBlock(line: string, kind: BlockFormatKind): boolean {
  switch (kind) {
    case 'heading':
      return /^\s*#{1,3}\s+/.test(line);
    case 'bullet':
      return /^\s*[-*•]\s+(?!\[[ xX]\])/.test(line);
    case 'numbered':
      return /^\s*\d+[.)]\s+/.test(line);
    case 'checklist':
      return /^\s*[-*•]\s+\[[ xX]\](?:\s|$)/.test(line);
    case 'quote':
      return /^\s*>\s?/.test(line);
  }
}

/** Toggle a line/block prefix across every line covered by the selection. */
export function applyBlockFormat(
  state: TextSelectionState,
  kind: BlockFormatKind,
): TextSelectionState {
  const { value, selectionStart, selectionEnd } = state;
  const start = Math.max(0, Math.min(selectionStart, value.length));
  const end = Math.max(start, Math.min(selectionEnd, value.length));

  const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
  const effectiveEnd =
    end > start && value[end - 1] === '\n' ? end - 1 : end;
  const nextNl = value.indexOf('\n', effectiveEnd);
  const lineEnd = nextNl === -1 ? value.length : nextNl;

  const lines = value.slice(lineStart, lineEnd).split('\n');
  const targetLines =
    lines.length === 1 ? lines : lines.filter((l) => l.trim().length > 0);
  const allMatch =
    targetLines.length > 0 &&
    targetLines.every((line) => lineMatchesBlock(line, kind));

  let orderCounter = 1;
  const nextLines = lines.map((line) => {
    if (lines.length > 1 && line.trim() === '') return line;
    const prefixMatch = RE_ANY_BLOCK_PREFIX.exec(line);
    const indentMatch = /^(\s*)/.exec(line);
    const indent = prefixMatch ? prefixMatch[1] : indentMatch ? indentMatch[1] : '';
    const stripped = prefixMatch
      ? line.slice(prefixMatch[0].length)
      : line.slice(indent.length);

    if (allMatch) {
      return indent + stripped;
    }

    switch (kind) {
      case 'heading':
        return `${indent}## ${stripped}`;
      case 'bullet':
        return `${indent}- ${stripped}`;
      case 'numbered': {
        const prefix = `${orderCounter}. `;
        orderCounter += 1;
        return `${indent}${prefix}${stripped}`;
      }
      case 'checklist':
        return `${indent}- [ ] ${stripped}`;
      case 'quote':
        return `${indent}> ${stripped}`;
    }
  });

  const replacement = nextLines.join('\n');
  const nextValue = value.slice(0, lineStart) + replacement + value.slice(lineEnd);

  if (start === end && lines.length === 1) {
    const delta = replacement.length - lines[0].length;
    const nextCursor = Math.max(
      lineStart,
      Math.min(lineStart + replacement.length, start + delta),
    );
    return {
      value: nextValue,
      selectionStart: nextCursor,
      selectionEnd: nextCursor,
    };
  }

  return {
    value: nextValue,
    selectionStart: lineStart,
    selectionEnd: lineStart + replacement.length,
  };
}

/**
 * Smart `Enter` handler inside a note textarea: continues checklists, bullets,
 * numbered lists, or quotes on the next line, or exits an empty item.
 */
export function handleNoteEnterKey(
  state: TextSelectionState,
): TextSelectionState | null {
  const { value, selectionStart, selectionEnd } = state;
  if (selectionStart !== selectionEnd) return null;

  const cursor = selectionStart;
  const lineStart = value.lastIndexOf('\n', Math.max(0, cursor - 1)) + 1;
  const nextNl = value.indexOf('\n', cursor);
  const lineEnd = nextNl === -1 ? value.length : nextNl;
  const beforeCursor = value.slice(lineStart, cursor);
  const afterCursor = value.slice(cursor, lineEnd);

  // Match an empty prefix right at the end of the line -> exit list mode.
  if (
    afterCursor.trim() === '' &&
    /^\s*(?:[-*•]\s+\[[ xX]\]\s*|[-*•]\s+|\d+[.)]\s+|>\s?)$/.test(beforeCursor)
  ) {
    const indent = /^(\s*)/.exec(beforeCursor)?.[1] ?? '';
    const nextValue = value.slice(0, lineStart) + indent + value.slice(lineEnd);
    const nextCursor = lineStart + indent.length;
    return {
      value: nextValue,
      selectionStart: nextCursor,
      selectionEnd: nextCursor,
    };
  }

  const checkMatch = /^(\s*)([-*•])\s+\[[ xX]\]\s+/.exec(beforeCursor);
  if (checkMatch) {
    const insertion = `\n${checkMatch[1]}${checkMatch[2]} [ ] `;
    const nextValue = value.slice(0, cursor) + insertion + value.slice(cursor);
    const nextCursor = cursor + insertion.length;
    return {
      value: nextValue,
      selectionStart: nextCursor,
      selectionEnd: nextCursor,
    };
  }

  const bulletMatch = /^(\s*)([-*•])\s+/.exec(beforeCursor);
  if (bulletMatch) {
    const insertion = `\n${bulletMatch[1]}${bulletMatch[2]} `;
    const nextValue = value.slice(0, cursor) + insertion + value.slice(cursor);
    const nextCursor = cursor + insertion.length;
    return {
      value: nextValue,
      selectionStart: nextCursor,
      selectionEnd: nextCursor,
    };
  }

  const numMatch = /^(\s*)(\d+)([.)])\s+/.exec(beforeCursor);
  if (numMatch) {
    const nextNum = (Number(numMatch[2]) || 0) + 1;
    const insertion = `\n${numMatch[1]}${nextNum}${numMatch[3]} `;
    const nextValue = value.slice(0, cursor) + insertion + value.slice(cursor);
    const nextCursor = cursor + insertion.length;
    return {
      value: nextValue,
      selectionStart: nextCursor,
      selectionEnd: nextCursor,
    };
  }

  const quoteMatch = /^(\s*)>\s/.exec(beforeCursor);
  if (quoteMatch) {
    const insertion = `\n${quoteMatch[1]}> `;
    const nextValue = value.slice(0, cursor) + insertion + value.slice(cursor);
    const nextCursor = cursor + insertion.length;
    return {
      value: nextValue,
      selectionStart: nextCursor,
      selectionEnd: nextCursor,
    };
  }

  return null;
}
