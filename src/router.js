import { createFanoutHandoff } from 'fastly:fanout';
import { SecretStore } from 'fastly:secret-store';
import { env } from 'fastly:env';
import { includeBytes } from 'fastly:experimental';

const htmlContent = includeBytes('./src/index.html');

export async function handleRequest(event) {
  const url = new URL(event.request.url);

  if (url.pathname === '/') {
    try {
      return new Response(htmlContent, {
        headers: { 'content-type': 'text/html; charset=utf-8' }
      });
    } catch (e) {
      return new Response("Error loading UI: " + e.message, { status: 500 });
    }
  }

  if (url.pathname === '/stream') {
    try {
      if (event.request.headers.get('Grip-Sig') === null) {
        return createFanoutHandoff(event.request, 'self');
      }

      const channel = url.searchParams.get('channel') || 'default';
      return new Response(null, {
        status: 200,
        headers: {
          'Content-Type': 'text/event-stream',
          'Grip-Hold': 'stream',
          'Grip-Channel': channel,
        }
      });
    } catch (e) {
      return new Response("Stream Error: " + e.message, { status: 500 });
    }
  }

  if (url.pathname === '/publish' && event.request.method === 'POST') {
    const { channel, user, text } = await event.request.json();
    
    const secrets = new SecretStore('fanout_secrets');
    
    // Get the service ID automatically injected by the Compute environment
    const serviceId = env('FASTLY_SERVICE_ID') || 'local-id';
    
    const apiKeySecret = await secrets.get('fastly_api_key');
    const apiKey = apiKeySecret.plaintext();

    const publishBody = {
      items: [
        {
          channel,
          formats: {
            'http-stream': {
              content: `data: ${JSON.stringify({ user, text })}\n\n`
            }
          }
        }
      ]
    };

    // If running locally, we need to publish to the local Pushpin instance
    // Fastly CLI with Pushpin sets up a publish port (default 5561)
    const isLocal = serviceId === 'local-id';
    const publishUrl = isLocal 
      ? 'http://127.0.0.1:5561/publish/'
      : `https://api.fastly.com/service/${serviceId}/publish/`;
    const backend = isLocal ? 'pushpin_publish' : 'fastly_api';

    const fastlyResponse = await fetch(publishUrl, {
      method: 'POST',
      headers: {
        'Fastly-Key': apiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(publishBody),
      backend: backend
    });

    return new Response(fastlyResponse.body, { status: fastlyResponse.status });
  }

  return new Response('Not Found', { status: 404 });
}
