// Only bounded categories are logged. Never log URLs, headers, IPs, or user input.
function resourceType(pathname) {
  if (pathname === '/' || pathname === '/index.html') return 'document';
  if (pathname.startsWith('/engine/')) return 'engine';
  if (pathname.startsWith('/pieces/')) return 'pieces';
  if (pathname.startsWith('/assets/')) return 'bundle';
  return 'other';
}

function outcomeFor(status) {
  if (status >= 200 && status < 300) return 'success';
  if (status >= 300 && status < 400) return 'redirect';
  if (status >= 400 && status < 500) return 'client_error';
  if (status >= 500) return 'server_error';
  return 'other';
}

export default {
  async fetch(request, env) {
    const started = Date.now();
    const type = resourceType(new URL(request.url).pathname);
    try {
      const response = await env.ASSETS.fetch(request);
      console.log({
        event: 'verdant_request',
        resource: type,
        status: response.status,
        outcome: outcomeFor(response.status),
        duration_ms: Date.now() - started
      });
      return response;
    } catch (error) {
      console.error({
        event: 'verdant_request',
        resource: type,
        outcome: 'worker_error',
        duration_ms: Date.now() - started
      });
      throw error;
    }
  }
};
