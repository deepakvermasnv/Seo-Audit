import { NextRequest, NextResponse } from 'next/server';
import * as cheerio from 'cheerio';

export const maxDuration = 60; // Allow up to 60 seconds for crawling

interface PageResult {
  url: string;
  title: string;
  description: string;
  statusCode: number;
  hasH1: boolean;
  hasH2: boolean;
  hasCanonical: boolean;
  hasOgTags: boolean;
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

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const urlParam = searchParams.get('url');

  if (!urlParam) {
    return NextResponse.json({ error: 'URL is required' }, { status: 400 });
  }

  try {
    let targetUrl = urlParam;
    if (!targetUrl.startsWith('http')) {
      targetUrl = `https://${targetUrl}`;
    }

    const startUrl = new URL(targetUrl);
    const baseUrl = `${startUrl.protocol}//${startUrl.hostname}`;
    const domain = startUrl.hostname.replace('www.', '');

    const queue: { url: string; depth: number }[] = [{ url: startUrl.toString(), depth: 1 }];
    const visited = new Set<string>();
    const results: PageResult[] = [];
    const statusCodes: Record<number, number> = {};
    const maxPages = 20; // Limit for performance in this environment

    while (queue.length > 0 && results.length < maxPages) {
      const { url: currentUrl, depth } = queue.shift()!;
      
      // Normalize URL
      const normalizedUrl = currentUrl.split('#')[0].replace(/\/$/, '');
      if (visited.has(normalizedUrl)) continue;
      visited.add(normalizedUrl);

      try {
        const response = await fetch(currentUrl, {
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SEOAuditorPro/1.0;)' },
          next: { revalidate: 0 }
        });

        const statusCode = response.status;
        statusCodes[statusCode] = (statusCodes[statusCode] || 0) + 1;

        if (!response.ok) {
          results.push({
            url: currentUrl,
            title: '',
            description: '',
            statusCode,
            hasH1: false,
            hasH2: false,
            hasCanonical: false,
            hasOgTags: false,
            imagesMissingAlt: 0,
            accessibilityIssues: [],
            issues: [`HTTP Error: ${statusCode}`],
            depth,
            isIndexable: false,
            linkAttributes: { internalDofollow: 0, internalNofollow: 0, externalDofollow: 0, externalNofollow: 0 }
          });
          continue;
        }

        const contentType = response.headers.get('content-type') || '';
        if (!contentType.includes('text/html')) continue;

        const html = await response.text();
        const $ = cheerio.load(html);

        // Metadata
        const title = $('title').text().trim();
        const description = $('meta[name="description"]').attr('content') || '';
        const canonical = $('link[rel="canonical"]').attr('href');
        const robotsMeta = $('meta[name="robots"]').attr('content') || '';
        const isNoIndex = robotsMeta.toLowerCase().includes('noindex');

        // Headings
        const h1Count = $('h1').length;
        const h2Count = $('h2').length;

        // Social
        const hasOgTitle = !!$('meta[property="og:title"]').attr('content');
        const hasOgImage = !!$('meta[property="og:image"]').attr('content');

        // Accessibility
        const images = $('img');
        const imagesMissingAlt = images.filter((_, el) => !$(el).attr('alt')).length;
        const htmlLang = $('html').attr('lang');

        const issues: string[] = [];
        const accessibilityIssues: string[] = [];

        // SEO Analysis
        if (!title) issues.push('Missing Title Tag');
        else if (title.length < 30) issues.push('Title too short');
        else if (title.length > 60) issues.push('Title too long');
        
        if (!description) issues.push('Missing Meta Description');
        else if (description.length < 120) issues.push('Description too short');
        
        if (h1Count === 0) issues.push('Missing H1 Tag');
        if (h1Count > 1) issues.push('Multiple H1 Tags detected');
        if (h2Count === 0) issues.push('No H2 Tags found');
        if (!canonical) issues.push('Missing Canonical Tag');

        // Accessibility Analysis
        if (imagesMissingAlt > 0) accessibilityIssues.push(`${imagesMissingAlt} images missing alt text`);
        if (!htmlLang) accessibilityIssues.push('Missing HTML lang attribute');

        // Link Analysis
        const linkAttributes = {
          internalDofollow: 0,
          internalNofollow: 0,
          externalDofollow: 0,
          externalNofollow: 0
        };

        $('a[href]').each((_, el) => {
          const href = $(el).attr('href');
          const rel = $(el).attr('rel') || '';
          const isNofollow = rel.toLowerCase().includes('nofollow');

          if (!href || href.startsWith('javascript:') || href.startsWith('mailto:') || href.startsWith('tel:')) return;

          try {
            const linkUrl = new URL(href, currentUrl);
            const isInternal = linkUrl.hostname.replace('www.', '') === domain;

            if (isInternal) {
              if (isNofollow) linkAttributes.internalNofollow++;
              else linkAttributes.internalDofollow++;

              // Add to queue if within depth and not visited
              if (depth < 3 && !visited.has(linkUrl.toString().split('#')[0].replace(/\/$/, ''))) {
                queue.push({ url: linkUrl.toString(), depth: depth + 1 });
              }
            } else {
              if (isNofollow) linkAttributes.externalNofollow++;
              else linkAttributes.externalDofollow++;
            }
          } catch (e) {}
        });

        results.push({
          url: currentUrl,
          title,
          description,
          statusCode,
          hasH1: h1Count === 1,
          hasH2: h2Count > 0,
          hasCanonical: !!canonical,
          hasOgTags: hasOgTitle && hasOgImage,
          imagesMissingAlt,
          accessibilityIssues,
          issues,
          depth,
          isIndexable: !isNoIndex && statusCode === 200,
          linkAttributes
        });

      } catch (err) {
        console.error(`Error crawling ${currentUrl}:`, err);
      }
    }

    // Technical checks
    const robotsResponse = await fetch(`${baseUrl}/robots.txt`).catch(() => null);
    const hasRobots = robotsResponse?.ok || false;
    const sitemapResponse = await fetch(`${baseUrl}/sitemap.xml`).catch(() => null);
    const hasSitemap = sitemapResponse?.ok || false;

    return NextResponse.json({
      url: startUrl.toString(),
      totalPages: results.length,
      statusCodes,
      pages: results,
      technical: {
        hasRobots,
        hasSitemap,
      }
    });

  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Failed to audit website' }, { status: 500 });
  }
}
