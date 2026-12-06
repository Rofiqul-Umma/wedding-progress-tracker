import { describe, expect, it } from 'vitest';
import {
  applyBlockFormat,
  applyInlineFormat,
  applyLinkFormat,
  handleNoteEnterKey,
  parseNoteBlocks,
  parseNoteInlines,
  safeNoteHref,
  stripNoteFormatting,
  taskChecklistProgress,
  toggleNoteChecklistLine,
} from './noteFormat';

describe('noteFormat', () => {
  it('validates safe external note URLs and rejects unsafe schemes', () => {
    expect(safeNoteHref('https://example.com/vows')).toBe('https://example.com/vows');
    expect(safeNoteHref('http://localhost:4173/notes')).toBe('http://localhost:4173/notes');
    expect(safeNoteHref('example.com/florist')).toBe('https://example.com/florist');
    expect(safeNoteHref('javascript:alert(1)')).toBeNull();
    expect(safeNoteHref('data:text/html,<script>1</script>')).toBeNull();
    expect(safeNoteHref('')).toBeNull();
  });

  it('parses inline bold, italic, underline, strike, highlight, code, and links', () => {
    const nodes = parseNoteInlines(
      'Mix **bold *nested***, __under__, ~~old~~, ==focus==, `code`, [site](https://evermore.app), and https://venue.test/map.',
    );

    expect(nodes.find((n) => n.type === 'bold')).toEqual({
      type: 'bold',
      children: [
        { type: 'text', text: 'bold ' },
        { type: 'italic', children: [{ type: 'text', text: 'nested' }] },
      ],
    });
    expect(nodes.find((n) => n.type === 'underline')).toEqual({
      type: 'underline',
      children: [{ type: 'text', text: 'under' }],
    });
    expect(nodes.find((n) => n.type === 'strike')).toEqual({
      type: 'strike',
      children: [{ type: 'text', text: 'old' }],
    });
    expect(nodes.find((n) => n.type === 'highlight')).toEqual({
      type: 'highlight',
      children: [{ type: 'text', text: 'focus' }],
    });
    expect(nodes.find((n) => n.type === 'code')).toEqual({
      type: 'code',
      text: 'code',
    });
    const links = nodes.filter((n) => n.type === 'link');
    expect(links).toHaveLength(2);
    expect(links[0]).toEqual({
      type: 'link',
      label: [{ type: 'text', text: 'site' }],
      href: 'https://evermore.app/',
    });
    expect(links[1]).toEqual({
      type: 'link',
      label: [{ type: 'text', text: 'https://venue.test/map' }],
      href: 'https://venue.test/map',
    });
  });

  it('leaves unsafe markdown link schemes as plain text', () => {
    const nodes = parseNoteInlines('[click](javascript:alert(1))');
    expect(nodes.every((n) => n.type === 'text')).toBe(true);
  });

  it('parses block headings, checklists, bullets, ordered lists, quotes, dividers, and paragraphs', () => {
    const blocks = parseNoteBlocks(
      [
        '## Ceremony rundown',
        '- [ ] Confirm arbor delivery',
        '- [x] Book quartet',
        '',
        '• Garden roses',
        '• White tapers',
        '',
        '1. Processional',
        '2. Vows',
        '',
        '> Stand near the oak tree',
        '---',
        'Final cue line',
      ].join('\n'),
    );

    expect(blocks.map((b) => b.type)).toEqual([
      'heading',
      'checklist',
      'bullet-list',
      'ordered-list',
      'quote',
      'divider',
      'paragraph',
    ]);
    expect(blocks[1]).toMatchObject({
      type: 'checklist',
      items: [
        { lineIndex: 1, checked: false },
        { lineIndex: 2, checked: true },
      ],
    });
    expect(blocks[3]).toMatchObject({
      type: 'ordered-list',
      items: [
        { lineIndex: 7, order: 1 },
        { lineIndex: 8, order: 2 },
      ],
    });
  });

  it('strips formatting cleanly for mobile rows and search', () => {
    const cleaned = stripNoteFormatting(
      '## **Reception** cue\n- [ ] Test ==mic== & sound\n- [x] Confirm [DJ](https://dj.example)',
    );
    expect(cleaned).toBe(
      'Reception cue\n☐ Test mic & sound\n☑ Confirm DJ',
    );
  });

  it('toggles a specific checklist line in content', () => {
    const src = '- [ ] First\n- [x] Second';
    expect(toggleNoteChecklistLine(src, 0)).toBe('- [x] First\n- [x] Second');
    expect(toggleNoteChecklistLine(src, 1)).toBe('- [ ] First\n- [ ] Second');
    expect(toggleNoteChecklistLine(src, 9)).toBe(src);
  });

  it('wraps and unwraps inline formatting tokens on selection', () => {
    const wrapped = applyInlineFormat(
      { value: 'Book florist today', selectionStart: 5, selectionEnd: 12 },
      'bold',
    );
    expect(wrapped).toEqual({
      value: 'Book **florist** today',
      selectionStart: 7,
      selectionEnd: 14,
    });

    const unwrapped = applyInlineFormat(wrapped, 'bold');
    expect(unwrapped).toEqual({
      value: 'Book florist today',
      selectionStart: 5,
      selectionEnd: 12,
    });

    const collapsed = applyInlineFormat(
      { value: 'Hello ', selectionStart: 6, selectionEnd: 6 },
      'highlight',
    );
    expect(collapsed).toEqual({
      value: 'Hello ====',
      selectionStart: 8,
      selectionEnd: 8,
    });
  });

  it('inserts markdown links cleanly for text or URL selections', () => {
    expect(
      applyLinkFormat({ value: 'Florist', selectionStart: 0, selectionEnd: 7 }),
    ).toEqual({
      value: '[Florist](https://)',
      selectionStart: 10,
      selectionEnd: 18,
    });

    expect(
      applyLinkFormat({
        value: 'https://blooms.example',
        selectionStart: 0,
        selectionEnd: 22,
      }),
    ).toEqual({
      value: '[link](https://blooms.example)',
      selectionStart: 1,
      selectionEnd: 5,
    });
  });

  it('toggles block formats across multiple lines and replaces existing prefixes', () => {
    const numbered = applyBlockFormat(
      { value: 'First\nSecond', selectionStart: 0, selectionEnd: 12 },
      'numbered',
    );
    expect(numbered.value).toBe('1. First\n2. Second');

    const checklist = applyBlockFormat(numbered, 'checklist');
    expect(checklist.value).toBe('- [ ] First\n- [ ] Second');

    const cleared = applyBlockFormat(checklist, 'checklist');
    expect(cleared.value).toBe('First\nSecond');
  });

  it('continues lists on Enter and exits on empty items', () => {
    const cont = handleNoteEnterKey({
      value: '- [ ] Cake tasting',
      selectionStart: 18,
      selectionEnd: 18,
    });
    expect(cont).toEqual({
      value: '- [ ] Cake tasting\n- [ ] ',
      selectionStart: 25,
      selectionEnd: 25,
    });

    const numberedCont = handleNoteEnterKey({
      value: '1. Walk down aisle',
      selectionStart: 18,
      selectionEnd: 18,
    });
    expect(numberedCont).toEqual({
      value: '1. Walk down aisle\n2. ',
      selectionStart: 22,
      selectionEnd: 22,
    });

    const exit = handleNoteEnterKey({
      value: '- [ ] Task\n- [ ] ',
      selectionStart: 17,
      selectionEnd: 17,
    });
    expect(exit).toEqual({
      value: '- [ ] Task\n',
      selectionStart: 11,
      selectionEnd: 11,
    });
  });

  it('computes checklist progress counts and percentages accurately', () => {
    expect(taskChecklistProgress(undefined)).toBeNull();
    expect(taskChecklistProgress('')).toBeNull();
    expect(taskChecklistProgress('Just plain notes\n- Bullet item')).toBeNull();

    expect(taskChecklistProgress('- [ ] First\n- [ ] Second')).toEqual({
      done: 0,
      total: 2,
      pct: 0,
    });

    expect(
      taskChecklistProgress(
        '## Rundown\n- [x] Venue deposit\n- [ ] Menu tasting\n\n- [x] Deposit paid',
      ),
    ).toEqual({
      done: 2,
      total: 3,
      pct: 67,
    });

    expect(taskChecklistProgress('- [x] One\n- [X] Two')).toEqual({
      done: 2,
      total: 2,
      pct: 100,
    });
  });
});
