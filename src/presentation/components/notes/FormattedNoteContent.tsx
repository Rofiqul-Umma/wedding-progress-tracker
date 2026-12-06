import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { NoteColor, NoteFont, NoteFontSize } from '@domain/entities/types';
import { noteSurfaceVars } from '@domain/value-objects/noteColors';
import {
  DEFAULT_NOTE_FONT_SIZE,
  noteFontFamilyVar,
} from '@domain/value-objects/noteTypography';
import {
  parseNoteBlocks,
  stripNoteFormatting,
  type NoteBlock,
  type NoteInline,
} from '@domain/services/noteFormat';
import { Icon } from '@presentation/components/ui/Icon';
import { cn } from '@presentation/lib/cn';

interface FormattedNoteContentProps {
  content: string;
  color?: NoteColor;
  font?: NoteFont;
  fontSize?: NoteFontSize;
  variant?: 'card' | 'preview';
  onToggleChecklistLine?: (lineIndex: number) => void;
  className?: string;
}

const SIZE_CLASSES: Record<'card' | 'preview', Record<NoteFontSize, string>> = {
  card: {
    sm: 'text-[12px] leading-relaxed',
    md: 'text-[13px] leading-relaxed',
    lg: 'text-[14.5px] leading-relaxed',
  },
  preview: {
    sm: 'text-[13px] leading-relaxed',
    md: 'text-[14.5px] leading-relaxed',
    lg: 'text-[16.5px] leading-relaxed',
  },
};

function renderInlineNodes(
  nodes: readonly NoteInline[],
  accentColor: string,
  keyPrefix: string,
): ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`;
    switch (node.type) {
      case 'text':
        return <Fragment key={key}>{node.text}</Fragment>;
      case 'bold':
        return (
          <strong key={key} className="font-bold text-ink">
            {renderInlineNodes(node.children, accentColor, key)}
          </strong>
        );
      case 'italic':
        return (
          <em key={key} className="italic">
            {renderInlineNodes(node.children, accentColor, key)}
          </em>
        );
      case 'underline':
        return (
          <u key={key} className="underline decoration-current underline-offset-2">
            {renderInlineNodes(node.children, accentColor, key)}
          </u>
        );
      case 'strike':
        return (
          <s key={key} className="text-muted line-through">
            {renderInlineNodes(node.children, accentColor, key)}
          </s>
        );
      case 'highlight':
        return (
          <mark key={key} className="note-rich-mark">
            {renderInlineNodes(node.children, accentColor, key)}
          </mark>
        );
      case 'code':
        return (
          <code key={key} className="note-rich-code">
            {node.text}
          </code>
        );
      case 'link':
        return (
          <a
            key={key}
            href={node.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            style={{ textDecorationColor: accentColor }}
            className="font-semibold text-ink underline underline-offset-2"
          >
            {renderInlineNodes(node.label, accentColor, key)}
          </a>
        );
    }
  });
}

function inlinePlainText(nodes: readonly NoteInline[]): string {
  return stripNoteFormatting(
    nodes
      .map((n) => {
        if (n.type === 'text' || n.type === 'code') return n.text;
        if (n.type === 'link') return inlinePlainText(n.label);
        return inlinePlainText(n.children);
      })
      .join(''),
  );
}

/**
 * Safely renders rich note markdown AST into React elements (never `dangerouslySetInnerHTML`),
 * adapting typography (`font`, `fontSize`) and interactive checklists to card or preview mode.
 */
export function FormattedNoteContent({
  content,
  color,
  font,
  fontSize,
  variant = 'card',
  onToggleChecklistLine,
  className,
}: FormattedNoteContentProps) {
  const { t } = useTranslation();
  const vars = color ? noteSurfaceVars(color) : null;
  const accent = vars?.accent ?? 'var(--color-lime-ink)';
  const border = vars?.border ?? 'var(--color-line-2)';
  const blocks = parseNoteBlocks(content);
  const resolvedSize = fontSize ?? DEFAULT_NOTE_FONT_SIZE;

  const rootStyle: CSSProperties = {
    ...(font ? { fontFamily: noteFontFamilyVar(font) } : {}),
    ['--note-accent' as string]: vars ? vars.accent : 'var(--color-lime)',
  };

  function renderBlock(block: NoteBlock, blockIdx: number): ReactNode {
    const bKey = `b-${blockIdx}`;
    switch (block.type) {
      case 'heading':
        return (
          <h4
            key={bKey}
            className={cn(
              'm-0 font-bold leading-snug text-ink',
              block.level === 1 ? 'text-[1.15em]' : 'text-[1.06em]',
            )}
          >
            {renderInlineNodes(block.inlines, accent, bKey)}
          </h4>
        );

      case 'paragraph':
        return (
          <p key={bKey} className="m-0 text-ink-2">
            {block.lines.map((line, lineIdx) => (
              <Fragment key={`${bKey}-l-${line.lineIndex}`}>
                {lineIdx > 0 && <br />}
                {renderInlineNodes(line.inlines, accent, `${bKey}-l-${lineIdx}`)}
              </Fragment>
            ))}
          </p>
        );

      case 'bullet-list':
        return (
          <ul key={bKey} className="m-0 list-disc space-y-1 pl-4 text-ink-2">
            {block.items.map((item, idx) => (
              <li key={`${bKey}-i-${item.lineIndex}`}>
                {renderInlineNodes(item.inlines, accent, `${bKey}-i-${idx}`)}
              </li>
            ))}
          </ul>
        );

      case 'ordered-list':
        return (
          <ol key={bKey} className="m-0 list-decimal space-y-1 pl-5 text-ink-2">
            {block.items.map((item, idx) => (
              <li key={`${bKey}-o-${item.lineIndex}`} value={item.order}>
                {renderInlineNodes(item.inlines, accent, `${bKey}-o-${idx}`)}
              </li>
            ))}
          </ol>
        );

      case 'checklist':
        return (
          <ul key={bKey} className="m-0 list-none space-y-1.5 p-0">
            {block.items.map((item, idx) => {
              const itemText = inlinePlainText(item.inlines);
              return (
                <li
                  key={`${bKey}-c-${item.lineIndex}`}
                  className="flex items-start gap-2"
                >
                  {onToggleChecklistLine ? (
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={item.checked}
                      aria-label={t('notes.checklistToggleAria', {
                        item: itemText || `#${item.lineIndex + 1}`,
                      })}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleChecklistLine(item.lineIndex);
                      }}
                      className={cn(
                        'mt-0.5 grid h-4 w-4 flex-none place-items-center rounded border transition-colors',
                        item.checked
                          ? 'border-ink bg-ink text-on-ink'
                          : 'border-ink/40 bg-app/75 text-transparent hover:border-ink',
                      )}
                    >
                      {item.checked && <Icon name="check" size={11} />}
                    </button>
                  ) : (
                    <span
                      aria-hidden="true"
                      className={cn(
                        'mt-0.5 grid h-4 w-4 flex-none place-items-center rounded border',
                        item.checked
                          ? 'border-ink bg-ink text-on-ink'
                          : 'border-ink/40 bg-app/75 text-transparent',
                      )}
                    >
                      {item.checked && <Icon name="check" size={11} />}
                    </span>
                  )}
                  <span
                    className={cn(
                      'min-w-0 flex-1 text-ink-2',
                      item.checked && 'text-muted line-through',
                    )}
                  >
                    {renderInlineNodes(item.inlines, accent, `${bKey}-c-${idx}`)}
                  </span>
                </li>
              );
            })}
          </ul>
        );

      case 'quote':
        return (
          <blockquote key={bKey} className="note-rich-quote m-0">
            {block.lines.map((line, idx) => (
              <Fragment key={`${bKey}-q-${line.lineIndex}`}>
                {idx > 0 && <br />}
                {renderInlineNodes(line.inlines, accent, `${bKey}-q-${idx}`)}
              </Fragment>
            ))}
          </blockquote>
        );

      case 'divider':
        return (
          <hr
            key={bKey}
            style={{ borderColor: border }}
            className="my-1 border-0 border-t"
          />
        );
    }
  }

  return (
    <div
      style={rootStyle}
      className={cn(
        'note-rich-content text-ink-2',
        SIZE_CLASSES[variant][resolvedSize],
        className,
      )}
    >
      {blocks.map((block, idx) => renderBlock(block, idx))}
    </div>
  );
}
