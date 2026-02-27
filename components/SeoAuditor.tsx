'use client';

import { useState } from 'react';
import { Globe, AlertCircle, CheckCircle2, ArrowRight, BarChart3, FileText, ShieldCheck, Zap } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleGenAI } from "@google/genai";
import Markdown from 'react-markdown';

interface PageResult {
  url: string;
  title: string;
  description: string;
  hasH1: boolean;
  imagesMissingAlt: number;
  issues: string[];
}

interface AuditData {
  url: string;
  totalPages: number;
  pagesWithTitle: number;
  pagesMissingTitle: number;
  pages: PageResult[];
  technical: {
    hasRobots: boolean;
    hasSitemap: boolean;
  };
}

export default function SeoAuditor() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [auditData, setAuditData] = useState<AuditData | null>(null);
  const [aiReport, setAiReport] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const runAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url) return;

    setLoading(true);
    setError(null);
    setAuditData(null);
    setAiReport('');

    try {
      const res = await fetch(`/api/audit?url=${encodeURIComponent(url)}`);
      const data = await res.json();

      if (!res.ok) throw new Error(data.error || 'Failed to audit');

      setAuditData(data);
      generateAiReport(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const generateAiReport = async (data: AuditData) => {
    const apiKey = process.env.NEXT_PUBLIC_GEMINI_API_KEY;
    if (!apiKey) {
      setAiReport('Gemini API key is missing. Please configure NEXT_PUBLIC_GEMINI_API_KEY in your environment.');
      return;
    }

    try {
      const ai = new GoogleGenAI({ apiKey });
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Perform a professional multi-page SEO audit based on the following crawl data for the website: ${data.url}.
        
        Summary:
        - Total Pages Crawled: ${data.totalPages}
        - Pages with Title: ${data.pagesWithTitle}
        - Pages Missing Title: ${data.pagesMissingTitle}
        - Technical: Robots.txt: ${data.technical.hasRobots}, Sitemap: ${data.technical.hasSitemap}

        Detailed Page Data:
        ${data.pages.map(p => `- URL: ${p.url}\n  Title: ${p.title || 'MISSING'}\n  Issues: ${p.issues.join(', ')}`).join('\n')}

        Please provide:
        1. An overall site-wide SEO health score (0-100).
        2. Analysis of the most common issues across the site.
        3. A summary of optimization opportunities.
        4. Actionable advice for the webmaster.
        
        Format the output in clean Markdown with clear sections.`,
      });

      setAiReport(response.text || 'No report generated.');
    } catch (err) {
      console.error('AI Report Error:', err);
      setAiReport('Failed to generate AI report. Please review the raw data below.');
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-12">
      <header className="text-center mb-12">
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-100 text-indigo-700 text-sm font-medium mb-4"
        >
          <Zap size={14} />
          <span>Multi-Page SEO Intelligence</span>
        </motion.div>
        <h1 className="text-5xl font-bold tracking-tight text-slate-900 mb-4">
          SEO Auditor <span className="text-indigo-600">Pro</span>
        </h1>
        <p className="text-lg text-slate-600 max-w-2xl mx-auto">
          Crawl your entire site (up to 15 pages) and get a detailed page-by-page report on errors, missing elements, and optimization opportunities.
        </p>
      </header>

      <div className="max-w-2xl mx-auto mb-16">
        <form onSubmit={runAudit} className="relative group">
          <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none text-slate-400 group-focus-within:text-indigo-500 transition-colors">
            <Globe size={20} />
          </div>
          <input
            type="text"
            placeholder="Enter website URL (e.g., example.com)"
            className="w-full pl-12 pr-40 py-4 bg-white border border-slate-200 rounded-2xl shadow-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all text-lg"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <div className="absolute right-2 inset-y-2 flex gap-2">
            {url && (
              <button
                type="button"
                onClick={() => setUrl('')}
                className="px-3 text-slate-400 hover:text-slate-600 transition-colors"
              >
                Clear
              </button>
            )}
            <button
              type="submit"
              disabled={loading}
              className="px-6 bg-indigo-600 text-white rounded-xl font-semibold hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-2"
            >
              {loading ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  Analyze
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </div>
        </form>
        {error && (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-4 p-4 bg-red-50 border border-red-100 text-red-700 rounded-xl flex items-center gap-3"
          >
            <AlertCircle size={20} />
            <p className="text-sm font-medium">{error}</p>
          </motion.div>
        )}
      </div>

      <AnimatePresence>
        {auditData && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="space-y-8"
          >
            {/* Summary Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard 
                icon={<FileText className="text-blue-500" />} 
                label="Total Pages" 
                value={`${auditData.totalPages}`} 
                status="neutral"
              />
              <StatCard 
                icon={<CheckCircle2 className="text-emerald-500" />} 
                label="Title Tags" 
                value={`${auditData.pagesWithTitle} Found`} 
                subValue={`${auditData.pagesMissingTitle} missing`}
                status={auditData.pagesMissingTitle === 0 ? 'success' : 'warning'}
              />
              <StatCard 
                icon={<ShieldCheck className="text-indigo-500" />} 
                label="Technical" 
                value={auditData.technical.hasRobots && auditData.technical.hasSitemap ? 'Healthy' : 'Needs Work'} 
                status={auditData.technical.hasRobots && auditData.technical.hasSitemap ? 'success' : 'warning'}
              />
              <StatCard 
                icon={<BarChart3 className="text-purple-500" />} 
                label="Overall Health" 
                value={auditData.pagesMissingTitle > 0 ? 'Action Required' : 'Good'} 
                status={auditData.pagesMissingTitle === 0 ? 'success' : 'warning'}
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Detailed Analysis */}
              <div className="lg:col-span-2 space-y-6">
                <section className="bg-white p-8 rounded-3xl border border-slate-100 shadow-sm">
                  <h2 className="text-2xl font-bold mb-6 flex items-center gap-2">
                    <BarChart3 className="text-indigo-600" />
                    AI Site-Wide Report
                  </h2>
                  {aiReport ? (
                    <div className="prose prose-slate max-w-none prose-headings:font-bold prose-h1:text-3xl prose-h2:text-2xl prose-h3:text-xl prose-p:text-slate-600 prose-li:text-slate-600 prose-strong:text-slate-900">
                      <Markdown>{aiReport}</Markdown>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-12 text-slate-400">
                      <div className="w-8 h-8 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin mb-4" />
                      <p>Generating AI insights...</p>
                    </div>
                  )}
                </section>

                <section className="bg-white p-8 rounded-3xl border border-slate-100 shadow-sm">
                  <h2 className="text-2xl font-bold mb-6">Page-by-Page Report</h2>
                  <div className="space-y-6">
                    {auditData.pages.map((page, idx) => (
                      <div key={idx} className="p-6 bg-slate-50 rounded-2xl border border-slate-100">
                        <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
                          <div className="flex-grow min-w-0">
                            <h3 className="font-bold text-slate-900 truncate" title={page.url}>{page.url}</h3>
                            <p className="text-sm text-slate-500 mt-1 italic">{page.title || 'No Title Tag Found'}</p>
                          </div>
                          <div className="flex gap-2">
                            {page.issues.length === 0 ? (
                              <span className="px-3 py-1 bg-emerald-100 text-emerald-700 text-xs font-bold rounded-full">Optimal</span>
                            ) : (
                              <span className="px-3 py-1 bg-amber-100 text-amber-700 text-xs font-bold rounded-full">{page.issues.length} Issues</span>
                            )}
                          </div>
                        </div>
                        
                        {page.issues.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Identified Issues</p>
                            <ul className="grid grid-cols-1 md:grid-cols-2 gap-2">
                              {page.issues.map((issue, i) => (
                                <li key={i} className="flex items-center gap-2 text-sm text-slate-600">
                                  <AlertCircle size={14} className="text-amber-500 flex-shrink-0" />
                                  {issue}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              {/* Sidebar Info */}
              <div className="space-y-6">
                <section className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
                  <h3 className="font-bold text-lg mb-4">Technical SEO</h3>
                  <ul className="space-y-3">
                    <TechItem label="Robots.txt" present={auditData.technical.hasRobots} />
                    <TechItem label="XML Sitemap" present={auditData.technical.hasSitemap} />
                  </ul>
                </section>

                <div className="bg-indigo-600 p-6 rounded-3xl text-white">
                  <h3 className="font-bold text-lg mb-2">Multi-Page Analysis</h3>
                  <p className="text-indigo-100 text-sm mb-4">
                    We crawled {auditData.totalPages} internal pages to identify site-wide patterns and inconsistencies.
                  </p>
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs">
                      <span>Title Health</span>
                      <span>{Math.round((auditData.pagesWithTitle / auditData.totalPages) * 100)}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-indigo-400/30 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-white rounded-full transition-all duration-1000" 
                        style={{ width: `${(auditData.pagesWithTitle / auditData.totalPages) * 100}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function StatCard({ icon, label, value, subValue, status }: { icon: React.ReactNode, label: string, value: string, subValue?: string, status: 'success' | 'warning' | 'neutral' }) {
  return (
    <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <div className="p-2 bg-slate-50 rounded-xl">{icon}</div>
        {status !== 'neutral' && (
          status === 'success' ? <CheckCircle2 className="text-emerald-500" size={18} /> : <AlertCircle className="text-amber-500" size={18} />
        )}
      </div>
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <h4 className="text-xl font-bold text-slate-900 mt-1">{value}</h4>
      {subValue && <p className="text-xs text-slate-400 mt-1">{subValue}</p>}
    </div>
  );
}

function TechItem({ label, present }: { label: string, present: boolean }) {
  return (
    <li className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
      <span className="text-sm text-slate-600">{label}</span>
      {present ? (
        <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 text-[10px] font-bold uppercase rounded">Found</span>
      ) : (
        <span className="px-2 py-0.5 bg-red-100 text-red-700 text-[10px] font-bold uppercase rounded">Missing</span>
      )}
    </li>
  );
}
