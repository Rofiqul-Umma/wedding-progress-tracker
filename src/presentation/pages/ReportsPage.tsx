import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '@presentation/components/ui/Card';
import { Button } from '@presentation/components/ui/Button';
import { StatStrip } from '@presentation/components/ui/StatStrip';
import { usePlan } from '@presentation/state/PlanStore';
import { useFormat } from '@presentation/hooks/useFormat';
import { useToast } from '@presentation/components/ui/Toast';
import { downloadBlob, planFileSlug } from '@presentation/lib/download';
import { daysUntil } from '@domain/services/schedule';
import {
  buildReportModel,
  buildReportStats,
  formatCell,
  reportModelToCsv,
  type ReportFmt,
  type ReportSection,
} from '@application/use-cases/report';

export function ReportsPage() {
  const { t } = useTranslation();
  const { state } = usePlan();
  const { money, date } = useFormat();
  const toast = useToast();

  const fmt: ReportFmt = { t, money, date };
  const model = buildReportModel(state);
  const stats = buildReportStats(state, { money }).map((s) => ({
    label: t(s.labelKey),
    value: s.value,
  }));

  const { p1, p2, date: weddingDate, venue } = state.wedding;
  const couple = `${p1 || t('user.partnerFallback')} & ${p2 || ''}`.replace(/ & $/, '');
  const days = daysUntil(weddingDate);
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  function exportExcel() {
    try {
      // Prepend a BOM so Excel reads UTF-8 accents correctly.
      const csv = '\uFEFF' + reportModelToCsv(model, fmt);
      downloadBlob(csv, `evermore-report-${planFileSlug(state)}.csv`, 'text/csv;charset=utf-8;');
      toast(t('report.exportedCsv'), { icon: 'table_view' });
    } catch {
      toast(t('toast.exportFail'));
    }
  }

  const originalTitleRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (originalTitleRef.current !== null) {
        document.title = originalTitleRef.current;
        originalTitleRef.current = null;
      }
    };
  }, []);

  function exportPdf() {
    if (originalTitleRef.current === null) {
      originalTitleRef.current = document.title;
    }
    const rawTitle = t('report.docTitle', {
      p1: p1 || t('user.partnerFallback'),
      p2: p2 || '',
    });
    document.title = p2
      ? rawTitle
      : rawTitle.replace(/\s*&\s*(?=\s|$)/, '').replace(/\s{2,}/g, ' ').trim();
    const restore = () => {
      if (originalTitleRef.current !== null) {
        document.title = originalTitleRef.current;
        originalTitleRef.current = null;
      }
    };
    window.addEventListener('afterprint', restore, { once: true });
    toast(t('report.printHint'), { icon: 'picture_as_pdf' });
    window.print();
  }

  return (
    <div id="report-root" className="flex flex-col gap-6">
      {/* Export toolbar — hidden when printing */}
      <div className="flex flex-wrap items-center justify-end gap-2.5 max-[560px]:grid max-[560px]:w-full max-[560px]:grid-cols-2 max-[360px]:grid-cols-1 print:hidden">
        <Button variant="default" icon="table_view" onClick={exportExcel}>
          {t('report.exportExcel')}
        </Button>
        <Button variant="primary" icon="picture_as_pdf" onClick={exportPdf}>
          {t('report.exportPdf')}
        </Button>
      </div>

      {/* Report header */}
      <header className="border-b border-line pb-5">
        <div className="text-xs font-semibold uppercase tracking-wide text-muted">
          {t('report.generatedNote')} · {date(todayIso)}
        </div>
        <h2 className="mt-1 text-[26px] font-extrabold tracking-tight">{t('report.title')}</h2>
        <p className="mt-1 text-[15px] font-semibold text-ink-2">{couple}</p>
        <p className="mt-0.5 text-[13px] text-muted">
          {weddingDate ? date(weddingDate) : t('report.noDate')}
          {venue ? ` · ${venue}` : ''}
          {days !== null && days >= 0 ? ` · ${days} ${t('report.countdown')}` : ''}
        </p>
      </header>

      <StatStrip items={stats} />

      {model.sections.map((section) => (
        <SectionTable key={section.id} section={section} fmt={fmt} emptyLabel={t('report.empty')} />
      ))}
    </div>
  );
}

function SectionTable({
  section,
  fmt,
  emptyLabel,
}: {
  section: ReportSection;
  fmt: ReportFmt;
  emptyLabel: string;
}) {
  const numeric = (type: string) => type === 'money' || type === 'number';
  const headingId = `report-section-${section.id}`;

  return (
    <section>
      <h3 id={headingId} className="mb-2.5 text-[15px] font-bold tracking-tight break-after-avoid">
        {fmt.t(section.titleKey)}
      </h3>
      <Card>
        {section.rows.length === 0 ? (
          <div className="px-4 py-6 text-center text-[13px] text-faint">{emptyLabel}</div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-labelledby={headingId}
            className="overflow-x-auto overscroll-x-contain print:overflow-visible"
          >
            <table className="w-full border-separate border-spacing-0 text-[13px]">
              <thead>
                <tr className="border-b border-line bg-panel text-left">
                  {section.columns.map((col, idx) => (
                    <th
                      key={col.key}
                      scope="col"
                      className={`whitespace-nowrap border-b border-line bg-panel px-3.5 py-2.5 font-bold text-muted print:whitespace-normal ${
                        idx === 0
                          ? 'sticky left-0 z-10 border-r border-line print:static print:border-r-0'
                          : ''
                      } ${numeric(col.type) ? 'text-right tnum' : ''}`}
                    >
                      <span
                        className={
                          idx === 0
                            ? 'block max-[560px]:max-w-[140px] max-[560px]:truncate print:max-w-none print:whitespace-normal'
                            : undefined
                        }
                      >
                        {fmt.t(col.labelKey)}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {section.rows.map((row, i) => {
                  const isLast = i === section.rows.length - 1;
                  return (
                    <tr key={i} className="break-inside-avoid">
                      {section.columns.map((col, idx) => {
                        const cellText = formatCell(row[col.key], col.type, fmt) || '—';
                        const cellClasses = `whitespace-nowrap px-3.5 py-2.5 print:whitespace-normal ${
                          isLast ? '' : 'border-b border-line'
                        } ${
                          idx === 0
                            ? 'sticky left-0 z-10 border-r border-line bg-app text-left font-semibold print:static print:border-r-0'
                            : ''
                        } ${numeric(col.type) ? 'text-right tnum' : ''}`;
                        return idx === 0 ? (
                          <th key={col.key} scope="row" className={cellClasses}>
                            <span
                              title={cellText}
                              className="block max-[560px]:max-w-[140px] max-[560px]:truncate print:max-w-none print:whitespace-normal"
                            >
                              {cellText}
                            </span>
                          </th>
                        ) : (
                          <td key={col.key} className={cellClasses}>
                            {cellText}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
              {section.totals && (
                <tfoot>
                  <tr className="bg-panel font-bold break-inside-avoid">
                    {section.columns.map((col, idx) => {
                      const raw = section.totals?.[col.key];
                      const cellText =
                        raw === null || raw === undefined || raw === ''
                          ? ''
                          : formatCell(raw, col.type, fmt);
                      return (
                        <td
                          key={col.key}
                          className={`whitespace-nowrap border-t-2 border-line px-3.5 py-2.5 print:whitespace-normal ${
                            idx === 0
                              ? 'sticky left-0 z-10 border-r border-line bg-panel print:static print:border-r-0'
                              : ''
                          } ${numeric(col.type) ? 'text-right tnum' : ''}`}
                        >
                          {idx === 0 ? (
                            <span className="block max-[560px]:max-w-[140px] max-[560px]:truncate print:max-w-none print:whitespace-normal">
                              {cellText}
                            </span>
                          ) : (
                            cellText
                          )}
                        </td>
                      );
                    })}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </Card>
    </section>
  );
}
