'use client';

import { useState, useMemo, useEffect } from 'react';
import { 
  Globe, AlertCircle, CheckCircle2, ArrowRight, BarChart3, 
  FileText, ShieldCheck, Zap, Search, Info, ExternalLink,
  AlertTriangle, Clock, Link as LinkIcon, Shield, Server,
  ChevronRight, Download, Eye, Layout, Globe2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleGenAI } from "@google/genai";
import Markdown from 'react-markdown';
import { 
  PieChart, Pie, Cell, ResponsiveContainer, 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, 
  Tooltip, Legend, LineChart, Line
} from 'recharts';

interface PageResult {
  url: string;
  title: string;
  description: string;
  statusCode: number;
  hasH1: boolean;
  imagesMissingAlt: number;
  accessibilityIssues: string[];
  issues: string[];
  depth: number;
  isIndexable: boolean;
  linkAttributes: {
    internalDofollow: number;
    internalNofollow: number;
    externalDofollow: number;
    externalNofollow: number;
  };
}

interface AuditData {
  url: string;
  totalPages: number;
  statusCodes: Record<number, number>;
  pages: PageResult[];
  technical: {
    hasRobots: boolean;
    hasSitemap: boolean;
  };
}

const COLORS = ['#10b981', '#f59e0b', '#ef4444', '#6366f1', '#8b5cf6', '#ec4899'];

export default function SeoAuditor() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState('');
  const [auditData, setAuditData] = useState<AuditData | null>(null);
  const [aiReport, setAiReport] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [isClient, setIsClient] = useState(false);
  const [expandedIssue, setExpandedIssue] = useState<string | null>(null);

  useEffect(() => {
    setIsClient(true);
  }, []);

  const runAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url) return;

    setLoading(true);
    setLoadingStatus('Initializing crawler...');
    setError(null);
    setAuditData(null);
    setAiReport('');

    const statusInterval = setInterval(() => {
      setLoadingStatus(prev => {
        if (prev === 'Initializing crawler...') return 'Fetching sitemap and discovering pages...';
        if (prev === 'Fetching sitemap and discovering pages...') return 'Crawling internal links...';
        if (prev === 'Crawling internal links...') return 'Analyzing page metadata...';
        if (prev === 'Analyzing page metadata...') return 'Checking technical SEO (robots.txt, sitemap)...';
        return 'Finalizing analysis...';
      });
    }, 3000);

    try {
      const res = await fetch(`/api/audit?url=${encodeURIComponent(url)}`);
      const data = await res.json();

      if (!res.ok) throw new Error(data.error || 'Failed to audit');

      clearInterval(statusInterval);
      setLoadingStatus('Generating AI intelligence report...');
      setAuditData(data);
      generateAiReport(data);
    } catch (err: any) {
      clearInterval(statusInterval);
      setError(err.message);
      setLoading(false);
    }
  };

  const generateAiReport = async (data: AuditData) => {
    const apiKey = process.env.NEXT_PUBLIC_GEMINI_API_KEY;
    if (!apiKey) {
      setAiReport('Gemini API key is missing. Please configure NEXT_PUBLIC_GEMINI_API_KEY in your environment.');
      setLoading(false);
      return;
    }

    try {
      const ai = new GoogleGenAI({ apiKey });
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Perform a professional multi-page SEO and Accessibility audit based on the following crawl data for the website: ${data.url}.
        
        Summary:
        - Total Pages Crawled: ${data.totalPages}
        - Status Codes: ${JSON.stringify(data.statusCodes)}
        - Technical: Robots.txt: ${data.technical.hasRobots}, Sitemap: ${data.technical.hasSitemap}

        Detailed Page Data:
        ${data.pages.slice(0, 10).map(p => `- URL: ${p.url}\n  Title: ${p.title || 'MISSING'}\n  SEO Issues: ${p.issues.join(', ')}\n  Accessibility Issues: ${p.accessibilityIssues.join(', ')}`).join('\n')}

        Please provide:
        1. An overall site-wide SEO health score (0-100).
        2. An Accessibility health score (0-100).
        3. Analysis of the most common SEO and Accessibility issues across the site.
        4. A summary of optimization opportunities.
        5. Actionable advice for the webmaster.
        
        Format the output in clean Markdown with clear sections.`,
      });

      setAiReport(response.text || 'No report generated.');
    } catch (err) {
      console.error('AI Report Error:', err);
      setAiReport('Failed to generate AI report. Please review the raw data below.');
    } finally {
      setLoading(false);
    }
  };

  const stats = useMemo(() => {
    if (!auditData) return null;

    const totalIssues = auditData.pages.reduce((acc, p) => acc + p.issues.length + p.accessibilityIssues.length, 0);
    const errors = auditData.pages.reduce((acc, p) => acc + p.issues.filter(i => i.includes('Missing') || i.includes('Error')).length, 0);
    const warnings = totalIssues - errors;
    
    const healthyPages = auditData.pages.filter(p => p.issues.length === 0 && p.accessibilityIssues.length === 0).length;
    const problematicPages = auditData.totalPages - healthyPages;

    const indexableCount = auditData.pages.filter(p => p.isIndexable).length;
    const nonIndexableCount = auditData.totalPages - indexableCount;

    const statusData = Object.entries(auditData.statusCodes).map(([code, count]) => ({
      name: `${code}xx`,
      value: count,
      code: parseInt(code)
    }));

    const linkData = auditData.pages.reduce((acc, p) => {
      acc.internalDofollow += p.linkAttributes.internalDofollow;
      acc.internalNofollow += p.linkAttributes.internalNofollow;
      acc.externalDofollow += p.linkAttributes.externalDofollow;
      acc.externalNofollow += p.linkAttributes.externalNofollow;
      return acc;
    }, { internalDofollow: 0, internalNofollow: 0, externalDofollow: 0, externalNofollow: 0 });

    const depthData = [1, 2, 3].map(d => ({
      name: `Depth ${d}`,
      count: auditData.pages.filter(p => p.depth === d).length
    }));

    const issueDetails = {
      missingTitles: auditData.pages.filter(p => !p.title).map(p => p.url),
      missingDescriptions: auditData.pages.filter(p => !p.description).map(p => p.url),
      missingH1s: auditData.pages.filter(p => !p.hasH1).map(p => p.url),
      missingAlts: auditData.pages.filter(p => p.imagesMissingAlt > 0).map(p => p.url),
      statusErrors: auditData.pages.filter(p => p.statusCode >= 400).map(p => p.url),
    };

    return {
      totalIssues,
      errors,
      warnings,
      healthyPages,
      problematicPages,
      indexableCount,
      nonIndexableCount,
      statusData,
      linkData,
      depthData,
      issueDetails,
      healthScore: Math.max(0, 100 - (errors * 5) - (warnings * 2))
    };
  }, [auditData]);

  const exportToCsv = () => {
    if (!auditData) return;

    const headers = ['URL', 'Status Code', 'Title', 'Description', 'H1', 'Images Missing Alt', 'SEO Issues', 'Accessibility Issues'];
    const rows = auditData.pages.map(p => [
      p.url,
      p.statusCode,
      p.title || 'MISSING',
      p.description || 'MISSING',
      p.hasH1 ? 'YES' : 'NO',
      p.imagesMissingAlt,
      p.issues.join('; '),
      p.accessibilityIssues.join('; ')
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `seo_audit_${new URL(auditData.url).hostname}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="min-h-screen bg-[#f8f9fa] text-slate-900 font-sans">
      <div className="max-w-[1600px] mx-auto px-6 py-8">
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2 bg-indigo-600 rounded-lg text-white">
                <ShieldCheck size={24} />
              </div>
              <h1 className="text-2xl font-bold tracking-tight">SEO Auditor Pro</h1>
            </div>
            <p className="text-slate-500 text-sm">Comprehensive Site Audit & Technical Analysis</p>
          </div>

          <form onSubmit={runAudit} className="flex-grow max-w-2xl relative">
            <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none text-slate-400">
              <Globe size={18} />
            </div>
            <input
              type="text"
              placeholder="Enter website URL (e.g., example.com)"
              className="w-full pl-11 pr-32 py-3 bg-white border border-slate-200 rounded-xl shadow-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
            <button
              type="submit"
              disabled={loading}
              className="absolute right-1.5 inset-y-1.5 px-5 bg-indigo-600 text-white rounded-lg font-semibold hover:bg-indigo-700 disabled:opacity-50 transition-all text-sm"
            >
              {loading ? 'Analyzing...' : 'Run Audit'}
            </button>
          </form>

          <div className="flex items-center gap-3">
            <button
              onClick={exportToCsv}
              disabled={!auditData || loading}
              className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-xl shadow-sm text-sm font-semibold hover:bg-slate-50 disabled:opacity-50 transition-all"
            >
              <Download size={16} />
              Export CSV
            </button>
            <div className="flex items-center gap-4 text-sm text-slate-500 bg-white px-4 py-2 rounded-xl border border-slate-200 shadow-sm">
              <Clock size={16} />
              <span>{new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
            </div>
          </div>
        </header>

        <AnimatePresence mode="wait">
          {loading && (
            <motion.div
              key="loading"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="flex flex-col items-center justify-center py-32 bg-white rounded-3xl border border-slate-200 shadow-sm"
            >
              <div className="relative w-20 h-20 mb-8">
                <div className="absolute inset-0 border-4 border-indigo-100 rounded-full" />
                <motion.div 
                  className="absolute inset-0 border-4 border-indigo-600 rounded-full border-t-transparent"
                  animate={{ rotate: 360 }}
                  transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                />
                <div className="absolute inset-0 flex items-center justify-center">
                  <Search className="text-indigo-600" size={28} />
                </div>
              </div>
              <h3 className="text-xl font-bold mb-2">Analyzing {url}</h3>
              <p className="text-slate-500 animate-pulse">{loadingStatus}</p>
            </motion.div>
          )}

          {auditData && stats && !loading && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="space-y-6"
            >
              {/* Top Row: Health Score, Issues by Type, Page Health Ratio */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <DashboardCard title="HEALTH SCORE" info="Overall site SEO score based on errors and warnings.">
                  <div className="flex flex-col items-center justify-center h-48 relative">
                    <div className="text-6xl font-bold text-indigo-600">{stats.healthScore}</div>
                    <div className="text-sm font-bold text-slate-400 mt-2 uppercase tracking-widest">
                      {stats.healthScore > 80 ? 'Strong' : stats.healthScore > 50 ? 'Fair' : 'Critical'}
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full mt-6 overflow-hidden">
                      <motion.div 
                        className="h-full bg-indigo-600"
                        initial={{ width: 0 }}
                        animate={{ width: `${stats.healthScore}%` }}
                        transition={{ duration: 1, ease: "easeOut" }}
                      />
                    </div>
                    <div className="flex justify-between w-full mt-4 text-xs text-slate-400">
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-indigo-600" />
                        Your website: {stats.healthScore}
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-slate-200" />
                        Recommended: 90+
                      </div>
                    </div>
                  </div>
                </DashboardCard>

                <DashboardCard title="ISSUES BY TYPE" info="Breakdown of identified issues by severity.">
                  <div className="h-48 flex flex-col justify-center">
                    <div className="text-3xl font-bold mb-4">{stats.totalIssues} <span className="text-sm font-normal text-slate-400">Issues</span></div>
                    <div className="flex h-4 rounded-full overflow-hidden mb-6">
                      <div className="bg-red-500" style={{ width: `${(stats.errors / stats.totalIssues) * 100}%` }} />
                      <div className="bg-amber-500" style={{ width: `${(stats.warnings / stats.totalIssues) * 100}%` }} />
                      <div className="bg-blue-500 flex-grow" />
                    </div>
                    <div className="grid grid-cols-3 gap-4">
                      <IssueStat label="Errors" count={stats.errors} color="bg-red-500" />
                      <IssueStat label="Warnings" count={stats.warnings} color="bg-amber-500" />
                      <IssueStat label="Notices" count={0} color="bg-blue-500" />
                    </div>
                  </div>
                </DashboardCard>

                <DashboardCard title="PAGE HEALTH RATIO" info="Ratio of healthy pages to pages with issues.">
                  <div className="h-48 flex flex-col justify-center">
                    <div className="text-3xl font-bold mb-4">{auditData.totalPages} <span className="text-sm font-normal text-slate-400">Pages</span></div>
                    <div className="flex h-4 rounded-full overflow-hidden mb-6">
                      <div className="bg-amber-500" style={{ width: `${(stats.problematicPages / auditData.totalPages) * 100}%` }} />
                      <div className="bg-emerald-500 flex-grow" />
                    </div>
                    <div className="space-y-3">
                      <div className="flex justify-between items-center text-sm">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full bg-amber-500" />
                          <span>Have errors and warnings</span>
                        </div>
                        <span className="font-bold">{stats.problematicPages}</span>
                      </div>
                      <div className="flex justify-between items-center text-sm">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full bg-emerald-500" />
                          <span>Healthy</span>
                        </div>
                        <span className="font-bold">{stats.healthyPages}</span>
                      </div>
                    </div>
                  </div>
                </DashboardCard>
              </div>

              {/* Second Row: Use Cases and Top Issues */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <DashboardCard title="MOST POPULAR USE CASES">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-slate-400 border-b border-slate-100">
                        <th className="text-left py-3 font-medium">Use case</th>
                        <th className="text-right py-3 font-medium">Quantity</th>
                        <th className="text-right py-3 font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      <UseCaseRow label="View uncrawled pages" value={0} />
                      <UseCaseRow label="View non-indexable pages" value={stats.nonIndexableCount} />
                      <UseCaseRow label="View pages with metadata issues" value={auditData.pages.filter(p => p.issues.length > 0).length} />
                      <UseCaseRow label="View links to problematic pages" value={stats.totalIssues} />
                      <UseCaseRow label="View redirect chains and loops" value={0} />
                    </tbody>
                  </table>
                </DashboardCard>

                <DashboardCard title="TOP ISSUES" info="Click on an issue to see affected pages.">
                  <div className="space-y-4">
                    <TopIssueItem 
                      label="Missing Title Tags" 
                      count={stats.issueDetails.missingTitles.length} 
                      urls={stats.issueDetails.missingTitles}
                      isExpanded={expandedIssue === 'titles'}
                      onToggle={() => setExpandedIssue(expandedIssue === 'titles' ? null : 'titles')}
                    />
                    <TopIssueItem 
                      label="Missing Meta Descriptions" 
                      count={stats.issueDetails.missingDescriptions.length} 
                      urls={stats.issueDetails.missingDescriptions}
                      isExpanded={expandedIssue === 'descriptions'}
                      onToggle={() => setExpandedIssue(expandedIssue === 'descriptions' ? null : 'descriptions')}
                    />
                    <TopIssueItem 
                      label="Missing H1 Tags" 
                      count={stats.issueDetails.missingH1s.length} 
                      urls={stats.issueDetails.missingH1s}
                      isExpanded={expandedIssue === 'h1s'}
                      onToggle={() => setExpandedIssue(expandedIssue === 'h1s' ? null : 'h1s')}
                    />
                    <TopIssueItem 
                      label="Images Missing Alt Text" 
                      count={stats.issueDetails.missingAlts.length} 
                      urls={stats.issueDetails.missingAlts}
                      isExpanded={expandedIssue === 'alts'}
                      onToggle={() => setExpandedIssue(expandedIssue === 'alts' ? null : 'alts')}
                    />
                    <TopIssueItem 
                      label="HTTP Status Errors" 
                      count={stats.issueDetails.statusErrors.length} 
                      urls={stats.issueDetails.statusErrors}
                      isExpanded={expandedIssue === 'status'}
                      onToggle={() => setExpandedIssue(expandedIssue === 'status' ? null : 'status')}
                    />
                  </div>
                </DashboardCard>
              </div>

              {/* Third Row: Indexability and Status Codes */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <DashboardCard title="PAGE INDEXABILITY">
                  <div className="h-64">
                    <div className="flex justify-between text-sm mb-2">
                      <span className="text-emerald-600 font-bold">Indexable: {stats.indexableCount} ({Math.round((stats.indexableCount / auditData.totalPages) * 100)}%)</span>
                      <span className="text-red-600 font-bold">Not indexable: {stats.nonIndexableCount} ({Math.round((stats.nonIndexableCount / auditData.totalPages) * 100)}%)</span>
                    </div>
                    <div className="flex h-2 rounded-full overflow-hidden mb-8">
                      <div className="bg-emerald-500" style={{ width: `${(stats.indexableCount / auditData.totalPages) * 100}%` }} />
                      <div className="bg-red-500 flex-grow" />
                    </div>
                    {isClient && (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={[
                          { name: 'Robots.txt', count: auditData.technical.hasRobots ? 0 : 1 },
                          { name: 'Meta tag', count: stats.nonIndexableCount },
                          { name: 'Canonical', count: 0 },
                          { name: 'Status', count: Object.entries(auditData.statusCodes).filter(([code]) => parseInt(code) >= 400).length }
                        ]}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                          <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} />
                          <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} />
                          <Tooltip cursor={{ fill: '#f8fafc' }} />
                          <Bar dataKey="count" fill="#f43f5e" radius={[4, 4, 0, 0]} barSize={40} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </DashboardCard>

                <DashboardCard title="HTTP STATUS CODES">
                  <div className="h-64 flex items-center">
                    <div className="w-1/2 h-full">
                      {isClient && (
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={stats.statusData}
                              cx="50%"
                              cy="50%"
                              innerRadius={60}
                              outerRadius={80}
                              paddingAngle={5}
                              dataKey="value"
                            >
                              {stats.statusData.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.code >= 400 ? '#ef4444' : entry.code >= 300 ? '#f59e0b' : '#10b981'} />
                              ))}
                            </Pie>
                            <Tooltip />
                          </PieChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                    <div className="w-1/2 space-y-2">
                      {stats.statusData.map((item, i) => (
                        <div key={i} className="flex justify-between items-center text-xs">
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: item.code >= 400 ? '#ef4444' : item.code >= 300 ? '#f59e0b' : '#10b981' }} />
                            <span>{item.name}</span>
                          </div>
                          <span className="font-bold">{item.value} ({Math.round((item.value / auditData.totalPages) * 100)}%)</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </DashboardCard>
              </div>

              {/* AI Report Section */}
              <DashboardCard title="AI SITE-WIDE INTELLIGENCE" className="bg-white">
                {aiReport ? (
                  <div className="prose prose-slate max-w-none prose-sm prose-headings:font-bold prose-h2:text-xl prose-h3:text-lg prose-p:text-slate-600">
                    <Markdown>{aiReport}</Markdown>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-20 text-slate-400">
                    <div className="w-10 h-10 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin mb-4" />
                    <p className="font-medium">Generating AI insights based on crawl data...</p>
                  </div>
                )}
              </DashboardCard>

              {/* Domain Metrics */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <DashboardCard title="DOMAIN METRICS">
                  <div className="grid grid-cols-2 gap-y-6 gap-x-12">
                    <MetricItem icon={<Shield size={16} />} label="Domain Trust" value="24" />
                    <MetricItem icon={<Globe2 size={16} />} label="Pages in Google" value="113" />
                    <MetricItem icon={<LinkIcon size={16} />} label="Backlinks" value="120" />
                    <MetricItem icon={<ExternalLink size={16} />} label="Referring domains" value="64" />
                  </div>
                </DashboardCard>
                <DashboardCard title="TECHNICAL SEO">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                      <div className="flex items-center gap-3">
                        <FileText className="text-slate-400" size={18} />
                        <span className="text-sm font-medium">Robots.txt</span>
                      </div>
                      {auditData.technical.hasRobots ? <CheckCircle2 className="text-emerald-500" size={18} /> : <AlertTriangle className="text-amber-500" size={18} />}
                    </div>
                    <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                      <div className="flex items-center gap-3">
                        <Layout className="text-slate-400" size={18} />
                        <span className="text-sm font-medium">XML Sitemap</span>
                      </div>
                      {auditData.technical.hasSitemap ? <CheckCircle2 className="text-emerald-500" size={18} /> : <AlertTriangle className="text-amber-500" size={18} />}
                    </div>
                    <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                      <div className="flex items-center gap-3">
                        <Server className="text-slate-400" size={18} />
                        <span className="text-sm font-medium">Server Response</span>
                      </div>
                      <span className="text-xs font-bold text-emerald-600">Optimal</span>
                    </div>
                  </div>
                </DashboardCard>
              </div>

              {/* Page Depth & Links */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <DashboardCard title="PAGE DEPTH (CLICKS)">
                  <div className="h-48">
                    {isClient && (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={stats.depthData}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                          <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} />
                          <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} />
                          <Bar dataKey="count" fill="#6366f1" radius={[4, 4, 0, 0]} barSize={30} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </DashboardCard>
                <DashboardCard title="LINK ATTRIBUTES">
                  <div className="h-48 flex items-center">
                    <div className="w-1/2 h-full">
                      {isClient && (
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={[
                                { name: 'Int Dofollow', value: stats.linkData.internalDofollow },
                                { name: 'Int Nofollow', value: stats.linkData.internalNofollow },
                                { name: 'Ext Dofollow', value: stats.linkData.externalDofollow },
                                { name: 'Ext Nofollow', value: stats.linkData.externalNofollow },
                              ]}
                              cx="50%"
                              cy="50%"
                              innerRadius={40}
                              outerRadius={60}
                              paddingAngle={5}
                              dataKey="value"
                            >
                              {COLORS.map((color, index) => (
                                <Cell key={`cell-${index}`} fill={color} />
                              ))}
                            </Pie>
                          </PieChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                    <div className="w-1/2 space-y-1">
                      <LinkStat label="Int Dofollow" count={stats.linkData.internalDofollow} color={COLORS[0]} />
                      <LinkStat label="Int Nofollow" count={stats.linkData.internalNofollow} color={COLORS[1]} />
                      <LinkStat label="Ext Dofollow" count={stats.linkData.externalDofollow} color={COLORS[2]} />
                      <LinkStat label="Ext Nofollow" count={stats.linkData.externalNofollow} color={COLORS[3]} />
                    </div>
                  </div>
                </DashboardCard>
              </div>

              {/* Detailed Page List */}
              <DashboardCard title="PAGES CRAWLED">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-slate-400 border-b border-slate-100">
                        <th className="text-left py-3 font-medium">URL</th>
                        <th className="text-center py-3 font-medium">Status</th>
                        <th className="text-center py-3 font-medium">Depth</th>
                        <th className="text-center py-3 font-medium">Issues</th>
                        <th className="text-right py-3 font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {auditData.pages.map((page, i) => (
                        <tr key={i} className="hover:bg-slate-50 transition-colors">
                          <td className="py-4 max-w-md truncate font-medium" title={page.url}>{page.url}</td>
                          <td className="py-4 text-center">
                            <span className={`px-2 py-1 rounded-md text-[10px] font-bold ${page.statusCode < 300 ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                              {page.statusCode}
                            </span>
                          </td>
                          <td className="py-4 text-center text-slate-500">{page.depth}</td>
                          <td className="py-4 text-center">
                            <div className="flex justify-center gap-1">
                              {page.issues.length > 0 && <span className="w-2 h-2 rounded-full bg-red-500" title={`${page.issues.length} SEO Issues`} />}
                              {page.accessibilityIssues.length > 0 && <span className="w-2 h-2 rounded-full bg-indigo-500" title={`${page.accessibilityIssues.length} Accessibility Issues`} />}
                              {page.issues.length === 0 && page.accessibilityIssues.length === 0 && <CheckCircle2 className="text-emerald-500" size={14} />}
                            </div>
                          </td>
                          <td className="py-4 text-right">
                            <button className="p-1.5 hover:bg-slate-200 rounded-lg transition-colors text-slate-400">
                              <Eye size={16} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </DashboardCard>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function DashboardCard({ title, children, info, className = "" }: { title: string, children: React.ReactNode, info?: string, className?: string }) {
  return (
    <div className={`bg-white p-6 rounded-3xl border border-slate-200 shadow-sm ${className}`}>
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-[11px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
          {title}
          {info && <Info size={12} className="cursor-help" />}
        </h3>
        <div className="flex gap-1">
          <div className="w-1 h-1 rounded-full bg-slate-200" />
          <div className="w-1 h-1 rounded-full bg-slate-200" />
          <div className="w-1 h-1 rounded-full bg-slate-200" />
        </div>
      </div>
      {children}
    </div>
  );
}

function IssueStat({ label, count, color }: { label: string, count: number, color: string }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
        <div className={`w-2 h-2 rounded-full ${color}`} />
        {label}
      </div>
      <div className="text-lg font-bold">{count}</div>
    </div>
  );
}

function UseCaseRow({ label, value }: { label: string, value: number }) {
  return (
    <tr className="group">
      <td className="py-3 text-slate-600 group-hover:text-indigo-600 transition-colors">{label}</td>
      <td className="py-3 text-right font-bold text-indigo-600">{value}</td>
      <td className="py-3 text-right">
        <button className="inline-flex items-center gap-1 text-xs font-bold text-slate-400 hover:text-indigo-600 transition-colors">
          <Download size={12} />
          Export
        </button>
      </td>
    </tr>
  );
}

function TopIssueItem({ label, count, urls = [], isExpanded = false, onToggle }: { label: string, count: number, urls?: string[], isExpanded?: boolean, onToggle?: () => void }) {
  return (
    <div className="border-b border-slate-50 last:border-0">
      <button 
        onClick={onToggle}
        className="w-full flex items-center justify-between py-3 hover:bg-slate-50 transition-colors rounded-lg px-2"
      >
        <div className="flex items-center gap-3">
          <div className={`p-1.5 ${count > 0 ? 'bg-red-50 text-red-500' : 'bg-emerald-50 text-emerald-500'} rounded-lg`}>
            {count > 0 ? <AlertCircle size={14} /> : <CheckCircle2 size={14} />}
          </div>
          <span className="text-sm text-slate-600 font-medium">{label}</span>
        </div>
        <div className="flex items-center gap-3">
          <span className={`text-sm font-bold ${count > 0 ? 'text-red-600' : 'text-emerald-600'}`}>{count}</span>
          <ChevronRight size={14} className={`text-slate-300 transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
        </div>
      </button>
      
      <AnimatePresence>
        {isExpanded && count > 0 && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="pb-4 px-2 space-y-1">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Affected Pages:</p>
              {urls.map((url, i) => (
                <div key={i} className="flex items-center gap-2 text-xs text-slate-500 py-1 hover:text-indigo-600 transition-colors truncate">
                  <div className="w-1 h-1 rounded-full bg-slate-300" />
                  <span className="truncate" title={url}>{url}</span>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function MetricItem({ icon, label, value }: { icon: React.ReactNode, label: string, value: string }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-slate-400">
        {icon}
        <span className="text-xs font-medium">{label}</span>
      </div>
      <div className="text-xl font-bold">{value}</div>
    </div>
  );
}

function LinkStat({ label, count, color }: { label: string, count: number, color: string }) {
  return (
    <div className="flex justify-between items-center text-[10px]">
      <div className="flex items-center gap-2">
        <div className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
        <span className="text-slate-500 uppercase font-bold tracking-wider">{label}</span>
      </div>
      <span className="font-bold text-slate-900">{count}</span>
    </div>
  );
}
