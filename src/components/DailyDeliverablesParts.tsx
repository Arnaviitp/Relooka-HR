import React, { useEffect, useRef, useState } from 'react';
import {
  Bold,
  Italic,
  List,
  ListOrdered,
  Plus,
  Trash2,
  Eye,
  FileText,
  ExternalLink,
  AlertTriangle,
  CheckCircle2,
  Bot,
  ShieldCheck,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import type {
  DailyDeliverableReport,
  DeliverableVisualEvidence,
} from '../../shared/types';
import { fetchEvidenceFileBlobUrl } from '../lib/api';
import { Badge, Card, Modal, RelookaLogo } from './ui';

const CHART_COLORS = ['#4f46e5', '#f59e0b', '#10b981', '#ef4444', '#0ea5e9', '#8b5cf6'];

export function htmlToPlain(html: string): string {
  return (html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function RichTextEditor({
  valueHtml,
  onChange,
  placeholder,
  minHeightClass = 'min-h-[110px]',
  ariaLabel,
}: {
  valueHtml: string;
  onChange: (html: string, plain: string) => void;
  placeholder: string;
  minHeightClass?: string;
  ariaLabel: string;
}) {
  const editorRef = useRef<HTMLDivElement>(null);
  const lastExternalHtml = useRef<string>(valueHtml);

  useEffect(() => {
    if (editorRef.current && valueHtml !== lastExternalHtml.current) {
      if (editorRef.current.innerHTML !== valueHtml) {
        editorRef.current.innerHTML = valueHtml || '';
      }
      lastExternalHtml.current = valueHtml;
    }
  }, [valueHtml]);

  useEffect(() => {
    if (editorRef.current && valueHtml && !editorRef.current.innerHTML) {
      editorRef.current.innerHTML = valueHtml;
    }
  }, []);

  const exec = (cmd: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false);
    if (editorRef.current) {
      const html = editorRef.current.innerHTML;
      lastExternalHtml.current = html;
      onChange(html, htmlToPlain(html));
    }
  };

  return (
    <div className="border border-slate-200 rounded-xl overflow-hidden bg-white focus-within:ring-2 focus-within:ring-indigo-500">
      <div className="flex items-center gap-1 px-2.5 py-1.5 bg-slate-50 border-b border-slate-200">
        <button
          type="button"
          onClick={() => exec('bold')}
          title="Bold"
          className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
        >
          <Bold className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => exec('italic')}
          title="Italic"
          className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
        >
          <Italic className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => exec('insertUnorderedList')}
          title="Bullet List"
          className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
        >
          <List className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => exec('insertOrderedList')}
          title="Numbered List"
          className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
        >
          <ListOrdered className="w-3.5 h-3.5" />
        </button>
        <span className="ml-auto text-[10px] text-slate-400">
          Multi-paragraph rich text
        </span>
      </div>
      <div
        ref={editorRef}
        role="textbox"
        aria-label={ariaLabel}
        aria-multiline="true"
        contentEditable
        suppressContentEditableWarning
        data-placeholder={placeholder}
        onInput={() => {
          if (!editorRef.current) return;
          const html = editorRef.current.innerHTML;
          lastExternalHtml.current = html;
          onChange(html, htmlToPlain(html));
        }}
        className={`p-3 text-xs text-slate-800 leading-relaxed outline-none prose prose-sm max-w-none empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400 ${minHeightClass}`}
      />
    </div>
  );
}

export function VisualEvidenceRenderer({
  visual,
}: {
  visual: DeliverableVisualEvidence;
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const isImage =
    visual.mimeType?.startsWith('image/') ||
    /\.(png|jpg|jpeg|webp|gif|svg)$/i.test(visual.fileName || '');

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    if (visual.localUrl && isImage) {
      fetchEvidenceFileBlobUrl(visual.localUrl)
        .then((u) => {
          if (active) {
            createdUrl = u;
            setBlobUrl(u);
          } else {
            URL.revokeObjectURL(u);
          }
        })
        .catch(() => {
          if (active) setLoadErr('Preview requires authenticated session.');
        });
    }
    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [visual.localUrl, isImage]);

  const handleDownloadLocal = async () => {
    if (!visual.localUrl) return;
    try {
      const url = await fetchEvidenceFileBlobUrl(visual.localUrl);
      const a = document.createElement('a');
      a.href = url;
      a.download = visual.fileName || visual.title || 'evidence';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch {
      setLoadErr('Download failed.');
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <div className="px-3.5 py-2 bg-slate-900 text-white flex items-center justify-between gap-2 text-[11px]">
        <span className="font-bold uppercase tracking-wider text-amber-400">
          {visual.kind}
        </span>
        <span className="font-medium truncate">{visual.title}</span>
      </div>

      <div className="p-3.5 space-y-2.5 text-xs">
        {visual.tableData && (
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left text-[11px]">
              <thead className="bg-slate-50 text-slate-700 font-semibold">
                <tr>
                  {visual.tableData.headers.map((h, i) => (
                    <th key={i} className="px-2.5 py-1.5 border-b border-slate-200">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visual.tableData.rows.map((row, rIdx) => (
                  <tr key={rIdx}>
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="px-2.5 py-1.5 text-slate-700">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {visual.chartConfig && visual.chartConfig.labels.length > 0 && (
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {visual.chartConfig.chartType === 'line' ? (
                <LineChart
                  data={visual.chartConfig.labels.map((lbl, idx) => ({
                    name: lbl,
                    value: visual.chartConfig!.values[idx] ?? 0,
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="value" stroke="#4f46e5" strokeWidth={2.5} />
                </LineChart>
              ) : visual.chartConfig.chartType === 'pie' ? (
                <PieChart>
                  <Pie
                    data={visual.chartConfig.labels.map((lbl, idx) => ({
                      name: lbl,
                      value: visual.chartConfig!.values[idx] ?? 0,
                    }))}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={55}
                    label
                  >
                    {visual.chartConfig.labels.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              ) : (
                <BarChart
                  data={visual.chartConfig.labels.map((lbl, idx) => ({
                    name: lbl,
                    value: visual.chartConfig!.values[idx] ?? 0,
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        )}

        {visual.diagramText && (
          <pre className="p-3 rounded-lg bg-slate-50 border border-slate-200 font-mono text-[11px] text-slate-800 whitespace-pre-wrap">
            {visual.diagramText}
          </pre>
        )}

        {isImage && blobUrl && (
          <img
            src={blobUrl}
            alt={visual.title}
            className="max-h-56 w-auto rounded-lg border border-slate-200 object-contain mx-auto"
          />
        )}

        {!isImage && visual.localUrl && (
          <button
            type="button"
            onClick={handleDownloadLocal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium"
          >
            <FileText className="w-3.5 h-3.5 text-indigo-600" />
            {visual.fileName || 'Download Supporting Document'}
          </button>
        )}

        {loadErr && <p className="text-[11px] text-amber-700">{loadErr}</p>}

        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
          <span>
            <strong>Source:</strong> {visual.sourceAttribution}
          </span>
          <div className="flex items-center gap-2">
            {visual.driveLink && (
              <a
                href={visual.driveLink}
                target="_blank"
                rel="noreferrer"
                className="text-indigo-600 hover:underline inline-flex items-center gap-1"
              >
                Drive <ExternalLink className="w-3 h-3" />
              </a>
            )}
            {visual.externalUrl && (
              <a
                href={visual.externalUrl}
                target="_blank"
                rel="noreferrer"
                className="text-indigo-600 hover:underline inline-flex items-center gap-1"
              >
                Link <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function TableBuilderModal({
  open,
  onClose,
  onInsert,
}: {
  open: boolean;
  onClose: () => void;
  onInsert: (visual: DeliverableVisualEvidence) => void;
}) {
  const [title, setTitle] = useState('Research Comparison Table');
  const [sourceAttribution, setSourceAttribution] = useState('');
  const [headers, setHeaders] = useState<string[]>(['Metric / Dimension', 'Baseline', 'Observed']);
  const [rows, setRows] = useState<string[][]>([
    ['Sample Size', '0', '25'],
    ['Conversion / Pass Rate', '12%', '28%'],
  ]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceAttribution.trim()) return;
    onInsert({
      id: `vis-${Date.now()}`,
      kind: 'Table',
      title: title.trim() || 'Data Table',
      sourceAttribution: sourceAttribution.trim(),
      tableData: { headers, rows },
      createdAt: new Date().toISOString(),
    });
    onClose();
  };

  return (
    <Modal open={open} title="Insert Structured Table (Section 03)" onClose={onClose}>
      <form onSubmit={handleSave} className="space-y-3 text-xs">
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Table Title *</label>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg"
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-700">Columns &amp; Rows</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setHeaders([...headers, `Col ${headers.length + 1}`]);
                  setRows(rows.map((r) => [...r, '']));
                }}
                className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-[11px]"
              >
                + Col
              </button>
              <button
                type="button"
                onClick={() => setRows([...rows, headers.map(() => '')])}
                className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-[11px]"
              >
                + Row
              </button>
            </div>
          </div>
          <div className="overflow-x-auto border border-slate-200 rounded-lg p-2 space-y-1.5">
            <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${headers.length}, minmax(80px, 1fr))` }}>
              {headers.map((h, i) => (
                <input
                  key={i}
                  value={h}
                  onChange={(e) => {
                    const next = [...headers];
                    next[i] = e.target.value;
                    setHeaders(next);
                  }}
                  className="px-2 py-1 bg-slate-100 font-semibold border border-slate-200 rounded"
                />
              ))}
            </div>
            {rows.map((r, rIdx) => (
              <div
                key={rIdx}
                className="grid gap-1.5"
                style={{ gridTemplateColumns: `repeat(${headers.length}, minmax(80px, 1fr))` }}
              >
                {r.map((cell, cIdx) => (
                  <input
                    key={cIdx}
                    value={cell}
                    onChange={(e) => {
                      const next = rows.map((row) => [...row]);
                      next[rIdx][cIdx] = e.target.value;
                      setRows(next);
                    }}
                    className="px-2 py-1 border border-slate-200 rounded"
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">
            Source Attribution (Required) *
          </label>
          <input
            required
            value={sourceAttribution}
            onChange={(e) => setSourceAttribution(e.target.value)}
            placeholder="e.g. Delhi NCR User Survey v1 (05-Dec-2026)"
            className="w-full px-3 py-2 border border-slate-200 rounded-lg"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-3.5 py-2 border border-slate-200 rounded-lg">
            Cancel
          </button>
          <button type="submit" className="px-4 py-2 bg-indigo-600 text-white rounded-lg font-medium">
            Insert Table
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function ChartBuilderModal({
  open,
  onClose,
  onInsert,
}: {
  open: boolean;
  onClose: () => void;
  onInsert: (visual: DeliverableVisualEvidence) => void;
}) {
  const [kind, setKind] = useState<'Chart' | 'Plot or Graph'>('Chart');
  const [chartType, setChartType] = useState<'bar' | 'line' | 'pie'>('bar');
  const [title, setTitle] = useState('Funnel & Impact Plot');
  const [labelsText, setLabelsText] = useState('Week 1, Week 2, Week 3, Week 4');
  const [valuesText, setValuesText] = useState('12, 19, 27, 34');
  const [sourceAttribution, setSourceAttribution] = useState('');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceAttribution.trim()) return;
    const labels = labelsText.split(',').map((s) => s.trim()).filter(Boolean);
    const values = valuesText.split(',').map((s) => Number(s.trim()) || 0);
    onInsert({
      id: `vis-${Date.now()}`,
      kind,
      title: title.trim() || 'Data Chart',
      sourceAttribution: sourceAttribution.trim(),
      chartConfig: { chartType, labels, values },
      createdAt: new Date().toISOString(),
    });
    onClose();
  };

  return (
    <Modal open={open} title="Insert Chart or Plot (Section 03)" onClose={onClose}>
      <form onSubmit={handleSave} className="space-y-3 text-xs">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Visual Frame</label>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as 'Chart' | 'Plot or Graph')}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            >
              <option value="Chart">Chart</option>
              <option value="Plot or Graph">Plot or Graph</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Chart Type</label>
            <select
              value={chartType}
              onChange={(e) => setChartType(e.target.value as 'bar' | 'line' | 'pie')}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            >
              <option value="bar">Bar Chart</option>
              <option value="line">Line Plot</option>
              <option value="pie">Pie Breakdown</option>
            </select>
          </div>
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Title *</label>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg"
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Labels (comma-separated) *</label>
          <input
            required
            value={labelsText}
            onChange={(e) => setLabelsText(e.target.value)}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg"
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Numeric Values (comma-separated) *</label>
          <input
            required
            value={valuesText}
            onChange={(e) => setValuesText(e.target.value)}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg"
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Source Attribution (Required) *</label>
          <input
            required
            value={sourceAttribution}
            onChange={(e) => setSourceAttribution(e.target.value)}
            placeholder="e.g. Staging Analytics Log / Competitor Pricing Sheet"
            className="w-full px-3 py-2 border border-slate-200 rounded-lg"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-3.5 py-2 border border-slate-200 rounded-lg">
            Cancel
          </button>
          <button type="submit" className="px-4 py-2 bg-indigo-600 text-white rounded-lg font-medium">
            Insert Chart
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function DeliverablePreviewModal({
  report,
  open,
  onClose,
}: {
  report: DailyDeliverableReport | null;
  open: boolean;
  onClose: () => void;
}) {
  if (!report) return null;
  const s = report.sections;

  return (
    <div className={`${open ? 'fixed' : 'hidden'} inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4`}>
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 bg-black text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <RelookaLogo size="md" variant="dark" />
            <div className="border-l border-slate-700 pl-4 text-xs">
              <p className="font-bold text-amber-400 tracking-wider uppercase">
                DAILY RESEARCH &amp; DELIVERABLES ENTRY • {report.submissionCode}
              </p>
              <p className="text-slate-300 mt-0.5">
                NAME: <strong className="text-white">{report.employeeName}</strong> ({report.employeeCode}) • DATE:{' '}
                <strong className="text-white">{report.reportingDate} (IST)</strong>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium"
          >
            Close Preview
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 bg-slate-50 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-3.5 rounded-xl border border-slate-200">
            <div>
              <span className="text-slate-500">Work Association:</span>{' '}
              <strong className="text-slate-900">
                {report.workAssociationType} —{' '}
                {report.linkedTaskTitle || report.linkedKpiTitle || report.projectName || report.unplannedExplanation || 'General'}
              </strong>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone="indigo">v{report.currentVersion || 1}</Badge>
              <Badge
                tone={
                  report.status === 'Approved'
                    ? 'emerald'
                    : report.status === 'Returned for Revision' || report.status === 'Additional Info Requested'
                    ? 'rose'
                    : 'amber'
                }
              >
                {report.status}
              </Badge>
            </div>
          </div>

          {[
            {
              num: '01',
              title: 'THE PROBLEM',
              subtitle: 'The problem statement you intend to solve for the day',
              body: (
                <div className="space-y-2">
                  {s.section01Problem.notApplicableReason ? (
                    <p className="italic text-slate-600">N/A: {s.section01Problem.notApplicableReason}</p>
                  ) : (
                    <>
                      <div dangerouslySetInnerHTML={{ __html: s.section01Problem.narrativeHtml }} className="prose prose-sm max-w-none" />
                      <div className="grid sm:grid-cols-2 gap-2 pt-2 text-[11px]">
                        {s.section01Problem.whoIsAffected && <p><strong>Who is affected:</strong> {s.section01Problem.whoIsAffected}</p>}
                        {s.section01Problem.whatIsGoingWrong && <p><strong>What is going wrong:</strong> {s.section01Problem.whatIsGoingWrong}</p>}
                        {s.section01Problem.whyItMattersNow && <p><strong>Why it matters now:</strong> {s.section01Problem.whyItMattersNow}</p>}
                        {s.section01Problem.workUndertaken && <p><strong>Work undertaken:</strong> {s.section01Problem.workUndertaken}</p>}
                      </div>
                    </>
                  )}
                </div>
              ),
            },
            {
              num: '02',
              title: 'SOLUTION HYPOTHESIS',
              subtitle: 'What you feel is the solution',
              body: (
                <div className="space-y-2">
                  {s.section02Hypothesis.ifWeDoX && (
                    <p className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 font-medium">
                      If we do <strong>{s.section02Hypothesis.ifWeDoX}</strong>, then{' '}
                      <strong>{s.section02Hypothesis.thenYWillHappen}</strong>, because{' '}
                      <strong>{s.section02Hypothesis.becauseZ}</strong>.
                    </p>
                  )}
                  <div dangerouslySetInnerHTML={{ __html: s.section02Hypothesis.narrativeHtml }} className="prose prose-sm max-w-none" />
                </div>
              ),
            },
            {
              num: '03',
              title: 'DATA AND SOURCES',
              subtitle: 'Data from the sources you have researched on',
              body: (
                <div className="space-y-3">
                  <div dangerouslySetInnerHTML={{ __html: s.section03DataAndSources.narrativeHtml }} className="prose prose-sm max-w-none" />
                  {s.section03DataAndSources.sources.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="font-semibold text-slate-700">Cited Sources:</p>
                      {s.section03DataAndSources.sources.map((src) => (
                        <div key={src.id} className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                          <p className="font-semibold text-slate-900">{src.factOrMetric}</p>
                          <p className="text-[11px] text-slate-600">
                            {src.sourceName} • {src.dateAccessedOrPublished} •{' '}
                            <a href={src.sourceLink} target="_blank" rel="noreferrer" className="text-indigo-600 underline">
                              {src.sourceLink}
                            </a>
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                  {s.section03DataAndSources.visuals.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {s.section03DataAndSources.visuals.map((v) => (
                        <VisualEvidenceRenderer key={v.id} visual={v} />
                      ))}
                    </div>
                  )}
                </div>
              ),
            },
            {
              num: '04',
              title: 'CONCLUSION',
              subtitle: 'Conclusion from the data',
              body: (
                <div className="space-y-2">
                  <div dangerouslySetInnerHTML={{ __html: s.section04Conclusion.narrativeHtml }} className="prose prose-sm max-w-none" />
                  {s.section04Conclusion.findingsIndication && <p><strong>Findings indicate:</strong> {s.section04Conclusion.findingsIndication}</p>}
                  {s.section04Conclusion.significance && <p><strong>Significance:</strong> {s.section04Conclusion.significance}</p>}
                </div>
              ),
            },
            {
              num: '05',
              title: 'ARGUMENTS FOR AND AGAINST',
              subtitle: 'Arguments to prove or disprove the solution hypothesis',
              body: (
                <div className="space-y-2.5">
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div className="p-3 rounded-lg bg-emerald-50/60 border border-emerald-200">
                      <p className="font-bold text-emerald-900 mb-1">Supporting Hypothesis</p>
                      <div dangerouslySetInnerHTML={{ __html: s.section05Arguments.supportingHtml }} />
                    </div>
                    <div className="p-3 rounded-lg bg-rose-50/60 border border-rose-200">
                      <p className="font-bold text-rose-900 mb-1">Challenging Hypothesis</p>
                      <div dangerouslySetInnerHTML={{ __html: s.section05Arguments.challengingHtml }} />
                    </div>
                  </div>
                  <p className="p-2.5 rounded-lg bg-slate-100 border border-slate-200">
                    <strong>Final Verdict:</strong>{' '}
                    <Badge tone={s.section05Arguments.verdict === 'Proved' ? 'emerald' : s.section05Arguments.verdict === 'Disproved' ? 'rose' : 'amber'}>
                      {s.section05Arguments.verdict || 'Unselected'}
                    </Badge>{' '}
                    — {s.section05Arguments.verdictExplanation}
                  </p>
                </div>
              ),
            },
            {
              num: '06',
              title: 'UPCOMING IMPACTS',
              subtitle: 'Upcoming set of impacts that your solution would make',
              body: (
                <div className="space-y-2">
                  <div dangerouslySetInnerHTML={{ __html: s.section06UpcomingImpacts.narrativeHtml }} className="prose prose-sm max-w-none" />
                  <div className="grid sm:grid-cols-2 gap-2 text-[11px]">
                    {s.section06UpcomingImpacts.customersImpact && <p><strong>Customers:</strong> {s.section06UpcomingImpacts.customersImpact}</p>}
                    {s.section06UpcomingImpacts.lendersImpact && <p><strong>Lenders:</strong> {s.section06UpcomingImpacts.lendersImpact}</p>}
                    {s.section06UpcomingImpacts.operationsImpact && <p><strong>Operations:</strong> {s.section06UpcomingImpacts.operationsImpact}</p>}
                    {s.section06UpcomingImpacts.businessPerformanceImpact && <p><strong>Business:</strong> {s.section06UpcomingImpacts.businessPerformanceImpact}</p>}
                    {s.section06UpcomingImpacts.expectedImpactDate && <p><strong>Expected Impact Date:</strong> {s.section06UpcomingImpacts.expectedImpactDate}</p>}
                    {s.section06UpcomingImpacts.alreadyAchievedNote && <p><strong>Already Achieved (vs Expected):</strong> {s.section06UpcomingImpacts.alreadyAchievedNote}</p>}
                  </div>
                </div>
              ),
            },
            {
              num: '07',
              title: 'IMMEDIATE HELP NEEDED',
              subtitle: 'What immediate help you need and from whom',
              body: s.section07ImmediateHelpNeeded.noHelpNeeded ? (
                <p className="text-slate-600">No immediate help needed today.</p>
              ) : (
                <div className="space-y-1.5">
                  <p><strong>Assistance Required:</strong> {s.section07ImmediateHelpNeeded.assistanceRequired}</p>
                  <p><strong>Requested From:</strong> {s.section07ImmediateHelpNeeded.requestedRecipientName} • <strong>Deadline:</strong> {s.section07ImmediateHelpNeeded.requiredDeadline || 'ASAP'}</p>
                  {s.section07ImmediateHelpNeeded.alreadyTried && <p><strong>Already Tried:</strong> {s.section07ImmediateHelpNeeded.alreadyTried}</p>}
                  {s.section07ImmediateHelpNeeded.consequenceIfNotReceived && <p><strong>Consequence:</strong> {s.section07ImmediateHelpNeeded.consequenceIfNotReceived}</p>}
                </div>
              ),
            },
          ].map((sec) => (
            <Card key={sec.num} className="p-4 border-l-4 border-l-amber-500">
              <div className="flex items-center gap-3 mb-2">
                <span className="text-xl font-black text-amber-500">{sec.num}</span>
                <div>
                  <h4 className="font-bold text-slate-900 tracking-wide">{sec.title}</h4>
                  <p className="text-[11px] text-slate-500">{sec.subtitle}</p>
                </div>
              </div>
              {sec.body}
            </Card>
          ))}

          {report.aiReview && (
            <Card className="p-4 bg-indigo-50/40 border-indigo-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-indigo-950 flex items-center gap-1.5">
                  <Bot className="w-4 h-4 text-indigo-600" /> AI Review Assessment ({report.aiReview.completenessScore}%)
                </span>
                <Badge tone="amber">Human Approval Required</Badge>
              </div>
              <p className="text-slate-700">{report.aiReview.completenessAssessment}</p>
              {report.aiReview.missingInformation.length > 0 && (
                <div className="text-amber-900">
                  <strong>Missing Info:</strong> {report.aiReview.missingInformation.join(' • ')}
                </div>
              )}
              {report.aiReview.duplicateOrContradictionWarnings.length > 0 && (
                <div className="text-rose-800 flex items-start gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{report.aiReview.duplicateOrContradictionWarnings.join(' • ')}</span>
                </div>
              )}
            </Card>
          )}
        </div>

        <div className="px-6 py-2.5 bg-black text-[10px] tracking-wider text-slate-400 flex items-center justify-between">
          <span>RELOOKA | DAILY RESEARCH ENTRY | SYNCS TO REMS GOOGLE SHEETS TRACKER</span>
          <span>{report.driveReference?.folderPath}</span>
        </div>
      </div>
    </div>
  );
}
