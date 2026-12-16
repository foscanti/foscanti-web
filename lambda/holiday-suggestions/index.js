// Holiday Deflector suggestions pot.
//
// Routes (Lambda Function URL):
//   GET  /phrases                      -> approved suggestions (public, used by the wheel)
//   POST /suggest  {text, email?, website?}  -> store as pending, email the owner approve/reject links
//   GET  /review?id=..&action=approve|reject&sig=..  -> confirm page linked from the owner's email
//   POST /review?id=..&action=..&sig=..                -> applies the decision, emails the suggester
//
// Environment:
//   TABLE_NAME       DynamoDB table (partition key "id", string)
//   APPROVE_SECRET   long random string used to sign the moderation links
//   PUBLIC_URL       this function's URL, e.g. https://xxxx.lambda-url.eu-central-1.on.aws
//   SITE_URL         https://foscanti.com
//   ZOHO_HOST, ZOHO_USER, ZOHO_PASS, CONTACT_EMAIL   same as the contact form

const crypto = require('crypto');
const nodemailer = require('nodemailer');
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const {
  DynamoDBDocumentClient,
  PutCommand,
  GetCommand,
  UpdateCommand,
  ScanCommand,
} = require('@aws-sdk/lib-dynamodb');

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const TABLE = process.env.TABLE_NAME;

const MIN_LEN = 5;
const MAX_LEN = 120;
const RATE_LIMIT_MS = 30 * 1000;
const rateLimit = new Map();

const json = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(body),
});

const html = (statusCode, title, message) => ({
  statusCode,
  headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  body: `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="font-family:system-ui,sans-serif;background:#002b7f;color:#fff;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;padding:24px;text-align:center">
<div><h1 style="margin:0 0 12px">${esc(title)}</h1><p style="opacity:.85;max-width:32rem">${message}</p>
<p><a style="color:#00c2cb" href="${esc(process.env.SITE_URL || 'https://foscanti.com')}/holiday/">Back to the Holiday Deflector</a></p></div></body></html>`,
});

function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sign(id, action) {
  return crypto.createHmac('sha256', process.env.APPROVE_SECRET).update(`${id}:${action}`).digest('hex');
}

function validSig(id, action, sig) {
  if (!sig || typeof sig !== 'string') return false;
  const expected = Buffer.from(sign(id, action));
  const given = Buffer.from(sig);
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

function mailer() {
  return nodemailer.createTransport({
    host: process.env.ZOHO_HOST,
    port: 465,
    secure: true,
    auth: { user: process.env.ZOHO_USER, pass: process.env.ZOHO_PASS },
  });
}

async function listApproved() {
  const out = await db.send(
    new ScanCommand({
      TableName: TABLE,
      FilterExpression: '#s = :a',
      ExpressionAttributeValues: { ':a': 'approved' },
      ProjectionExpression: 'id, #t, approvedAt',
      ExpressionAttributeNames: { '#s': 'status', '#t': 'text' },
    }),
  );
  const items = (out.Items || []).sort((a, b) => (a.approvedAt || '').localeCompare(b.approvedAt || ''));
  return json(200, { phrases: items.map((i) => ({ id: i.id, text: i.text })) });
}

async function suggest(event) {
  let body;
  try {
    body = typeof event.body === 'string'
      ? JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString() : event.body)
      : event.body || {};
  } catch {
    return json(400, { error: 'Invalid request.' });
  }

  // Honeypot: real people never fill this hidden field.
  if (body.website) return json(200, { success: true });

  const text = String(body.text || '').replace(/\s+/g, ' ').trim();
  const email = String(body.email || '').trim();

  if (text.length < MIN_LEN || text.length > MAX_LEN) {
    return json(400, { error: `Keep it between ${MIN_LEN} and ${MAX_LEN} characters.` });
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json(400, { error: 'That email address doesn’t look right.' });
  }

  const ip = event.requestContext?.http?.sourceIp || 'unknown';
  const now = Date.now();
  if (now - (rateLimit.get(ip) || 0) < RATE_LIMIT_MS) {
    return json(429, { error: 'Easy, elf. Give it 30 seconds before the next one.' });
  }
  rateLimit.set(ip, now);

  const id = crypto.randomUUID();
  await db.send(
    new PutCommand({
      TableName: TABLE,
      Item: { id, text, email: email || undefined, status: 'pending', createdAt: new Date().toISOString() },
      ConditionExpression: 'attribute_not_exists(id)',
    }),
  );

  const base = process.env.PUBLIC_URL.replace(/\/$/, '');
  const link = (action) => `${base}/review?id=${id}&action=${action}&sig=${sign(id, action)}`;

  await mailer().sendMail({
    from: process.env.ZOHO_USER,
    to: process.env.CONTACT_EMAIL,
    subject: `New Holiday Deflector suggestion: "${text.slice(0, 60)}"`,
    html: `
      <p>Someone dropped a new phrase in the suggestions pot:</p>
      <blockquote style="font-size:20px;font-weight:bold;color:#002b7f">${esc(text)}</blockquote>
      <p>${email ? `They'd like an email at <strong>${esc(email)}</strong> if you approve it.` : 'They didn’t leave an email.'}</p>
      <p>
        <a href="${link('approve')}" style="display:inline-block;background:#1f6f4a;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:bold">Approve</a>
        &nbsp;
        <a href="${link('reject')}" style="display:inline-block;background:#c8102e;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:bold">Reject</a>
      </p>
    `,
  });

  return json(200, { success: true });
}

// GET only shows a confirm button. Email security scanners often open links
// automatically, so the real change happens on the POST from that button.
async function confirmPage(event) {
  const { id, action, sig } = event.queryStringParameters || {};
  if (!id || !['approve', 'reject'].includes(action) || !validSig(id, action, sig)) {
    return html(403, 'Link not valid', 'That moderation link is broken or has been tampered with.');
  }
  const { Item } = await db.send(new GetCommand({ TableName: TABLE, Key: { id } }));
  if (!Item) return html(404, 'Not found', 'That suggestion no longer exists.');
  if (Item.status !== 'pending') {
    return html(200, 'Already done', `This one was already <strong>${esc(Item.status)}</strong>.`);
  }
  const colour = action === 'approve' ? '#1f6f4a' : '#c8102e';
  const label = action === 'approve' ? 'Yes, approve it' : 'Yes, reject it';
  return html(
    200,
    action === 'approve' ? 'Approve this one?' : 'Reject this one?',
    `<strong style="font-size:1.3em">${esc(Item.text)}</strong><br><br>
    <form method="POST" action="review?id=${esc(id)}&action=${esc(action)}&sig=${esc(sig)}">
      <button style="background:${colour};color:#fff;border:0;padding:14px 26px;border-radius:999px;font-size:16px;font-weight:bold;cursor:pointer">${label}</button>
    </form>`,
  );
}

async function review(event) {
  const q = event.queryStringParameters || {};
  const { id, action, sig } = q;
  if (!id || !['approve', 'reject'].includes(action) || !validSig(id, action, sig)) {
    return html(403, 'Link not valid', 'That moderation link is broken or has been tampered with.');
  }

  const { Item } = await db.send(new GetCommand({ TableName: TABLE, Key: { id } }));
  if (!Item) return html(404, 'Not found', 'That suggestion no longer exists.');
  if (Item.status !== 'pending') {
    return html(200, 'Already done', `This one was already <strong>${esc(Item.status)}</strong>.`);
  }

  const status = action === 'approve' ? 'approved' : 'rejected';
  // The suggester's email is only kept until the decision is made.
  await db.send(
    new UpdateCommand({
      TableName: TABLE,
      Key: { id },
      UpdateExpression: 'SET #s = :s, approvedAt = :t REMOVE email',
      ConditionExpression: '#s = :p',
      ExpressionAttributeNames: { '#s': 'status' },
      ExpressionAttributeValues: { ':s': status, ':t': new Date().toISOString(), ':p': 'pending' },
    }),
  );

  let notified = '';
  if (status === 'approved' && Item.email) {
    const site = (process.env.SITE_URL || 'https://foscanti.com').replace(/\/$/, '');
    try {
      await mailer().sendMail({
        from: process.env.ZOHO_USER,
        to: Item.email,
        subject: 'Your Holiday Deflector phrase made the cut 🎄',
        html: `
          <p>Good news! Your suggestion was approved and is now in the mystery gift slice of the Holiday Deflector:</p>
          <blockquote style="font-size:20px;font-weight:bold;color:#002b7f">${esc(Item.text)}</blockquote>
          <p><a href="${site}/holiday/">Give it a spin</a></p>
          <p>Happy holidays,<br>Michael</p>
        `,
      });
      notified = ' The suggester has been emailed.';
    } catch (e) {
      console.error('Notify failed', e);
      notified = ' (Emailing the suggester failed, check the logs.)';
    }
  }

  return html(
    200,
    status === 'approved' ? 'Approved 🎄' : 'Rejected',
    `<strong>${esc(Item.text)}</strong><br><br>${status === 'approved' ? 'It’s now on the wheel.' : 'It won’t appear on the wheel.'}${notified}`,
  );
}

exports.handler = async (event) => {
  const method = event.requestContext?.http?.method || event.httpMethod;
  const path = (event.rawPath || event.path || '/').replace(/\/+$/, '') || '/';
  try {
    if (method === 'OPTIONS') return { statusCode: 204 };
    if (method === 'GET' && path === '/phrases') return await listApproved();
    if (method === 'POST' && path === '/suggest') return await suggest(event);
    if (method === 'GET' && path === '/review') return await confirmPage(event);
    if (method === 'POST' && path === '/review') return await review(event);
    return json(404, { error: 'Not found' });
  } catch (error) {
    console.error('Suggestions error:', error);
    return json(500, { error: 'Something went wrong. Please try again later.' });
  }
};
