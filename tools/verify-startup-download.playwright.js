async (page) => {
  const context = await page.context().browser().newContext({viewport: {width: 1440, height: 900}});
  try {
    await context.addInitScript(() => performance.setResourceTimingBufferSize(10000));
    const test = await context.newPage();
    const errors = [];
    test.on('pageerror', error => errors.push(String(error)));
    test.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await test.goto('http://127.0.0.1:4173/');
    await test.waitForFunction(() => document.querySelector('#viewport')?.dataset.modelState === 'loaded', {}, {timeout: 120000});
    const measure = () => test.evaluate(() => ({
      bytes: performance.getEntriesByType('resource').reduce((sum, resource) => sum + resource.transferSize, 0)
        + performance.getEntriesByType('navigation')[0].transferSize,
      requests: performance.getEntriesByType('resource').length,
      media: performance.getEntriesByType('resource').filter(resource => /\.(mp4|mp3)/.test(resource.name)).map(resource => resource.name)
    }));
    const ready = await measure();
    await test.waitForTimeout(10000);
    const idle = await measure();
    if (idle.bytes >= 10000000) throw new Error(`Startup exceeded 10 MB: ${idle.bytes} bytes`);
    if (idle.bytes !== ready.bytes) throw new Error('Unexpected idle background downloads');
    if (idle.media.length || errors.length) throw new Error(JSON.stringify({media: idle.media, errors}));
    return {ready, idle, errors, passed: true};
  } finally {
    await context.close();
  }
}
