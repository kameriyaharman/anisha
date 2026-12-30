import React, { useEffect, useState } from 'react';
import { View, Text, Image, Linking, Platform } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { api, BASE } from './api';
import { C, s, Btn, Card, Header, Screen, Loading, Empty } from './ui';

export const SITE = 'https://anishafinancialservices.com';
export function openWebsite(path = '') { Linking.openURL(SITE + path).catch(() => {}); }

export function usePayInfo() {
  const [p, setP] = useState(null);
  useEffect(() => { api('/payment-info').then(setP).catch(() => setP({})); }, []);
  return p;
}

// UPI ID + QR code, with copy and "open UPI app"
export function PayBox({ p, amount, note, notify }) {
  if (!p) return <Loading />;
  if (!p.upi_id && !p.qr_url) return <Card><Text style={s.muted}>UPI payment details will be available soon. Please pay at our office.</Text></Card>;
  const link = p.upi_id ? `upi://pay?pa=${encodeURIComponent(p.upi_id)}&pn=${encodeURIComponent(p.upi_name || 'Anisha Financial Services')}&cu=INR${amount ? '&am=' + Number(amount).toFixed(2) : ''}${note ? '&tn=' + encodeURIComponent(note) : ''}` : null;
  const copy = async () => { try { await Clipboard.setStringAsync(p.upi_id); if (notify) notify('UPI ID copied ✓'); } catch (e) {} };
  return (
    <Card style={{ alignItems: 'center' }}>
      {p.qr_url ? <Image source={{ uri: BASE + p.qr_url }} style={{ width: 230, height: 230, backgroundColor: '#fff', borderRadius: 12 }} resizeMode="contain" /> : null}
      <Text style={[s.muted, { marginTop: 10 }]}>Paying to</Text>
      <Text style={{ fontWeight: '900', fontSize: 16, color: C.navy }}>{p.upi_name}</Text>
      {p.upi_id ? <Text selectable style={{ fontWeight: '800', fontSize: 18, marginTop: 6 }}>{p.upi_id}</Text> : null}
      {p.upi_id ? (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, alignSelf: 'stretch' }}>
          <Btn title="📋 Copy UPI ID" kind="light" small style={{ flex: 1 }} onPress={copy} />
          {Platform.OS !== 'web' ? <Btn title="📱 Pay with UPI app" small style={{ flex: 1 }} onPress={() => Linking.openURL(link).catch(() => notify && notify('No UPI app found. Scan the QR or copy the UPI ID.'))} /> : null}
        </View>
      ) : null}
      {p.note ? <Text style={[s.muted, { marginTop: 10, textAlign: 'center' }]}>{p.note}</Text> : null}
    </Card>
  );
}

// full screen (staff shows this to customers)
export function PayInfo({ nav, params = {} }) {
  const p = usePayInfo();
  return (
    <View style={{ flex: 1 }}><Header title="Payment — UPI / QR" onBack={nav.pop} />
      <Screen>
        <Text style={[s.muted, { marginBottom: 8 }]}>Customer can scan this QR with Google Pay, PhonePe, Paytm or any UPI app.</Text>
        <PayBox p={p} notify={params.notify} />
        <Text style={{ backgroundColor: C.yellow, padding: 10, borderRadius: 10, fontSize: 12.5 }}>Only Anisha service fees are collected here. Ask the customer for the UTR / reference number after payment.</Text>
      </Screen>
    </View>
  );
}
