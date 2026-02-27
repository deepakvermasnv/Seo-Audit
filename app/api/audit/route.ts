import { NextResponse } from 'next/server';
import * as cheerio from 'cheerio';

interface PageResult {
  url: string;
  title: string;
  description: string;
  hasH1: boolean;
  imagesMissingAlt: number;
  issues: string[];
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const targetUrl = searchParams.get('url');

  if (!targetUrl) {
    return NextResponse.json({ error: 'URL is required' }, { status: 400 });
  }

  try {
    const startUrl = new URL(targetUrl.startsWith('http') ? targetUrl : `https://${targetUrl}`);
    const baseUrl = `${startUrl.protocol}//${startUrl.host}`;
    
    // Normalize domain for comparison (remove www.)
    const getBaseDomain = (hostname: string) => hostname.replace(/^www\./, '');
    const startDomain = getBaseDomain(startUrl.hostname);

    const visited = new Set<string>();
    const queue = new Set<string>([startUrl.toString()]);
    const results: PageResult[] = [];
    const maxPages = 25; // Increased limit

    // 1. Try to discover pages via Sitemap first (very reliable)
    try {
      const sitemapUrl = `${baseUrl}/sitemap.xml`;
      const sitemapRes = await fetch(sitemapUrl, { next: { revalidate: 0 } });
      if (sitemapRes.ok) {
        const sitemapXml = await sitemapRes.text();
        const $s = cheerio.load(sitemapXml, { xmlMode: true });
        $s('loc').each((_, el) => {
          const loc = $s(el).text().trim();
          if (loc && loc.startsWith('http')) {
            try {
              const locUrl = new URL(loc);
              if (getBaseDomain(locUrl.hostname) === startDomain) {
                queue.add(loc);
              }
            } catch (e) {}
          }
        });
      }
    } catch (e) {
      console.log('Sitemap discovery failed, falling back to crawl');
    }

    const queueArray = Array.from(queue);

    while (queueArray.length > 0 && results.length < maxPages) {
      const currentUrl = queueArray.shift()!;
      
      // Normalize URL for visited check (remove trailing slash, fragments)
      const normalize = (u: string) => u.replace(/\/$/, '').split('#')[0];
      const normalizedCurrent = normalize(currentUrl);
      
      if (visited.has(normalizedCurrent)) continue;
      visited.add(normalizedCurrent);

      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 6000);

        const response = await fetch(currentUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/110.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
          },
          signal: controller.signal,
          next: { revalidate: 0 }
        });
        clearTimeout(timeoutId);

        if (!response.ok) continue;
        
        const contentType = response.headers.get('content-type') || '';
        if (!contentType.includes('text/html')) continue;

        const html = await response.text();
        const $ = cheerio.load(html);

        const title = $('title').text().trim();
        const description = $('meta[name="description"]').attr('content') || '';
        const h1Count = $('h1').length;
        const imagesMissingAlt = $('img:not([alt]), img[alt=""]').length;

        const issues: string[] = [];
        if (!title) issues.push('Missing Title Tag');
        else if (title.length < 30) issues.push('Title too short (< 30 chars)');
        else if (title.length > 60) issues.push('Title too long (> 60 chars)');

        if (!description) issues.push('Missing Meta Description');
        else if (description.length < 120) issues.push('Description too short');
        
        if (h1Count === 0) issues.push('Missing H1 Tag');
        if (h1Count > 1) issues.push('Multiple H1 Tags detected');
        if (imagesMissingAlt > 0) issues.push(`${imagesMissingAlt} images missing alt text`);

        results.push({
          url: currentUrl,
          title,
          description,
          hasH1: h1Count === 1,
          imagesMissingAlt,
          issues
        });

        // Extract internal links for crawling
        $('a[href]').each((_, el) => {
          const href = $(el).attr('href');
          if (!href || href.startsWith('javascript:') || href.startsWith('mailto:') || href.startsWith('tel:')) return;

          try {
            const absoluteUrl = new URL(href, currentUrl);
            const normalizedNew = normalize(absoluteUrl.toString());
            
            // Domain check: allow www and non-www variations
            const isInternal = getBaseDomain(absoluteUrl.hostname) === startDomain;
            
            if (isInternal && 
                absoluteUrl.protocol.startsWith('http') && 
                !visited.has(normalizedNew) &&
                !queueArray.includes(absoluteUrl.toString()) &&
                !['.pdf', '.jpg', '.png', '.zip', '.mp4'].some(ext => absoluteUrl.pathname.toLowerCase().endsWith(ext))) {
              queueArray.push(absoluteUrl.toString());
            }
          } catch (e) {}
        });

      } catch (err) {
        console.error(`Failed to crawl ${currentUrl}:`, err);
      }
    }

    // Technical Checks (on base URL)
    const robotsResponse = await fetch(`${baseUrl}/robots.txt`).catch(() => null);
    const hasRobots = robotsResponse?.ok || false;

    const sitemapResponse = await fetch(`${baseUrl}/sitemap.xml`).catch(() => null);
    const hasSitemap = sitemapResponse?.ok || false;

    return NextResponse.json({
      url: startUrl.toString(),
      totalPages: results.length,
      pagesWithTitle: results.filter(p => !!p.title).length,
      pagesMissingTitle: results.filter(p => !p.title).length,
      pages: results,
      technical: {
        hasRobots,
        hasSitemap,
      }
    });

  } catch (error: any) {
    console.error('Audit Error:', error);
    return NextResponse.json({ error: error.message || 'Failed to audit website' }, { status: 500 });
  }
}
