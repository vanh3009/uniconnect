/* UniConnect – cổng thanh toán: VNPay, MoMo, PayOS. Không phụ thuộc thư viện ngoài.
   Mỗi cổng có: create (tạo liên kết thanh toán) và verify (kiểm tra chữ ký khi cổng gọi lại hoặc khách quay về). */
'use strict';
const crypto = require('crypto'), https = require('https'), http = require('http');

const hmac = (alg, key, s) => crypto.createHmac(alg, key).update(s).digest('hex');
function same(a, b) {
  a = Buffer.from(String(a || '').toLowerCase()); b = Buffer.from(String(b || '').toLowerCase());
  return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);
}

function enabled(env) {
  return {
    vnpay: !!(env.VNPAY_TMN_CODE && env.VNPAY_HASH_SECRET),
    momo: !!(env.MOMO_PARTNER_CODE && env.MOMO_ACCESS_KEY && env.MOMO_SECRET_KEY),
    payos: !!(env.PAYOS_CLIENT_ID && env.PAYOS_API_KEY && env.PAYOS_CHECKSUM_KEY)
  };
}
const NAMES = { vnpay: 'VNPay (thẻ ATM, QR, thẻ quốc tế)', momo: 'Ví MoMo', payos: 'PayOS (chuyển khoản QR ngân hàng)' };

/* Gọi API JSON của cổng. Cho phép http:// để thử với cổng giả trên máy. */
function request(method, urlStr, body, headers) {
  return new Promise(function (ok, no) {
    var u = new URL(urlStr), lib = u.protocol === 'http:' ? http : https, data = body ? JSON.stringify(body) : null;
    var req = lib.request({
      method: method, hostname: u.hostname, port: u.port || undefined, path: u.pathname + u.search, timeout: 15000,
      headers: Object.assign({ 'Content-Type': 'application/json', 'Accept': 'application/json' }, data ? { 'Content-Length': Buffer.byteLength(data) } : {}, headers)
    }, function (res) {
      var c = []; res.on('data', function (d) { c.push(d) });
      res.on('end', function () { var t = Buffer.concat(c).toString('utf8'), j = null; try { j = JSON.parse(t) } catch (e) { } ok({ status: res.statusCode, json: j, text: t }) });
    });
    req.on('timeout', function () { req.destroy(new Error('Cổng thanh toán không phản hồi')) });
    req.on('error', no);
    if (data) req.write(data);
    req.end();
  });
}

/* ---------- VNPay ---------- */
function vnpEncode(o) {
  return Object.keys(o).sort().map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(o[k]).replace(/%20/g, '+') }).join('&');
}
function vnpDate(ms) { return new Date(ms + 7 * 3600e3).toISOString().replace(/[-:T]/g, '').slice(0, 14) } // giờ Việt Nam
function vnpCreate(o, ctx, env) {
  var now = Date.now(), p = {
    vnp_Version: '2.1.0', vnp_Command: 'pay', vnp_TmnCode: env.VNPAY_TMN_CODE, vnp_Amount: o.amount * 100, vnp_CurrCode: 'VND',
    vnp_TxnRef: o.id, vnp_OrderInfo: 'Thanh toan don ' + o.id, vnp_OrderType: 'other', vnp_Locale: 'vn',
    vnp_ReturnUrl: ctx.base + '/api/pay/vnpay/return', vnp_IpAddr: ctx.ip || '127.0.0.1', vnp_CreateDate: vnpDate(now), vnp_ExpireDate: vnpDate(now + 30 * 60e3)
  };
  var q = vnpEncode(p);
  return { url: (env.VNPAY_URL || 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html') + '?' + q + '&vnp_SecureHash=' + hmac('sha512', env.VNPAY_HASH_SECRET, q) };
}
function vnpVerify(q, env) {
  var p = {}; Object.keys(q).forEach(function (k) { if (k.indexOf('vnp_') === 0 && k !== 'vnp_SecureHash' && k !== 'vnp_SecureHashType') p[k] = q[k] });
  if (!same(q.vnp_SecureHash, hmac('sha512', env.VNPAY_HASH_SECRET, vnpEncode(p)))) return { valid: false };
  return {
    valid: true, id: p.vnp_TxnRef, amount: Math.round(Number(p.vnp_Amount) / 100), txn: p.vnp_TransactionNo || '',
    paid: p.vnp_ResponseCode === '00' && (p.vnp_TransactionStatus == null || p.vnp_TransactionStatus === '00'), cancel: p.vnp_ResponseCode === '24'
  };
}

/* ---------- MoMo ---------- */
const MOMO_FIELDS = ['accessKey', 'amount', 'extraData', 'message', 'orderId', 'orderInfo', 'orderType', 'partnerCode', 'payType', 'requestId', 'responseTime', 'resultCode', 'transId'];
async function momoCreate(o, ctx, env) {
  var info = 'Thanh toan don ' + o.id, ret = ctx.base + '/api/pay/momo/return', ipn = ctx.base + '/api/pay/momo/ipn';
  var raw = 'accessKey=' + env.MOMO_ACCESS_KEY + '&amount=' + o.amount + '&extraData=&ipnUrl=' + ipn + '&orderId=' + o.id + '&orderInfo=' + info +
    '&partnerCode=' + env.MOMO_PARTNER_CODE + '&redirectUrl=' + ret + '&requestId=' + o.id + '&requestType=captureWallet';
  var r = await request('POST', env.MOMO_ENDPOINT || 'https://test-payment.momo.vn/v2/gateway/api/create', {
    partnerCode: env.MOMO_PARTNER_CODE, partnerName: 'UniConnect', storeId: 'UniConnect', requestId: o.id, amount: o.amount, orderId: o.id, orderInfo: info,
    redirectUrl: ret, ipnUrl: ipn, lang: 'vi', requestType: 'captureWallet', autoCapture: true, extraData: '', signature: hmac('sha256', env.MOMO_SECRET_KEY, raw)
  });
  if (!r.json || Number(r.json.resultCode) !== 0 || !r.json.payUrl) throw new Error('MoMo: ' + ((r.json && r.json.message) || 'phản hồi không hợp lệ'));
  return { url: r.json.payUrl };
}
function momoVerify(d, env) {
  d = Object.assign({}, d, { accessKey: env.MOMO_ACCESS_KEY });
  var raw = MOMO_FIELDS.map(function (k) { return k + '=' + (d[k] == null ? '' : d[k]) }).join('&');
  if (!same(d.signature, hmac('sha256', env.MOMO_SECRET_KEY, raw))) return { valid: false };
  return { valid: true, id: String(d.orderId), amount: Number(d.amount), txn: String(d.transId || ''), paid: Number(d.resultCode) === 0, cancel: Number(d.resultCode) === 1006 };
}

/* ---------- PayOS ---------- */
function payosSign(o, key) { return hmac('sha256', key, Object.keys(o).sort().map(function (k) { return k + '=' + (o[k] == null || o[k] === 'null' || o[k] === 'undefined' ? '' : o[k]) }).join('&')) }
function payosBase(env) { return env.PAYOS_ENDPOINT || 'https://api-merchant.payos.vn' }
function payosHdr(env) { return { 'x-client-id': env.PAYOS_CLIENT_ID, 'x-api-key': env.PAYOS_API_KEY } }
async function payosCreate(o, ctx, env) {
  var p = { amount: o.amount, cancelUrl: ctx.base + '/api/pay/payos/return', description: String(o.id).slice(0, 25), orderCode: o.code, returnUrl: ctx.base + '/api/pay/payos/return' };
  var r = await request('POST', payosBase(env) + '/v2/payment-requests', Object.assign({}, p, { signature: payosSign(p, env.PAYOS_CHECKSUM_KEY) }), payosHdr(env));
  if (!r.json || r.json.code !== '00' || !r.json.data || !r.json.data.checkoutUrl) throw new Error('PayOS: ' + ((r.json && r.json.desc) || 'phản hồi không hợp lệ'));
  return { url: r.json.data.checkoutUrl };
}
function payosWebhook(b, env) {
  if (!b || !b.data || typeof b.data !== 'object' || !same(b.signature, payosSign(b.data, env.PAYOS_CHECKSUM_KEY))) return { valid: false };
  return { valid: true, code: b.data.orderCode, amount: Number(b.data.amount), txn: String(b.data.reference || ''), paid: b.success === true && b.code === '00' && b.data.code === '00' };
}
/* Khách quay về từ PayOS: hỏi lại PayOS trạng thái thật, không tin tham số trên đường dẫn. */
async function payosReturn(q, env) {
  var code = Number(q.orderCode);
  if (!code) return { valid: false };
  var r = await request('GET', payosBase(env) + '/v2/payment-requests/' + code, null, payosHdr(env));
  var d = r.json && r.json.data;
  if (!d || String(d.orderCode) !== String(code)) return { valid: false };
  return { valid: true, code: code, amount: Number(d.amountPaid || d.amount), txn: '', paid: d.status === 'PAID', cancel: d.status === 'CANCELLED' };
}

async function create(prov, o, ctx, env) {
  if (prov === 'vnpay') return vnpCreate(o, ctx, env);
  if (prov === 'momo') return momoCreate(o, ctx, env);
  if (prov === 'payos') return payosCreate(o, ctx, env);
  throw new Error('Cổng thanh toán không hợp lệ');
}
/* kind: return (khách quay về) | ipn / webhook (cổng gọi máy chủ). q: tham số đường dẫn; b: nội dung JSON */
async function verify(prov, kind, q, b, env) {
  if (!enabled(env)[prov]) return { valid: false };
  if (prov === 'vnpay') return vnpVerify(q, env);
  if (prov === 'momo') return momoVerify(kind === 'ipn' ? b : q, env);
  if (prov === 'payos') return kind === 'webhook' ? payosWebhook(b, env) : payosReturn(q, env);
  return { valid: false };
}

module.exports = { enabled, names: NAMES, create, verify, _sign: { vnpEncode, hmac, payosSign, MOMO_FIELDS } };
