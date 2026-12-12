// The production server: SvelteKit's build (adapter-node) behind one rule.
//
// SvelteKit refuses a form POST whose Origin is not this app's, before any hook runs. The
// identity server's back-channel logout is such a POST, sent server to server, with no Origin
// at all. This route reads no cookies, only a logout token it verifies (signature, issuer,
// audience, event, age), so the CSRF check guards nothing there: for that path alone, a
// request with no Origin is given this app's own. Browsers always send Origin on a
// cross-site POST, so they still meet the check, there as everywhere else.
import { createServer } from 'node:http';

const origin = process.env.ORIGIN || process.env.APP_URL;
if (!origin) throw new Error('set ORIGIN (or APP_URL) to the address people reach this app at');
process.env.ORIGIN = origin;

// adapter-node's handler: (req, res, next) => void.
const { handler } = await import('./build/handler.js');

const BACKCHANNEL_LOGOUT = '/auth/backchannel-logout';
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '0.0.0.0';

createServer((req, res) => {
	if (req.method === 'POST' && req.url === BACKCHANNEL_LOGOUT && !req.headers.origin) {
		req.headers.origin = origin;
	}
	handler(req, res, () => {
		res.statusCode = 404;
		res.end('Not found');
	});
}).listen(port, host, () => {
	console.info(`Listening on ${host}:${port}, as ${origin}`);
});
