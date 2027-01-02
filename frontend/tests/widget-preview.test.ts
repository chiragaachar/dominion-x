import test from 'node:test';
test('Check public Myfxbook widget availability before release', async () => {
  for (const url of ['https://widget.myfxbook.com/widget/calendar.html','https://widget.myfxbook.com/widget/news.html','https://www.myfxbook.com/get-widget/12/general_widgets']) {
    try {
      const res = await fetch(url, {signal: AbortSignal.timeout(12000)});
      const html = await res.text();
      console.log('Widget check', url, res.status, res.headers.get("x-frame-options"),html.match(/<title[^>]*>([^<]*)/i)?.[1]?.trim().slice(0,80),html.match(/widget\.myfxbook\.com\/widget\/[\w.-]+/g)?.slice(0,4));
    } catch {console.log("Widget check unavailable", url)}
  }
});
