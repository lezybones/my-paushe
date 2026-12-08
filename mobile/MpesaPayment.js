import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Text, TextInput, TouchableOpacity, View } from 'react-native';

export default function MpesaPayment({ api, accessToken, booking, styles, onPaid }) {
  const [phoneNumber, setPhoneNumber] = useState('');
  const [payment, setPayment] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!payment?.id || payment.status !== 'pending') return undefined;
    let mounted = true;
    const poll = async () => {
      try {
        const response = await fetch(`${api}/api/payments/${payment.id}/status`, {
          headers: { Authorization: `Bearer ${accessToken}` }
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) return;
        if (mounted) setPayment(result);
        if (result.status === 'paid' && mounted) {
          onPaid?.(result);
          Alert.alert('Payment successful', 'Your M-Pesa payment has been confirmed.');
        }
      } catch {
        // Keep the pending state while the next poll retries.
      }
    };
    poll();
    const timer = setInterval(poll, 5000);
    return () => { mounted = false; clearInterval(timer); };
  }, [api, accessToken, payment?.id, payment?.status, onPaid]);

  async function initiatePayment() {
    if (!/^(?:0[17]\d{8}|254[17]\d{8}|\+254[17]\d{8})$/.test(phoneNumber.replace(/[\s()-]/g, ''))) {
      Alert.alert('Phone number needed', 'Enter a Kenyan M-Pesa number, for example 0712345678.');
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(`${api}/api/payments/mpesa/initiate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`
        },
        body: JSON.stringify({ bookingId: booking.id, phoneNumber })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Payment could not be started.');
      setPayment(result.payment);
      Alert.alert('Check your phone', 'Approve the M-Pesa STK Push prompt using your PIN.');
    } catch (error) {
      Alert.alert('Payment unavailable', error.message);
    } finally {
      setBusy(false);
    }
  }

  if (payment?.status === 'paid') {
    return <View style={styles.paymentPaid}>
      <Text style={styles.paymentPaidText}>✓ Paid by M-Pesa</Text>
    </View>;
  }

  return <View style={styles.paymentCard}>
    <Text style={styles.paymentTitle}>Pay with M-Pesa</Text>
    <Text style={styles.paymentAmount}>KSh {Number(booking.total_kes).toLocaleString('en-KE')}</Text>
    <TextInput
      value={phoneNumber}
      onChangeText={setPhoneNumber}
      placeholder="M-Pesa phone (0712345678)"
      keyboardType="phone-pad"
      style={styles.paymentInput}
      editable={!busy && payment?.status !== 'pending'}
    />
    {payment?.status === 'pending' && <Text style={styles.paymentPending}>Waiting for Safaricom confirmation…</Text>}
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={{ disabled: busy || payment?.status === 'pending' }}
      disabled={busy || payment?.status === 'pending'}
      onPress={initiatePayment}
      style={[styles.paymentButton, (busy || payment?.status === 'pending') && styles.paymentButtonDisabled]}>
      {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.paymentButtonText}>Send M-Pesa prompt</Text>}
    </TouchableOpacity>
  </View>;
}
