import crypto from 'node:crypto';

const KENYA_TIME_ZONE = 'Africa/Nairobi';

function mpesaTimestamp(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: KENYA_TIME_ZONE,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}${values.month}${values.day}${values.hour}${values.minute}${values.second}`;
}

function normalizePhone(value) {
  const phone = String(value || '').replace(/[\s()-]/g, '');
  if (/^0[17]\d{8}$/.test(phone)) return `254${phone.slice(1)}`;
  if (/^\+[17]\d{8,14}$/.test(phone)) return phone.slice(1);
  if (/^254[17]\d{8}$/.test(phone)) return phone;
  return null;
}

function mpesaConfig() {
  const environment = process.env.MPESA_ENV === 'production' ? 'production' : 'sandbox';
  const baseUrl = environment === 'production'
    ? 'https://api.safaricom.co.ke'
    : 'https://sandbox.safaricom.co.ke';
  const required = ['MPESA_CONSUMER_KEY', 'MPESA_CONSUMER_SECRET', 'MPESA_SHORTCODE', 'MPESA_PASSKEY', 'MPESA_CALLBACK_URL'];
  const missing = required.filter(key => !String(process.env[key] || '').trim());
  return { baseUrl, missing };
}

async function getAccessToken(baseUrl) {
  const credentials = Buffer.from(
    `${process.env.MPESA_CONSUMER_KEY}:${process.env.MPESA_CONSUMER_SECRET}`
  ).toString('base64');
  const response = await fetch(`${baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${credentials}` },
    signal: AbortSignal.timeout(10000)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.access_token) {
    throw new Error('Could not authenticate with M-Pesa. Check the Daraja API credentials.');
  }
  return result.access_token;
}

export function registerMpesaRoutes(app, { pool, asyncRoute, customerOnly }) {
  app.post('/api/payments/mpesa/initiate', ...customerOnly, asyncRoute(async (req, res) => {
    const bookingId = String(req.body?.bookingId || '');
    const phone = normalizePhone(req.body?.phoneNumber);
    if (!/^\d{1,18}$/.test(bookingId) || !phone) {
      return res.status(400).json({ error: 'Enter a valid booking and Kenyan M-Pesa phone number.' });
    }

    const { baseUrl, missing } = mpesaConfig();
    if (missing.length) {
      return res.status(503).json({
        error: 'M-Pesa payments are not configured yet. Contact support or use the business Till number.',
        configure: 'Set the Daraja credentials and public callback URL in the backend environment.'
      });
    }

    const bookingResult = await pool.query(`
      SELECT b.id, b.total_kes, b.status, p.business_name
      FROM bookings b JOIN providers p ON p.id=b.provider_id
      WHERE b.id=$1 AND b.customer_id=$2`, [bookingId, req.user.id]);
    const booking = bookingResult.rows[0];
    if (!booking) return res.status(404).json({ error: 'Booking not found.' });
    const amountKes = Math.ceil(Number(booking.total_kes));
    if (!Number.isSafeInteger(amountKes) || amountKes < 1) {
      return res.status(400).json({ error: 'This booking has no payable amount.' });
    }
    if (['cancelled', 'completed'].includes(booking.status)) {
      return res.status(409).json({ error: 'This booking can no longer be paid.' });
    }

    const timestamp = mpesaTimestamp();
    const shortcode = process.env.MPESA_SHORTCODE.trim();
    const password = Buffer.from(`${shortcode}${process.env.MPESA_PASSKEY.trim()}${timestamp}`).toString('base64');
    const token = await getAccessToken(baseUrl);
    const response = await fetch(`${baseUrl}/mpesa/stkpush/v1/processrequest`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        BusinessShortCode: shortcode,
        Password: password,
        Timestamp: timestamp,
        TransactionType: 'CustomerPayBillOnline',
        Amount: amountKes,
        PartyA: phone,
        PartyB: shortcode,
        PhoneNumber: phone,
        CallBackURL: process.env.MPESA_CALLBACK_URL.trim(),
        AccountReference: `MP${booking.id}`,
        TransactionDesc: `My Paushe booking ${booking.id}`
      }),
      signal: AbortSignal.timeout(15000)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.ResponseCode !== '0' || !result.CheckoutRequestID) {
      console.error('M-Pesa STK push rejected:', result.ResponseCode || response.status, result.errorMessage || result.ResponseDescription || 'No details');
      return res.status(502).json({ error: 'M-Pesa could not start the payment. Check the phone number and try again.' });
    }

    const saved = await pool.query(`
      INSERT INTO payments (booking_id, amount_kes, method, status, checkout_request_id)
      VALUES ($1, $2, 'mpesa', 'pending', $3)
      RETURNING id, booking_id, amount_kes, method, status, created_at`,
    [booking.id, amountKes, result.CheckoutRequestID]);

    res.status(202).json({
      payment: saved.rows[0],
      message: 'A payment request was sent to your phone. Enter your M-Pesa PIN only in the official Safaricom prompt.'
    });
  }));

  // Safaricom calls this public endpoint after the customer approves or declines the prompt.
  // Treat callback contents as untrusted and only update a payment with a matching, pending checkout ID.
  app.post('/api/payments/mpesa/callback', asyncRoute(async (req, res) => {
    const callback = req.body?.Body?.stkCallback;
    const checkoutRequestId = String(callback?.CheckoutRequestID || '');
    const resultCode = Number(callback?.ResultCode);
    if (!checkoutRequestId || !Number.isInteger(resultCode)) {
      return res.status(400).json({ ResultCode: 1, ResultDesc: 'Invalid callback.' });
    }

    const metadata = callback.CallbackMetadata?.Item;
    const itemValue = name => metadata?.find(item => item.Name === name)?.Value;
    const receipt = itemValue('MpesaReceiptNumber');
    const paidAmount = Number(itemValue('Amount'));
    const transactionPhone = String(itemValue('PhoneNumber') || '');

    if (resultCode === 0 && receipt && Number.isFinite(paidAmount)) {
      await pool.query(`
        UPDATE payments payment
        SET status='paid', mpesa_receipt=$1
        FROM bookings booking
        WHERE payment.booking_id=booking.id
          AND payment.checkout_request_id=$2 AND payment.status='pending'
          AND payment.amount_kes=$3 AND booking.customer_id IS NOT NULL`,
      [String(receipt).slice(0, 64), checkoutRequestId, paidAmount]);
      // A receipt can only be recorded against its checkout request and expected amount.
      // If the values don't match, leave it pending for support reconciliation.
    } else {
      await pool.query(`
        UPDATE payments SET status='failed'
        WHERE checkout_request_id=$1 AND status='pending'`, [checkoutRequestId]);
    }

    // Deliberately do not log phone numbers, PINs, full callback payloads, or credentials.
    void transactionPhone;
    res.json({ ResultCode: 0, ResultDesc: 'Accepted.' });
  }));

  app.get('/api/payments/:id/status', ...customerOnly, asyncRoute(async (req, res) => {
    if (!/^\d+$/.test(String(req.params.id))) {
      return res.status(400).json({ error: 'Invalid payment ID.' });
    }
    const { rows } = await pool.query(`
      SELECT payment.id, payment.booking_id, payment.amount_kes, payment.method,
             payment.status, payment.mpesa_receipt, payment.created_at
      FROM payments payment JOIN bookings booking ON booking.id=payment.booking_id
      WHERE payment.id=$1 AND booking.customer_id=$2`, [req.params.id, req.user.id]);
    if (!rows.length) return res.status(404).json({ error: 'Payment not found.' });
    res.json(rows[0]);
  }));
}

export function paymentCallbackToken() {
  return crypto.randomBytes(24).toString('hex');
}
